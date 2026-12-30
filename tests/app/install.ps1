# Installs the built Sweepie the way a person would, checks what Windows sees, and hands the
# installed app to the next step. Run with -Remove to uninstall it and check nothing is left.
param([switch]$Remove)
$ErrorActionPreference = 'Stop'

# GitHub shows this without having to open the log
trap { Write-Output "::error title=Installer::$($_ | Out-String)".Replace("`r", '').Replace("`n", '%0A'); exit 1 }

function Get-Installed {
  Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -like 'Sweepie*' } | Select-Object -First 1
}
function Assert($condition, $message) { if (-not $condition) { throw $message } }
function Find-Shortcuts($folders) {
  $paths = $folders | ForEach-Object { [Environment]::GetFolderPath($_) }
  @(Get-ChildItem $paths -Recurse -Filter 'Sweepie*.lnk' -ErrorAction SilentlyContinue)
}

if ($Remove) {
  $uninstaller = ((Get-Installed).UninstallString -split '"')[1]
  $folder = Split-Path $uninstaller
  Start-Process $uninstaller '/S' -Wait
  # The uninstaller carries on from a copy of itself after this process ends
  for ($i = 0; $i -lt 30 -and (Get-Installed); $i++) { Start-Sleep 1 }
  Assert (-not (Get-Installed)) 'Still listed under installed apps'
  Assert (-not (Test-Path "$folder\Sweepie.exe")) 'The app is still there'
  Assert ((Find-Shortcuts 'Programs', 'CommonPrograms').Count -eq 0) 'Left a Start menu shortcut'
  Write-Output '::notice title=Uninstalled::Nothing left behind'
  return
}

$version = (Get-Content package.json | ConvertFrom-Json).version
Start-Process "release\Sweepie-Setup-$version.exe" '/S' -Wait
$entry = Get-Installed
Assert $entry 'Not listed under installed apps'
$exe = Join-Path (Split-Path (($entry.UninstallString -split '"')[1])) 'Sweepie.exe'
$info = (Get-Item $exe).VersionInfo
Assert ($info.ProductName -eq 'Sweepie' -and $info.FileDescription -eq 'Sweepie') "Named $($info.FileDescription)"
Assert ($info.ProductVersion -like "$version*") "Version is $($info.ProductVersion)"

Add-Type -AssemblyName System.Drawing
$corner = [Drawing.Icon]::ExtractAssociatedIcon($exe).ToBitmap().GetPixel(16, 2)
Assert ($corner.A -eq 255 -and $corner.G -gt $corner.R + 30) "Icon isn't ours: $corner"

Assert ((Find-Shortcuts 'Desktop', 'CommonDesktopDirectory').Count -eq 0) 'Put a shortcut on the desktop'
Assert ((Find-Shortcuts 'Programs', 'CommonPrograms').Count -eq 1) 'No Start menu shortcut'

"SWEEPIE_TEST_APP=$exe" >> $env:GITHUB_ENV
Write-Output "::notice title=Installed::$($entry.DisplayName) by $($info.CompanyName) in $(Split-Path $exe), with our icon, in the Start menu and not on the desktop"
