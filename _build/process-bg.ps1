Add-Type -AssemblyName System.Drawing

$srcPath = "$env:USERPROFILE\Pictures\Screenshots\Screenshot 2026-12-14 224810.png"
$outPath = Join-Path $PSScriptRoot "..\assets\bg-chains.jpg"

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;

public class BgCleaner {
    Bitmap bmp;
    int w, h;
    byte[] p;

    public BgCleaner(string path) {
        bmp = new Bitmap(path);
        // normalize to 32bpp ARGB
        Bitmap conv = new Bitmap(bmp.Width, bmp.Height, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(conv)) g.DrawImageUnscaled(bmp, 0, 0);
        bmp.Dispose();
        bmp = conv;
        w = bmp.Width; h = bmp.Height;
        BitmapData bd = bmp.LockBits(new Rectangle(0,0,w,h), ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        p = new byte[bd.Stride * h];
        System.Runtime.InteropServices.Marshal.Copy(bd.Scan0, p, 0, p.Length);
        bmp.UnlockBits(bd);
    }

    int Idx(int x, int y) { return (y * w + x) * 4; }

    // mirrored tile sample so the fill has no hard seams and no directional bias
    int Mirror(int v, int period) {
        int m = v % (period * 2);
        if (m < 0) m += period * 2;
        return m < period ? m : period * 2 - 1 - m;
    }

    public void TilePatch(int x, int y, int pw, int ph, int sx, int sy, int sw, int sh, int feather, int ox, int oy) {
        for (int yy = 0; yy < ph; yy++) {
            for (int xx = 0; xx < pw; xx++) {
                int tx = x + xx, ty = y + yy;
                if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
                int mx = Mirror(xx + ox, sw);
                int my = Mirror(yy + oy, sh);
                int si = Idx(sx + mx, sy + my);
                int di = Idx(tx, ty);
                double a = Alpha(xx, yy, pw, ph, feather);
                for (int c = 0; c < 3; c++) {
                    p[di + c] = (byte)Math.Round(p[si + c] * a + p[di + c] * (1 - a));
                }
            }
        }
    }

    public void ShiftPatch(int x, int y, int pw, int ph, int dx, int dy, int feather) {
        for (int yy = 0; yy < ph; yy++) {
            for (int xx = 0; xx < pw; xx++) {
                int tx = x + xx, ty = y + yy;
                int sx = tx + dx, sy = ty + dy;
                if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
                if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
                int si = Idx(sx, sy);
                int di = Idx(tx, ty);
                double a = Alpha(xx, yy, pw, ph, feather);
                for (int c = 0; c < 3; c++) {
                    p[di + c] = (byte)Math.Round(p[si + c] * a + p[di + c] * (1 - a));
                }
            }
        }
    }

    double Alpha(int xx, int yy, int pw, int ph, int feather) {
        if (feather <= 0) return 1.0;
        double dx = Math.Min(xx, pw - 1 - xx);
        double dy = Math.Min(yy, ph - 1 - yy);
        double d = Math.Min(dx, dy);
        if (d >= feather) return 1.0;
        double t = d / feather;
        return t * t * (3 - 2 * t);
    }

    public void CropSave(string path, int trim, int jpegQuality) {
        Bitmap outBmp = new Bitmap(w - trim * 2, h - trim * 2, PixelFormat.Format24bppRgb);
        BitmapData ob = outBmp.LockBits(new Rectangle(0,0,outBmp.Width,outBmp.Height), ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
        byte[] op = new byte[ob.Stride * outBmp.Height];
        for (int y = 0; y < outBmp.Height; y++) {
            for (int x = 0; x < outBmp.Width; x++) {
                int si = Idx(x + trim, y + trim);
                int di = y * ob.Stride + x * 3;
                op[di] = p[si]; op[di+1] = p[si+1]; op[di+2] = p[si+2];
            }
        }
        System.Runtime.InteropServices.Marshal.Copy(op, 0, ob.Scan0, op.Length);
        outBmp.UnlockBits(ob);
        ImageCodecInfo jpg = null;
        foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders()) if (c.MimeType == "image/jpeg") jpg = c;
        EncoderParameters ep = new EncoderParameters(1);
        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)jpegQuality);
        outBmp.Save(path, jpg, ep);
        outBmp.Dispose();
    }
}
"@

$b = New-Object BgCleaner($srcPath)

# sample a clean stretch of the poster's dark grainy background for the fill
$sx = 430; $sy = 712; $sw = 520; $sh = 88

# big central block: ESSG logo, logo chains, wordmark
$b.TilePatch(390, 108, 664, 456, $sx, $sy, $sw, $sh, 8, 17, 31)
# "PARTNERSHIP PORTFOLIO"
$b.TilePatch(286, 570, 854, 82, $sx, $sy, $sw, $sh, 14, 61, 7)
# "SPONSORS · ARTISTS · COMMUNITY"
$b.TilePatch(474, 657, 486, 50, $sx, $sy, $sw, $sh, 10, 5, 23)
# "WORKSHOPS & BATTLES" (top left, over flat black)
$b.TilePatch(138, 54, 264, 34, $sx, $sy, $sw, $sh, 6, 43, 11)
# "@EMPIRESTATEGROOVES" (top right, over red grunge) - clone from below
$b.ShiftPatch(1018, 50, 280, 36, 0, 38, 8)
# "PRESENTED BY / NANDY" (bottom left, over red grunge) - clone from the right
$b.ShiftPatch(134, 702, 154, 66, 154, 0, 8)

New-Item -ItemType Directory -Force -Path (Split-Path $outPath) | Out-Null
$b.CropSave($outPath, 2, 92)
Write-Output "wrote $outPath"
