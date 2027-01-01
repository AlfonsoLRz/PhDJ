# Puts a DjResearch icon on the Windows desktop. It opens the dashboard in its own window, without tabs.
#   -Remove  delete the icon
param([switch]$Remove)
$ErrorActionPreference='Stop'
$link=Join-Path ([Environment]::GetFolderPath('Desktop')) 'DjResearch.lnk'
if($Remove){
    if(Test-Path $link){Remove-Item $link}
    Write-Host 'Icon removed.';return
}
# Chrome if it is the default browser, so the layout matches the one in its tabs. Otherwise Edge.
$default=(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' -ErrorAction SilentlyContinue).ProgId
$name=if($default -like 'ChromeHTML*'){'chrome.exe'}else{'msedge.exe'}
$browser='HKCU:','HKLM:' | ForEach-Object {(Get-ItemProperty "$_\Software\Microsoft\Windows\CurrentVersion\App Paths\$name" -ErrorAction SilentlyContinue).'(default)'} | Where-Object {$_} | Select-Object -First 1
if(!$browser){throw "Could not find $name"}
$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath=$browser.Trim('"')
$shortcut.Arguments='--app=http://127.0.0.1:5180'
$shortcut.IconLocation=(Resolve-Path "$PSScriptRoot\djresearch.ico").Path
$shortcut.Description='DjResearch dashboard'
$shortcut.Save()
Write-Host "Icon created: $link ($name)"
