# Puts a PhDJ icon on the Windows desktop. It starts PhDJ if needed and opens the dashboard in its own window.
#   -Remove  delete the icon
param([switch]$Remove)
$ErrorActionPreference='Stop'
$link=Join-Path ([Environment]::GetFolderPath('Desktop')) 'PhDJ.lnk'
if($Remove){
    if(Test-Path $link){Remove-Item $link}
    Write-Host 'Icon removed.';return
}
$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath=(Get-Command powershell.exe).Source
$shortcut.Arguments="-NoProfile -WindowStyle Hidden -File `"$((Resolve-Path "$PSScriptRoot\open.ps1").Path)`""
$shortcut.WindowStyle=7
$shortcut.IconLocation=(Resolve-Path "$PSScriptRoot\phdj-desk.ico").Path
$shortcut.Description='PhDJ dashboard'
$shortcut.Save()
Write-Host "Icon created: $link"
