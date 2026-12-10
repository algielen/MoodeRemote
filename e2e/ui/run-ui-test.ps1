#Requires -Version 7.0
<#
.SYNOPSIS
    UI test scenario: run MoodeRemote in an Android emulator against the moode-docker
    test container, and drive the real UI with adb (uiautomator + input).

.DESCRIPTION
    Scenario:
      1. (optionally) build the debug APK:        android/gradlew.bat assembleDebug
      2. boot an emulator AVD headless, install + launch MoodeRemote
      3. in Settings, enter the moOde address (default http://10.0.2.2:8080, the
         emulator's alias for the Windows host running the container) and press Save
      4. from the host, start playback on the container (play_item a seeded track)
      5. assert the Now Playing UI shows the track title and a Pause button
      6. tap Pause in the UI -> assert the container reports state=pause and the UI
         offers Play; tap Play -> state=play; tap Stop -> state=stop

    Prereqs: Android SDK (adb on PATH, emulator + one AVD + system image), JDK 17-27,
    and the moode-docker container running on the host (wslc.ps1 up / docker compose up).

    Usage:
        pwsh e2e/ui/run-ui-test.ps1                          # build APK if missing, run scenario
        pwsh e2e/ui/run-ui-test.ps1 -SkipBuild               # reuse existing APK
        pwsh e2e/ui/run-ui-test.ps1 -Avd Pixel_10_Pro -KeepEmulator
        pwsh e2e/ui/run-ui-test.ps1 -HostApi http://localhost:8080 -EmulatorApi http://10.0.2.2:8080
#>
[CmdletBinding()]
param(
    [string]$Avd = '',
    [string]$HostApi = 'http://localhost:8080',
    [string]$EmulatorApi = 'http://10.0.2.2:8080',
    [string]$Apk = (Join-Path $PSScriptRoot '..\..\android\app\build\outputs\apk\debug\app-debug.apk'),
    [string]$Package = 'be.algielen.mooderemote',
    [switch]$SkipBuild,
    [switch]$KeepEmulator,
    [switch]$ReuseEmulator
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$adb = 'adb'
$emulator = if ($env:ANDROID_HOME) { Join-Path $env:ANDROID_HOME 'emulator\emulator.exe' } else { 'emulator' }

$script:failures = 0
function Assert([string]$Name, [bool]$Cond, [string]$Detail = '') {
    if ($Cond) { Write-Host "  PASS $Name" }
    else { $script:failures++; Write-Host "  FAIL $Name$(if ($Detail) { " — $Detail" })" }
}

function Invoke-Adb([string[]]$Args) { & $adb @Args 2>&1 | Out-String }

function Get-UiDump {
    Invoke-Adb @('shell', 'uiautomator', 'dump', '/sdcard/ui.xml') | Out-Null
    Invoke-Adb @('pull', '/sdcard/ui.xml', "$env:TEMP\ui.xml") | Out-Null
    return [xml](Get-Content "$env:TEMP\ui.xml" -Raw)
}

# Find a node by content-desc or text; returns its center [x, y] or $null
function Find-Node([xml]$Ui, [string]$Desc = '', [string]$Text = '', [string]$Class = '') {
    $nodes = $Ui.SelectNodes('//node')
    foreach ($n in $nodes) {
        if ($Desc -and $n.'content-desc' -ne $Desc) { continue }
        if ($Text -and $n.'text' -ne $Text) { continue }
        if ($Class -and $n.'class' -ne $Class) { continue }
        if (-not $n.bounds) { continue }
        if ($n.bounds -match '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {
            return @([int]$Matches[1] + [int]$Matches[3]) / 2, @([int]$Matches[2] + [int]$Matches[4]) / 2
        }
    }
    return $null
}

function Tap-Desc([string]$Desc) {
    $ui = Get-UiDump
    $pt = Find-Node $ui -Desc $Desc
    if (-not $pt) { return $false }
    Invoke-Adb @('shell', 'input', 'tap', "$($pt[0])", "$($pt[1])") | Out-Null
    return $true
}

function Tap-Text([string]$Text) {
    $ui = Get-UiDump
    $pt = Find-Node $ui -Text $Text
    if (-not $pt) { return $false }
    Invoke-Adb @('shell', 'input', 'tap', "$($pt[0])", "$($pt[1])") | Out-Null
    return $true
}

function Wait-Node([string]$Desc = '', [string]$Text = '', [int]$TimeoutSec = 30) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        $pt = Find-Node (Get-UiDump) -Desc $Desc -Text $Text
        if ($pt) { return $true }
        Start-Sleep -Milliseconds 700
    }
    return $false
}

