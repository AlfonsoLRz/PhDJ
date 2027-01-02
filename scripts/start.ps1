param([switch]$Share,[switch]$Build,[switch]$Wifi)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$dotnet=if(Test-Path .sdk\dotnet.exe){(Resolve-Path .sdk\dotnet.exe).Path}else{'dotnet.exe'}
$dll='bin\Debug\net10.0-windows10.0.19041.0\Deck.dll'
if($Build -or !(Test-Path "backend\$dll") -or !(Test-Path backend\wwwroot\index.html)){
    Push-Location frontend
    try {
        npm.cmd ci
        if($LASTEXITCODE){throw 'npm install failed'}
        .\node_modules\.bin\tsc.cmd
        if($LASTEXITCODE){throw 'Type checking failed'}
        .\node_modules\.bin\vite.cmd build --outDir ../backend/wwwroot --emptyOutDir
        if($LASTEXITCODE){throw 'Dashboard build failed'}
    } finally {Pop-Location}
    & $dotnet build backend
    if($LASTEXITCODE){throw 'Backend build failed'}
}
if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Where({$_.Port -in 5180,5182})){
    throw 'Deck ports in use. Stop the local instance first.'
}
$env:DECK_HOST=$null
$env:DECK_WIFI=$null
$env:DECK_SUBNET=$null
if($Wifi){
    if($Share){throw 'Choose either Wi-Fi or Tailscale'}
    $addr=@(Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 -AddressState Preferred)
    if($addr.Count -ne 1 -or $addr[0].PrefixLength -lt 16){throw 'Expected one active home Wi-Fi address'}
    $ip=$addr[0].IPAddress
    if($ip -notmatch '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)'){throw 'Use a private IPv4 network'}
    $prefix=$addr[0].PrefixLength
    $bytes=[IPAddress]::Parse($ip).GetAddressBytes()
    for($i=$prefix;$i -lt 32;$i++){
        $bytes[$i -shr 3]=$bytes[$i -shr 3] -band (-bnot (128 -shr ($i % 8)))
    }
    $env:DECK_SUBNET=($bytes -join '.') + "/$prefix"
    $env:DECK_WIFI=$ip
    Write-Host "Wi-Fi dashboard https://${ip}:5182"
}
if($Share){
    $status=tailscale status --json | ConvertFrom-Json
    if($status.BackendState -ne 'Running'){throw 'Connect Tailscale first'}
    $config=tailscale serve status --json | ConvertFrom-Json
    if($LASTEXITCODE -or $config.Web -or $config.TCP){throw 'Check existing Tailscale Serve configuration first'}
    $env:DECK_HOST=$status.Self.DNSName.TrimEnd('.')
    if(!$env:DECK_HOST){throw 'Enable MagicDNS first'}
}
Push-Location backend
try{
    if($Share){
        $server=Start-Process -FilePath $dotnet -ArgumentList $dll -WindowStyle Hidden -PassThru
        Start-Sleep 2
        if($server.HasExited){throw 'Deck failed to start'}
        Write-Host 'Open http://127.0.0.1:5180 and tap Pair device. Press Ctrl+C here to stop.'
        tailscale serve --https=443 http://127.0.0.1:5182
    }else{
        Write-Host 'Open http://127.0.0.1:5180. Press Ctrl+C here to stop.'
        & $dotnet $dll
    }
}finally{
    if($server -and !$server.HasExited){$server.Kill()}
    $env:DECK_HOST=$null
    $env:DECK_WIFI=$null
    $env:DECK_SUBNET=$null
    Pop-Location
}
# Stopped from the dashboard.
if($LASTEXITCODE -eq 86){exit 86}
