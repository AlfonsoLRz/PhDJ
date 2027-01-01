# Stops DjResearch and, if it is running, the script that keeps it alive. It starts again with Windows when installed.
$ErrorActionPreference='Stop'
$exe=(Resolve-Path "$PSScriptRoot\..\.sdk\dotnet.exe").Path
$keeper=[regex]::Escape((Join-Path (Resolve-Path $PSScriptRoot).Path 'autostart.ps1'))+'"?\s*$'
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object {$_.ProcessId -ne $PID -and $_.CommandLine -match $keeper} | ForEach-Object {Stop-Process -Id $_.ProcessId}
$listener=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue
if(!$listener){Write-Host 'DjResearch is not running.';return}
$proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
if($proc.ExecutablePath -ne $exe -or $proc.CommandLine -notlike '*\Deck.dll*'){
    throw 'The listener is not the local Deck application.'
}
Stop-Process -Id $proc.ProcessId