function Get-MoodeCmd([string]$Cmd) {
    return Invoke-RestMethod "$HostApi/command/?cmd=$([Uri]::EscapeDataString($Cmd))"
}

function Get-MpdValue([string]$Key) {
    $map = Get-MoodeCmd 'status'
    foreach ($v in $map.PSObject.Properties.Value) {
        if ($v -is [string] -and $v.StartsWith("$Key`: ")) { return $v.Substring($Key.Length + 2) }
    }
    return $null
}

# ---- 0. container up? ----
Write-Host "UI test scenario: MoodeRemote (emulator) -> moode-docker ($HostApi)"
try {
    $null = Get-MoodeCmd 'status'
    Write-Host "  moOde container reachable at $HostApi"
} catch {
    throw "moOde container not reachable at $HostApi — start it first (pwsh ../moode-docker/scripts/wslc.ps1 up)"
}

# ---- 1. build APK ----
if (-not $SkipBuild -and -not (Test-Path $Apk)) {
    Write-Host 'Building debug APK (android/gradlew.bat assembleDebug)...'
    $env:ANDROID_HOME = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { 'C:\Users\' + $env:USERNAME + '\AppData\Local\Android\Sdk' }
    Push-Location (Join-Path $ProjectRoot 'android')
    try { & .\gradlew.bat assembleDebug --console=plain | Out-Null } finally { Pop-Location }
}
if (-not (Test-Path $Apk)) { throw "APK not found: $Apk (run without -SkipBuild to build it)" }

# ---- 2. boot emulator (or reuse an already-booted one) ----
$emuProc = $null
if ($ReuseEmulator) {
    $null = Invoke-Adb @('wait-for-device')
    $deadline = (Get-Date).AddMinutes(20)
    $booted = $false
    while ((Get-Date) -lt $deadline) {
        $lines = (Invoke-Adb @('shell', 'getprop', 'sys.boot_completed')) -split "`r?`n"
        if ($lines -contains '1') { $booted = $true; break }
        Start-Sleep -Seconds 3
    }
    if (-not $booted) { throw 'ReuseEmulator: no booted device found within 5 minutes' }
    Write-Host '  reusing already-running emulator'
} else {
    if (-not $Avd) { $Avd = (& $emulator -list-avds | Select-Object -First 1).Trim() }
    if (-not $Avd) { throw 'No AVD found — create one with avdmanager' }
    Write-Host "Booting emulator AVD '$Avd' (headless)..."
    # Clear stale locks left by killed emulator instances, else the new one exits silently
    $avdDir = Join-Path $env:USERPROFILE ".android\avd\$Avd.avd"
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $avdDir 'multiinstance.lock'), (Join-Path $avdDir 'hardware-qemu.ini.lock')
    # The emulator only registers with an already-running adb server — start it first
    & $adb start-server | Out-Null
    # ro.adb.secure=0: skip the RSA "allow this computer" dialog (google_apis/playstore
    # images otherwise show it and headless runs can never tap it)
    $emuProc = Start-Process -FilePath $emulator -ArgumentList @('-avd', $Avd, '-no-window', '-no-audio', '-no-boot-anim', '-gpu', 'swiftshader_indirect', '-no-snapshot-save', '-prop', 'ro.adb.secure=0', '-prop', 'ro.debuggable=1') -PassThru
    $null = Invoke-Adb @('wait-for-device')
    $deadline = (Get-Date).AddMinutes(20)
    $booted = $false
    while ((Get-Date) -lt $deadline) {
        # any output line equal to '1' (ignore adb daemon start-up noise on stderr)
        $lines = (Invoke-Adb @('shell', 'getprop', 'sys.boot_completed')) -split "`r?`n"
        if ($lines -contains '1') { $booted = $true; break }
        Start-Sleep -Seconds 3
    }
    if (-not $booted) { throw 'Emulator did not boot in 20 minutes' }
    Write-Host '  emulator booted'
}

