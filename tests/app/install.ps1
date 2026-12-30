# Installs the built Sweepie the way a person would, checks what Windows sees, and hands the
# installed app to the next step. Run with -Remove to uninstall it and check nothing is left.
param([switch]$Remove)
$ErrorActionPreference = 'Stop'

# GitHub shows this without having to open the log
trap {
  $detail = ($_ | Out-String).Replace("`r", '').Replace("`n", '%0A')
  Write-Output "::error title=Installer::$detail"
  exit 1
}

function Get-Installed {
  # Read key by key: Get-ItemProperty gives up at the first app that registered itself badly
  foreach ($root in 'HKCU:\Software', 'HKLM:\Software', 'HKLM:\Software\WOW6432Node') {
    $keys = Get-ChildItem "$root\Microsoft\Windows\CurrentVersion\Uninstall" -ErrorAction SilentlyContinue
    foreach ($key in $keys) {
      if ("$($key.GetValue('DisplayName'))" -notlike 'Sweepie*') { continue }
      return [pscustomobject]@{
        Name = $key.GetValue('DisplayName')
        Uninstaller = ($key.GetValue('UninstallString') -split '"')[1]
      }
    }
  }
}
function Assert($condition, $message) { if (-not $condition) { throw $message } }
function Find-Shortcuts($folders) {
  $paths = $folders | ForEach-Object { [Environment]::GetFolderPath($_) }
  @(Get-ChildItem $paths -Recurse -Filter 'Sweepie*.lnk' -ErrorAction SilentlyContinue)
}

if ($Remove) {
  $uninstaller = (Get-Installed).Uninstaller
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
$started = Get-Date
$setup = Start-Process "$PWD\release\Sweepie-Setup-$version.exe" '/S' -Wait -PassThru
$seconds = [int]((Get-Date) - $started).TotalSeconds
$entry = Get-Installed
$folders = "$env:LOCALAPPDATA\Programs", $env:ProgramFiles, "$env:ProgramFiles\Sweepie", "$env:LOCALAPPDATA\Programs\Sweepie"
$found = (Get-ChildItem $folders -Filter '*weepie*' -ErrorAction SilentlyContinue).FullName -join ', '
Assert $entry "Not listed under installed apps. The installer ended with $($setup.ExitCode) after $seconds seconds and left: $found"
$exe = Join-Path (Split-Path $entry.Uninstaller) 'Sweepie.exe'
$info = (Get-Item $exe).VersionInfo
Assert ($info.ProductName -eq 'Sweepie' -and $info.FileDescription -eq 'Sweepie') "Named $($info.FileDescription)"
Assert ($info.ProductVersion -like "$version*") "Version is $($info.ProductVersion)"

Add-Type -AssemblyName System.Drawing
$corner = [Drawing.Icon]::ExtractAssociatedIcon($exe).ToBitmap().GetPixel(16, 2)
Assert ($corner.A -gt 200 -and $corner.G -gt $corner.R + 30) "Icon isn't ours: $corner"

Assert ((Find-Shortcuts 'Desktop', 'CommonDesktopDirectory').Count -eq 0) 'Put a shortcut on the desktop'
Assert ((Find-Shortcuts 'Programs', 'CommonPrograms').Count -eq 1) 'No Start menu shortcut'

"SWEEPIE_TEST_APP=$exe" >> $env:GITHUB_ENV
Write-Output "::notice title=Installed::$($entry.Name) by $($info.CompanyName) in $(Split-Path $exe), with our icon, in the Start menu and not on the desktop"
