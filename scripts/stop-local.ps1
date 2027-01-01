$ErrorActionPreference='Stop'
$exe=(Resolve-Path "$PSScriptRoot\..\.sdk\dotnet.exe").Path
$listener=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 5180 -State Listen
$proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
if($proc.ExecutablePath -ne $exe -or $proc.CommandLine -notlike '*\Deck.dll*'){
    throw 'The listener is not the local Deck application.'
}
Stop-Process -Id $proc.ProcessId