try {
    # ---- 3. install + launch ----
    Write-Host "Installing $Apk ..."
    Invoke-Adb @('install', '-r', $Apk) | Out-Null
    Invoke-Adb @('shell', 'am', 'start', '-n', "$Package/.MainActivity") | Out-Null

    # Dismiss any system permission dialog (notification permission on Android 13+)
    Start-Sleep -Seconds 4
    if (Wait-Node -Text 'Allow' -TimeoutSec 5) { Tap-Text 'Allow'; Start-Sleep -Seconds 1 }

    # ---- 4. Settings: enter moOde address, Save ----
    Write-Host "Settings: entering $EmulatorApi ..."
    Assert 'settings screen shown (Save button)' (Wait-Node -Text 'Save' -TimeoutSec 30)
    $ui = Get-UiDump
    $field = Find-Node $ui -Class 'android.widget.EditText'
    Assert 'address text field found' ($null -ne $field)
    Invoke-Adb @('shell', 'input', 'tap', "$($field[0])", "$($field[1])") | Out-Null
    Start-Sleep -Milliseconds 500
    Invoke-Adb @('shell', 'input', 'text', ($EmulatorApi -replace ' ', '%s')) | Out-Null
    Start-Sleep -Milliseconds 500
    Assert 'Save tapped' (Tap-Text 'Save')

    # ---- 5. Now Playing appears; start playback from the host ----
    Assert 'now playing screen shown' (Wait-Node -Text 'moOde Remote' -TimeoutSec 20)
    $null = Get-MoodeCmd 'play_item Album One/track1.flac'
    Assert 'UI shows track title "Sine 440"' (Wait-Node -Text 'Sine 440' -TimeoutSec 15)
    Assert 'UI shows artist "Test Artist"' (Wait-Node -Text 'Test Artist' -TimeoutSec 5)
    Assert 'UI offers Pause while playing' (Wait-Node -Desc 'Pause' -TimeoutSec 5)

    # ---- 6. tap Pause in the UI -> container goes to pause ----
    Assert 'Pause tapped' (Tap-Desc 'Pause')
    $deadline = (Get-Date).AddSeconds(10)
    $paused = $false
    while ((Get-Date) -lt $deadline) {
        if ((Get-MpdValue 'state') -eq 'pause') { $paused = $true; break }
        Start-Sleep -Milliseconds 500
    }
    Assert 'container reports state=pause after UI tap' $paused
    Assert 'UI offers Play while paused' (Wait-Node -Desc 'Play' -TimeoutSec 8)

    # ---- 7. tap Play -> playing again; then Stop ----
    Assert 'Play tapped' (Tap-Desc 'Play')
    $deadline = (Get-Date).AddSeconds(10)
    $playing = $false
    while ((Get-Date) -lt $deadline) {
        if ((Get-MpdValue 'state') -eq 'play') { $playing = $true; break }
        Start-Sleep -Milliseconds 500
    }
    Assert 'container reports state=play after UI tap' $playing
    Assert 'Stop tapped' (Tap-Desc 'Stop')
    $deadline = (Get-Date).AddSeconds(10)
    $stopped = $false
    while ((Get-Date) -lt $deadline) {
        if ((Get-MpdValue 'state') -eq 'stop') { $stopped = $true; break }
        Start-Sleep -Milliseconds 500
    }
    Assert 'container reports state=stop after UI tap' $stopped
} finally {
    if (-not $KeepEmulator -and -not $ReuseEmulator) {
        Invoke-Adb @('emu', 'kill') | Out-Null
        if ($emuProc -and -not $emuProc.HasExited) { Stop-Process -Id $emuProc.Id -Force -ErrorAction SilentlyContinue }
    }
}

if ($script:failures -eq 0) { Write-Host "`nUI scenario: all checks passed"; exit 0 }
Write-Host "`nUI scenario: $script:failures check(s) FAILED"; exit 1
