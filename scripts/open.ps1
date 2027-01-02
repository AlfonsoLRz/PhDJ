# Opens the dashboard in its own window, and starts PhDJ first if it is not running. The desktop icon runs this.
$ErrorActionPreference='Stop'
function Test-Running {
    [bool][Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Where({$_.Port -eq 5180})
}
$keeper=(Resolve-Path "$PSScriptRoot\autostart.ps1").Path
for($i=0;$i -lt 60 -and !(Test-Running);$i++){
    # Repeated now and then, because a copy that is still stopping makes a new one leave at once.
    if($i % 10 -eq 0){Start-Process powershell.exe -ArgumentList "-NoProfile -WindowStyle Hidden -File `"$keeper`"" -WindowStyle Hidden}
    Start-Sleep -Milliseconds 500
}
# Chrome if it is the default browser, so the layout matches the one in its tabs. Otherwise Edge.
$default=(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' -ErrorAction SilentlyContinue).ProgId
$name=if($default -like 'ChromeHTML*'){'chrome.exe'}else{'msedge.exe'}
$browser='HKCU:','HKLM:' | ForEach-Object {(Get-ItemProperty "$_\Software\Microsoft\Windows\CurrentVersion\App Paths\$name" -ErrorAction SilentlyContinue).'(default)'} | Where-Object {$_} | Select-Object -First 1
if(!$browser){throw "Could not find $name"}
Start-Process $browser.Trim('"') -ArgumentList '--app=http://127.0.0.1:5180'
