Add-Type -AssemblyName System.Drawing

$srcPath = "$env:USERPROFILE\Pictures\Screenshots\Screenshot 2026-12-14 224810.png"
$outPath = Join-Path $PSScriptRoot "..\assets\bg-chains.jpg"

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;

public class ChainBg {
    Bitmap bmp;
    int w, h;
    byte[] src, outp;

    public ChainBg(string path) {
        bmp = new Bitmap(path);
        Bitmap conv = new Bitmap(bmp.Width, bmp.Height, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(conv)) g.DrawImageUnscaled(bmp, 0, 0);
        bmp.Dispose(); bmp = conv;
        w = bmp.Width; h = bmp.Height;
        BitmapData bd = bmp.LockBits(new Rectangle(0,0,w,h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        src = new byte[bd.Stride*h];
        System.Runtime.InteropServices.Marshal.Copy(bd.Scan0, src, 0, src.Length);
        bmp.UnlockBits(bd);
    }

    static double Smooth(double t) { if (t <= 0) return 0; if (t >= 1) return 1; return t*t*(3-2*t); }

    // small value-noise texture, bilinear
    double[] NoiseGrid(int cw, int ch, int seed) {
        Random rnd = new Random(seed);
        double[] g = new double[cw*ch];
        for (int i=0;i<g.Length;i++) g[i] = rnd.NextDouble();
        return g;
    }
    double SampleGrid(double[] g, int cw, int ch, double u, double v) {
        double fx = u*(cw-1), fy = v*(ch-1);
        int x0 = (int)Math.Floor(fx), y0 = (int)Math.Floor(fy);
        int x1 = Math.Min(x0+1, cw-1), y1 = Math.Min(y0+1, ch-1);
        double tx = fx-x0, ty = fy-y0;
        double a = g[y0*cw+x0]*(1-tx) + g[y0*cw+x1]*tx;
        double b = g[y1*cw+x0]*(1-tx) + g[y1*cw+x1]*tx;
        return a*(1-ty) + b*ty;
    }

    public void Build() {
        int stride = w*4;
        outp = new byte[stride*h];
        double[] g1 = NoiseGrid(38, 24, 11);
        double[] g2 = NoiseGrid(160, 96, 27);
        Random rnd = new Random(77);
        for (int y=0;y<h;y++) {
            double v = (double)y/(h-1);
            for (int x=0;x<w;x++) {
                double u = (double)x/(w-1);
                int i = y*stride + x*4;
                // rebuilt base: same near-black grain + soft vignette
                double n = (SampleGrid(g1,38,24,u,v)-0.5)*3.6
                         + (SampleGrid(g2,160,96,u,v)-0.5)*2.4
                         + (rnd.NextDouble()-0.5)*1.1;
                double dx = (u-0.5)*2, dy = (v-0.5)*2;
                double vig = 1.0 - 0.30*Math.Min(1.0, dx*dx*0.55 + dy*dy*0.65);
                double basev = (4.6 + n) * vig;
                if (basev < 0) basev = 0;
                outp[i]   = (byte)Math.Min(255, basev*0.94 + 0.2);
                outp[i+1] = (byte)Math.Min(255, basev*0.96 + 0.2);
                outp[i+2] = (byte)Math.Min(255, basev*1.06 + 0.5);
            }
        }

        // composite chain artwork from the poster, keeping only the red chains
        for (int y=0;y<h;y++) {
            for (int x=0;x<w;x++) {
                bool zone = (y < 96 && x < 640) || (x < 240) || (x > 1170 && y > 130);
                if (!zone) continue;
                if (InRect(x,y,130,44,270,50)) continue;     // "WORKSHOPS & BATTLES"
                if (InRect(x,y,372,88,704,496)) continue;    // outer logo / inner chains
                if (InRect(x,y,276,560,872,100)) continue;   // title
                if (InRect(x,y,462,648,510,64)) continue;    // subtitle

                int si = y*stride + x*4;
                double r = src[si+2], g = src[si+1], b = src[si];
                double lum = 0.299*r + 0.587*g + 0.114*b;
                double excess = r - (g+b)/2.0;
                // drop the neutral-grey poster labels while keeping the red grunge behind them
                if (InRect(x,y,1000,38,300,52) || InRect(x,y,126,694,168,84)) {
                    if (lum > 60 && excess < 22) continue;
                }
                double a = Smooth((lum - 6.5) / 20.0);
                if (a <= 0) continue;
                double red = excess / 40.0;
                a *= 0.55 + 0.45*Math.Min(1.0, red + 0.35);
                int di = y*stride + x*4;
                outp[di]   = (byte)Math.Round(b*a + outp[di]*(1-a));
                outp[di+1] = (byte)Math.Round(g*a + outp[di+1]*(1-a));
                outp[di+2] = (byte)Math.Round(r*a + outp[di+2]*(1-a));
            }
        }
    }

    bool InRect(int x, int y, int rx, int ry, int rw, int rh) {
        return x >= rx && x < rx+rw && y >= ry && y < ry+rh;
    }

    public void CropSave(string path, int trim, int jpegQuality) {
        Bitmap outBmp = new Bitmap(w - trim*2, h - trim*2, PixelFormat.Format24bppRgb);
        BitmapData ob = outBmp.LockBits(new Rectangle(0,0,outBmp.Width,outBmp.Height), ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
        byte[] op = new byte[ob.Stride * outBmp.Height];
        for (int y=0;y<outBmp.Height;y++) {
            for (int x=0;x<outBmp.Width;x++) {
                int si = (y+trim)*w*4 + (x+trim)*4;
                int di = y*ob.Stride + x*3;
                op[di] = outp[si]; op[di+1] = outp[si+1]; op[di+2] = outp[si+2];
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

$b = New-Object ChainBg($srcPath)
$b.Build()
New-Item -ItemType Directory -Force -Path (Split-Path $outPath) | Out-Null
$b.CropSave($outPath, 2, 93)
Write-Output "wrote $outPath"
