param(
    [Parameter(Mandatory)][ValidatePattern('^swiftletcare_(final_validation|remediation)_\w+$')][string]$Database,
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_-]+$')][string]$DeviceId,
    [Parameter(Mandatory)][string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ((docker port swiftletcare-source-qa-db 5432) -ne '127.0.0.1:55439' -or
    (docker port swiftletcare-source-qa-mqtt 1883) -ne '127.0.0.1:51889') {
    throw 'Expected SwiftletCare QA database and broker on 55439 and 51889.'
}
$sql = "select z.house_id,z.id,d.device_id from swiftletcare.devices d join swiftletcare.zones z on z.id=d.zone_id join swiftletcare.houses h on h.id=z.house_id where d.device_id='$DeviceId' and d.type='ESP32' and d.enabled and z.active and h.active"
$dbUser = docker exec swiftletcare-source-qa-db printenv POSTGRES_USER
$identity = @(docker exec swiftletcare-source-qa-db psql -XAt -v ON_ERROR_STOP=1 -U $dbUser -d $Database -c $sql)
if ($LASTEXITCODE -ne 0 -or $identity.Count -ne 1 -or $identity[0] -notmatch '^\d+\|\d+\|[A-Za-z0-9_-]+$') {
    throw 'Expected exactly one active, enabled QA ESP32.'
}
$house, $zone, $device = $identity[0].Split('|')
if (netstat -ano | Select-String ':(4001|3334)\s+\S+\s+LISTENING' -Quiet) {
    throw 'RFC2217 port 4001 or debug port 3334 is occupied.'
}
$pio = Get-Command pio -ErrorAction SilentlyContinue
$pioPath = if ($pio) { $pio.Source } else { Join-Path $env:USERPROFILE '.platformio/penv/Scripts/pio.exe' }
if (!(Test-Path -LiteralPath $pioPath)) { throw 'PlatformIO executable not found.' }
$stage = (New-Item -ItemType Directory -Path $OutputDirectory).FullName
foreach ($path in @('src', 'include', 'platformio.ini', 'diagram.json')) {
    Copy-Item -LiteralPath (Join-Path "$root/firmware" $path) -Destination $stage -Recurse
}
New-Item -ItemType Directory -Path "$stage/.pio" | Out-Null
@"
#define SC_MQTT_PORT 51889
#define SC_HOUSE_ID "$house"
#define SC_ZONE_ID "$zone"
#define SC_DEVICE_ID "$device"
"@ | Set-Content -LiteralPath "$stage/.pio/swiftletcare-demo.h" -Encoding ASCII
@'
[wokwi]
version = 1
firmware = ".pio/build/esp32demo/firmware.bin"
elf = ".pio/build/esp32demo/firmware.elf"
rfc2217ServerPort = 4001
gdbServerPort = 3334
'@ | Set-Content -LiteralPath "$stage/wokwi.toml" -Encoding ASCII
& $pioPath run -d $stage -e esp32demo
if ($LASTEXITCODE -ne 0) { throw 'QA firmware build failed.' }
[ordered]@{
    commit = (git -C $root rev-parse HEAD)
    sourceChanges = @(git -C $root status --short -- firmware)
    database = $Database
    mqttPort = 51889
    topic = "swiftletcare/$house/$zone/$device"
    sha256 = (Get-FileHash -LiteralPath "$stage/.pio/build/esp32demo/firmware.bin").Hash
    sourceFiles = @(Get-ChildItem "$stage/src","$stage/include" -File -Recurse | Get-FileHash |
        ForEach-Object { @{ path = $_.Path.Substring($stage.Length + 1); sha256 = $_.Hash } })
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$stage/firmware-manifest.json" -Encoding UTF8
Get-Content -LiteralPath "$stage/firmware-manifest.json"
