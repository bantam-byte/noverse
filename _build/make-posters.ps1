Add-Type -AssemblyName System.Drawing

$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root "assets\bg-chains.jpg"
$outDir = Join-Path $root "assets\posters"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$img = [System.Drawing.Image]::FromFile($src)
Write-Output "source $($img.Width)x$($img.Height)"

# crop, upscale, tweak contrast/saturation slightly, save 2:3 poster art
function MakeArt($name, $x, $y, $w, $h, $mirror = $false) {
  $tw = 680; $th = 1020
  $bmp = New-Object System.Drawing.Bitmap $tw,$th
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  if ($mirror) {
    $g.TranslateTransform($tw, 0)
    $g.ScaleTransform(-1, 1)
  }
  $dest = New-Object System.Drawing.Rectangle 0,0,$tw,$th
  $sr = New-Object System.Drawing.Rectangle $x,$y,$w,$h
  $g.DrawImage($img, $dest, $sr, [System.Drawing.GraphicsUnit]::Pixel)
  $g.ResetTransform()

  # subtle grade: lift contrast + red saturation, darken edges
  $cm = New-Object System.Drawing.Imaging.ColorMatrix
  $cm.Matrix00 = 1.10; $cm.Matrix11 = 1.02; $cm.Matrix22 = 1.00
  $cm.Matrix40 = 0.002; $cm.Matrix41 = 0.0; $cm.Matrix42 = 0.0
  $cm.Matrix33 = 1.0
  $ia = New-Object System.Drawing.Imaging.ImageAttributes
  $ia.SetColorMatrix($cm)
  $rect = New-Object System.Drawing.Rectangle 0,0,$tw,$th
  $g.DrawImage($bmp, $rect, 0, 0, $tw, $th, [System.Drawing.GraphicsUnit]::Pixel, $ia)
  $g.Dispose(); $ia.Dispose()

  # vignette
  $vg = [System.Drawing.Graphics]::FromImage($bmp)
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddRectangle((New-Object System.Drawing.Rectangle 0,0,$tw,$th))
  $brush = New-Object System.Drawing.Drawing2D.PathGradientBrush $path
  $brush.CenterColor = [System.Drawing.Color]::FromArgb(0,0,0,0)
  $brush.SurroundColors = @([System.Drawing.Color]::FromArgb(150,0,0,0))
  $vg.FillRectangle($brush, 0, 0, $tw, $th)
  $vg.Dispose(); $brush.Dispose(); $path.Dispose()

  $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 90
  $bmp.Save((Join-Path $outDir "$name.jpg"), $enc, $ep)
  $bmp.Dispose()
  Write-Output "art $name"
}

MakeArt "art1" 0 0 348 522
MakeArt "art2" 1068 190 348 522
MakeArt "art3" 0 268 348 522
MakeArt "art4" 860 0 536 804
MakeArt "art5" 1034 282 348 522
MakeArt "art6" 60 0 520 780
$img.Dispose()
Get-ChildItem $outDir | Select-Object Name,Length
