# Keeps PhDJ running while you are signed in.
#   -Install  start with Windows and trust the current Wi-Fi network
#   -Trust    also open to the iPad on the current Wi-Fi network
#   -Forget   stop trusting the current Wi-Fi network
#   -Remove   do not start with Windows any more
# On trusted networks the dashboard listens on Wi-Fi. Anywhere else only this PC can reach it.
param([switch]$Install,[switch]$Trust,[switch]$Forget,[switch]$Remove)
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
$data=Join-Path $env:LOCALAPPDATA 'Deck'
$trusted=Join-Path $data 'trusted-networks.json'
$link=Join-Path ([Environment]::GetFolderPath('Startup')) 'PhDJ.lnk'
$launch="-NoProfile -WindowStyle Hidden -File `"$PSCommandPath`""
New-Item -ItemType Directory -Force $data | Out-Null

function Get-Wifi {
    $found=@(Get-NetConnectionProfile -InterfaceAlias 'Wi-Fi' -ErrorAction SilentlyContinue)
    $address=@(Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 -AddressState Preferred -ErrorAction SilentlyContinue)
    if($found.Count -ne 1 -or $address.Count -ne 1){return}
    # Windows gives a different ID to another network that reuses the same name.
    [pscustomobject]@{Id=$found[0].InstanceID;Name=$found[0].Name;Address=$address[0].IPAddress}
}
function Read-Trusted {
    if(Test-Path $trusted){try{foreach($n in (Get-Content $trusted -Raw -Encoding UTF8 | ConvertFrom-Json)){$n}}catch{}}
}
function Save-Trusted($list){
    ConvertTo-Json -InputObject @($list | Select-Object Id,Name) | Set-Content $trusted -Encoding UTF8
}
function Add-Current {
    $wifi=Get-Wifi
    if(!$wifi){Write-Host 'Not connected to Wi-Fi. Run this again with -Trust once you are.';return}
    Save-Trusted (@(Read-Trusted | Where-Object Id -ne $wifi.Id)+$wifi)
    Write-Host "Trusted network: $($wifi.Name)"
}

if($Trust){Add-Current;return}
if($Forget){
    $wifi=Get-Wifi
    if(!$wifi){throw 'Connect to the Wi-Fi network you want to forget'}
    Save-Trusted @(Read-Trusted | Where-Object Id -ne $wifi.Id)
    Write-Host "No longer trusted: $($wifi.Name)";return
}
if($Remove){
    if(Test-Path $link){Remove-Item $link}
    Write-Host 'PhDJ no longer starts with Windows. Use stop-local.ps1 to stop it now.';return
}
if($Install){
    Add-Current
    $shell=New-Object -ComObject WScript.Shell
    $shortcut=$shell.CreateShortcut($link)
    $shortcut.TargetPath=(Get-Command powershell.exe).Source
    $shortcut.Arguments=$launch
    $shortcut.WorkingDirectory=$root
    $shortcut.WindowStyle=7
    $shortcut.Description='PhDJ dashboard'
    $shortcut.Save()
    Write-Host "Starts with Windows: $link";return
}

$single=New-Object Threading.Mutex($false,'Local\PhDJAutostart')
try{if(!$single.WaitOne(0)){return}}catch [Threading.AbandonedMutexException]{}
function Write-Log($text){
    $log=Join-Path $data 'autostart.log'
    if((Test-Path $log) -and (Get-Item $log).Length -gt 100KB){Remove-Item $log}
    Add-Content $log "$(Get-Date -Format s) $text" -Encoding UTF8
}
function Get-Mode {
    $wifi=Get-Wifi
    if($wifi -and (@(Read-Trusted).Id -contains $wifi.Id)){"wifi $($wifi.Address)"}else{'local'}
}
function Stop-Deck {
    Get-CimInstance Win32_Process -Filter "ParentProcessId=$($child.Id) AND Name='dotnet.exe'" | ForEach-Object {Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue}
    if(!$child.WaitForExit(5000)){$child.Kill()}
}
$child=$null;$mode='';$seen='';$failures=0
while($true){
    try{
        if($child -and $child.HasExited -and $child.ExitCode -eq 86){Write-Log 'Stopped from the dashboard';return}
        $want=Get-Mode
        # Act on a change only when it lasts, because Wi-Fi drops for a moment now and then.
        if($child -and !$child.HasExited -and $want -ne $mode -and $want -eq $seen){Write-Log "Network changed to $want";Stop-Deck}
        $seen=$want
        if(!$child -or $child.HasExited){
            $busy=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Where({$_.Port -in 5180,5182})
            if(!$busy){
                if($child -and $want -eq $mode){$failures++}else{$failures=0}
                # A crash loop slows down to one try every five minutes.
                if($failures){Write-Log "Stopped unexpectedly ($failures). See error.log";Start-Sleep ([Math]::Min(300,10*$failures))}
                $arguments=@('-NoProfile','-File',"`"$root\scripts\start.ps1`"")
                if($want -ne 'local'){$arguments+='-Wifi'}
                $child=Start-Process powershell.exe -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput "$root\out.log" -RedirectStandardError "$root\error.log"
                $null=$child.Handle
                $mode=$want
                Write-Log "Started: $mode"
            }
        }elseif(((Get-Date)-$child.StartTime).TotalMinutes -gt 10){$failures=0}
    }catch{Write-Log "$_"}
    if($child -and !$child.HasExited){$null=$child.WaitForExit(8000)}else{Start-Sleep 8}
}
