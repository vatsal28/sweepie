# Sweepie Windows Recycle Bin Auto-Restorer
# Matches trashed items by exact original full path (locale-independent via ExtendedProperty
# System.Recycle.DeletedFrom + original filename/extension) and restores them cleanly out of Recycle Bin.
# Usage: powershell.exe -STA -NoProfile -NonInteractive -ExecutionPolicy Bypass -File restoreFromRecycleBin.ps1 -InputPath <jsonFile>

param(
    [Parameter(Mandatory = $true)]
    [string]$InputPath
)

$ErrorActionPreference = 'SilentlyContinue'

try {
    if (-not (Test-Path -LiteralPath $InputPath)) {
        Write-Output '{"restored":[],"notFound":[],"errors":[]}'
        exit 0
    }

    $raw = Get-Content -LiteralPath $InputPath -Raw -Encoding UTF8
    $wantedList = @($raw | ConvertFrom-Json)
    if ($wantedList.Count -eq 0) {
        Write-Output '{"restored":[],"notFound":[],"errors":[]}'
        exit 0
    }

    # Normalize requested paths (case-insensitive map -> original requested path)
    $wantedMap = @{}
    foreach ($p in $wantedList) {
        if (-not [string]::IsNullOrWhiteSpace($p)) {
            $norm = [System.IO.Path]::GetFullPath([string]$p)
            $wantedMap[$norm.ToLowerInvariant()] = $norm
        }
    }

    $restored = New-Object System.Collections.Generic.List[string]
    $errors = New-Object System.Collections.Generic.List[string]

    $shell = New-Object -ComObject Shell.Application
    $recycleBin = $shell.NameSpace(10) # ssfBITBUCKET

    if ($null -ne $recycleBin) {
        # Collect matching items first (newest deletion preferred when duplicates exist in Recycle Bin)
        $matches = @{}
        $items = @($recycleBin.Items())
        foreach ($item in $items) {
            try {
                $deletedFrom = $item.ExtendedProperty("System.Recycle.DeletedFrom")
                if ([string]::IsNullOrWhiteSpace($deletedFrom)) { continue }

                $origName = [string]$item.Name
                $diskPath = [string]$item.Path
                $diskExt = [System.IO.Path]::GetExtension($diskPath)
                if (-not [string]::IsNullOrEmpty($diskExt) -and -not $origName.EndsWith($diskExt, [System.StringComparison]::OrdinalIgnoreCase)) {
                    $origName = "$origName$diskExt"
                }

                $candidateFull = [System.IO.Path]::GetFullPath((Join-Path $deletedFrom $origName))
                $key = $candidateFull.ToLowerInvariant()
                if (-not $wantedMap.ContainsKey($key)) { continue }

                $deletedAt = $item.ExtendedProperty("System.Recycle.DateDeleted")
                $ts = 0L
                if ($deletedAt -is [DateTime]) {
                    $ts = $deletedAt.Ticks
                }
                if (-not $matches.ContainsKey($key) -or $ts -ge $matches[$key].Ticks) {
                    $matches[$key] = [PSCustomObject]@{
                        Item = $item
                        DestDir = $deletedFrom
                        FullPath = $wantedMap[$key]
                        Ticks = $ts
                    }
                }
            } catch {
                # Skip unreadable item
            }
        }

        foreach ($entry in $matches.Values) {
            try {
                if (-not (Test-Path -LiteralPath $entry.DestDir)) {
                    New-Item -ItemType Directory -Force -Path $entry.DestDir | Out-Null
                }
                if (Test-Path -LiteralPath $entry.FullPath) {
                    $errors.Add("Destination already exists: $([System.IO.Path]::GetFileName($entry.FullPath))")
                    continue
                }
                $destNs = $shell.NameSpace($entry.DestDir)
                if ($null -eq $destNs) {
                    $errors.Add("Could not open folder for $([System.IO.Path]::GetFileName($entry.FullPath))")
                    continue
                }
                # 4 = FOF_SILENT (no progress dialog), 1024 = FOF_NOERRORUI
                $destNs.MoveHere($entry.Item, 1028)

                # Wait briefly for Explorer/Shell MoveHere completion
                $appeared = $false
                for ($w = 0; $w -lt 20; $w++) {
                    if (Test-Path -LiteralPath $entry.FullPath) {
                        $appeared = $true
                        break
                    }
                    Start-Sleep -Milliseconds 75
                }
                if ($appeared) {
                    $restored.Add($entry.FullPath)
                } else {
                    $errors.Add("Recycle Bin restore timed out for $([System.IO.Path]::GetFileName($entry.FullPath))")
                }
            } catch {
                $errors.Add("Failed restoring $([System.IO.Path]::GetFileName($entry.FullPath)): $($_.Exception.Message)")
            }
        }
    }

    $restoredSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($r in $restored) { [void]$restoredSet.Add($r) }

    $notFound = New-Object System.Collections.Generic.List[string]
    foreach ($wPath in $wantedMap.Values) {
        if (-not $restoredSet.Contains($wPath)) {
            $notFound.Add($wPath)
        }
    }

    $output = [PSCustomObject]@{
        restored = @($restored)
        notFound = @($notFound)
        errors   = @($errors)
    }
    $output | ConvertTo-Json -Compress -Depth 3
} catch {
    Write-Output '{"restored":[],"notFound":[],"errors":["Recycle Bin restore failed"]}'
}
