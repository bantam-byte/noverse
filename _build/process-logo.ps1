Add-Type -AssemblyName System.Drawing

$src = Join-Path $PSScriptRoot "logo-source.png"
if (-not (Test-Path $src)) { $src = Join-Path $PSScriptRoot "..\assets\logo.png" }
$out = Join-Path $PSScriptRoot "..\assets\logo.png"

$code = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class LogoProc {
  public static void Run(string src, string outPath, int targetW) {
    using (var img = new Bitmap(src)) {
      int w = img.Width, h = img.Height;
      using (var full = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
        using (var g = Graphics.FromImage(full)) { g.DrawImageUnscaled(img, 0, 0); }
        var rect = new Rectangle(0, 0, w, h);
        var bd = full.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        int stride = bd.Stride;
        byte[] bytes = new byte[stride * h];
        Marshal.Copy(bd.Scan0, bytes, 0, bytes.Length);
        for (int y = 0; y < h; y++) {
          int row = y * stride;
          for (int x = 0; x < w; x++) {
            int i = row + x * 4;
            int b = bytes[i], gg = bytes[i + 1], r = bytes[i + 2];
            int a = Math.Max(r, Math.Max(gg, b));
            // gentle floor: crush near-black noise to fully transparent
            if (a <= 5) { bytes[i] = 0; bytes[i + 1] = 0; bytes[i + 2] = 0; bytes[i + 3] = 0; continue; }
            if (a < 255) {
              double f = 255.0 / a;
              bytes[i]     = (byte)Math.Min(255, Math.Round(b * f));
              bytes[i + 1] = (byte)Math.Min(255, Math.Round(gg * f));
              bytes[i + 2] = (byte)Math.Min(255, Math.Round(r * f));
              bytes[i + 3] = (byte)a;
            } else {
              bytes[i + 3] = 255;
            }
          }
        }
        Marshal.Copy(bytes, 0, bd.Scan0, bytes.Length);
        full.UnlockBits(bd);

        int tw = Math.Min(targetW, w);
        int th = (int)Math.Round((double)h * tw / w);
        using (var resized = new Bitmap(tw, th, PixelFormat.Format32bppArgb)) {
          using (var g2 = Graphics.FromImage(resized)) {
            g2.CompositingMode = CompositingMode.SourceCopy;
            g2.CompositingQuality = CompositingQuality.HighQuality;
            g2.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g2.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g2.SmoothingMode = SmoothingMode.HighQuality;
            using (var ia = new ImageAttributes()) {
              ia.SetWrapMode(WrapMode.TileFlipXY);
              g2.DrawImage(full, new Rectangle(0, 0, tw, th), 0, 0, w, h, GraphicsUnit.Pixel, ia);
            }
          }
          resized.Save(outPath, ImageFormat.Png);
          Console.WriteLine("logo " + tw + "x" + th + " -> " + outPath);
        }
      }
    }
  }
}
"@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing

# keep a pristine copy of the original source
$keep = Join-Path $PSScriptRoot "logo-source.png"
if (-not (Test-Path $keep)) {
  $orig = Join-Path $PSScriptRoot "..\assets\logo.png"
  Copy-Item $orig $keep -Force
  $src = $keep
}

[LogoProc]::Run($src, $out, 1100)
