<#
Office for Herdr: install, update or remove it (Windows; also works in PowerShell on macOS and Linux).

  .\install.ps1               install or update
  .\install.ps1 -Uninstall    remove it
  .\install.ps1 -Version      print the version this script installs

Without the files beside it, it downloads its own release from GitHub:
  & ([scriptblock]::Create((irm https://raw.githubusercontent.com/ibrahimawadhamid/herdr-office/main/install.ps1)))

It only writes inside <Herdr folder>\mods\<name>; no settings, keys or layouts are touched.
Options: -AppHome <Herdr's folder>  -Name <folder name, when "Office" is taken>
         -Ref <release tag or branch to download>  -Url <a .tar.gz or .zip to use instead: a mirror, or a file on disk>
Environment: HERDR_APP_HOME, OFFICE_NAME, OFFICE_REF, OFFICE_URL (the options win).
Exit codes: 0 done, 1 failed, 2 bad option.
#>
[CmdletBinding()]
param(
  [switch]$Uninstall,
  [switch]$Version,
  [string]$AppHome = "",
  [string]$Name = "",
  [string]$Ref = "",
  [string]$Url = ""
)
$ErrorActionPreference = "Stop"
$OfficeVersion = "1.0.0"
$Repo = "ibrahimawadhamid/herdr-office"
$Marker = "Office for Herdr"

function Say([string]$Text) { [Console]::Out.WriteLine($Text) }
# Errors end the run through one handler at the bottom: a .ps1 file exits with the code, while the
# downloaded one-liner (a scriptblock at your prompt) only sets $LASTEXITCODE, so your window stays open.
function Fail([string]$Text, [int]$Code = 1) { [Console]::Error.WriteLine("office: $Text"); throw "OFFICE_EXIT:$Code" }
function Write-Utf8([string]$Path, [string]$Text) {
  [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding $false))
}

$OfficeCode = 0
try {
if ($Version) { Say $OfficeVersion; return }

# Herdr's folder: -AppHome, else $env:HERDR_APP_HOME, else the first that exists of
# $env:XDG_CONFIG_HOME\herdr-app, ~\.config\herdr-app and $env:APPDATA\herdr-app.
if (-not $AppHome) { $AppHome = $env:HERDR_APP_HOME }
if (-not $AppHome) {
  $candidates = @()
  if ($env:XDG_CONFIG_HOME) { $candidates += (Join-Path $env:XDG_CONFIG_HOME "herdr-app") }
  $candidates += (Join-Path (Join-Path $HOME ".config") "herdr-app")
  if ($env:APPDATA) { $candidates += (Join-Path $env:APPDATA "herdr-app") }
  foreach ($c in $candidates) { if (Test-Path -LiteralPath $c -PathType Container) { $AppHome = $c; break } }
  if (-not $AppHome) { Fail "no Herdr app folder found (looked in: $($candidates -join ', ')). Open Herdr once first, or pass -AppHome." }
}
if (-not (Test-Path -LiteralPath $AppHome -PathType Container)) { Fail "no Herdr app folder at $AppHome. Open Herdr once first, or pass -AppHome." }
if (-not $Name) { $Name = if ($env:OFFICE_NAME) { $env:OFFICE_NAME } else { "Office" } }
if ($Name -notmatch '^[A-Za-z0-9 _.-]+$' -or $Name.StartsWith(".") -or $Name -ne $Name.Trim()) { Fail "-Name must be a plain folder name (letters, digits, space, dot, dash, underscore)" 2 }
$Dest = Join-Path (Join-Path $AppHome "mods") $Name

function Test-OwnMod([string]$Dir) {
  $main = Join-Path $Dir "main.js"
  # Ours means main.js starts with the marker; a mod that merely mentions it is not ours.
  return (Test-Path -LiteralPath $main) -and ((Get-Content -LiteralPath $main -TotalCount 1) -match [regex]::Escape($Marker))
}

if ($Uninstall) {
  if (-not (Test-Path -LiteralPath $Dest -PathType Container)) { Fail "Office isn't installed at $Dest" }
  if (-not (Test-Path -LiteralPath (Join-Path $Dest "main.js"))) { Fail "Office isn't installed at $Dest (no main.js there); leaving it alone" }
  if (-not (Test-OwnMod $Dest)) { Fail "$Dest holds a different mod; leaving it alone" }
  $sprites = Join-Path $Dest "sprites"
  if (Test-Path -LiteralPath $sprites) {
    Get-ChildItem -LiteralPath $sprites -Filter "*.svg" | Remove-Item -Force
    if (@(Get-ChildItem -LiteralPath $sprites -Force).Count -eq 0) { Remove-Item -LiteralPath $sprites -Force }
  }
  Get-ChildItem -LiteralPath $Dest -Filter "*.js" | Remove-Item -Force
  Get-ChildItem -LiteralPath $Dest -Filter "*.d.ts" | Remove-Item -Force
  foreach ($f in @("mod.json", "jsconfig.json", ".probe", ".fields.json")) { Remove-Item -LiteralPath (Join-Path $Dest $f) -Force -ErrorAction SilentlyContinue }
  if (@(Get-ChildItem -LiteralPath $Dest -Force).Count -eq 0) { Remove-Item -LiteralPath $Dest -Force; Say "Removed $Dest." }
  else { Say "Removed Office from $Dest; other files there were kept." }
  Say "Tabs that showed it now show an empty pane: close them like any tab."
  return
}

# Where the files come from: beside this script, else a download of this version's release.
$Src = ""
if ($PSScriptRoot) { $Src = Join-Path (Join-Path $PSScriptRoot "mods") "Office" }
$Tmp = $null
$Stage = $null
try {
    if ($Src) {
    # Only our own files count: main.js starts with the marker.
    $beside = Join-Path $Src "main.js"
    if (-not ((Test-Path -LiteralPath $beside) -and ((Get-Content -LiteralPath $beside -TotalCount 1) -match [regex]::Escape($Marker)))) { $Src = "" }
  }
  if (-not $Src) {
    if (-not $Ref) { $Ref = if ($env:OFFICE_REF) { $env:OFFICE_REF } else { "v$OfficeVersion" } }
    if (-not $Url) { $Url = if ($env:OFFICE_URL) { $env:OFFICE_URL } else { "https://github.com/$Repo/archive/$Ref.zip" } }
    $Tmp = Join-Path ([IO.Path]::GetTempPath()) ("office-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $Tmp | Out-Null
    $archive = Join-Path $Tmp ("office" + $(if ($Url -match '\.zip$') { ".zip" } else { ".tar.gz" }))
    if (Test-Path -LiteralPath $Url -PathType Leaf) {
      Say "Using $Url"
      try { Copy-Item -LiteralPath $Url -Destination $archive -Force } catch { Fail "couldn't read $Url" }
    } else {
      # Windows PowerShell 5.1 on older .NET may not offer TLS 1.2 by default, which GitHub requires.
      try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { Write-Verbose "TLS 1.2 is already the default here." }
      Say "Downloading Office ($Ref)..."
      try { Invoke-WebRequest -Uri $Url -OutFile $archive -UseBasicParsing } catch { Fail "couldn't download $Url" }
    }
    $out = Join-Path $Tmp "x"; New-Item -ItemType Directory -Path $out | Out-Null
    try {
      if ($archive.EndsWith(".zip")) { Expand-Archive -LiteralPath $archive -DestinationPath $out }
      else { & tar -xzf $archive -C $out; if ($LASTEXITCODE -ne 0) { throw "tar failed" } }
    } catch { Fail "the download isn't a valid archive" }
    $found = Get-ChildItem -LiteralPath $out -Recurse -Filter "main.js" | Where-Object { $_.Directory.Name -eq "Office" -and $_.Directory.Parent.Name -eq "mods" } | Select-Object -First 1
    if (-not $found) { Fail "the download has no mods/Office/main.js" }
    $Src = $found.Directory.FullName
  }
  foreach ($need in @("main.js", "mod.json", "sprites")) { if (-not (Test-Path -LiteralPath (Join-Path $Src $need))) { Fail "mods/Office/ is incomplete" } }

  # The palette entries name the mod by its folder: follow a different folder name.
  $modJson = Get-Content -LiteralPath (Join-Path $Src "mod.json") -Raw -Encoding UTF8
  if ($Name -ne "Office") {
    $modJson = $modJson.Replace('"mod": "Office"', ('"mod": "' + $Name + '"')).Replace('"name": "Office" }', ('"name": "' + $Name + '" }'))
  }

  $jsFiles = @(Get-ChildItem -LiteralPath $Src -Filter "*.js")
  $svgFiles = @(Get-ChildItem -LiteralPath (Join-Path $Src "sprites") -Filter "*.svg")
  $destMain = Join-Path $Dest "main.js"

  # A folder whose main.js is someone else's is a different mod; an empty one is reused.
  if ((Test-Path -LiteralPath $Dest) -and ((Test-Path -LiteralPath $Dest -PathType Leaf) -or ((Test-Path -LiteralPath $destMain) -and -not (Test-OwnMod $Dest)))) {
    Fail "`"$Name`" is already a different mod in $(Join-Path $AppHome 'mods'). Install under another name: .\install.ps1 -Name `"Office 2`""
  } elseif (Test-Path -LiteralPath $destMain) {
    Say "Updating Office in $Dest"
    # First every file is copied next to its final place (a failed copy changes nothing installed), then
    # each moves in; main.js goes last, so Herdr reloads it with everything else in place.
    $spritesDest = Join-Path $Dest "sprites"
    New-Item -ItemType Directory -Path $spritesDest -Force | Out-Null
    $moves = @()
    foreach ($f in $svgFiles) { $moves += ,@($f.FullName, (Join-Path $spritesDest $f.Name)) }
    foreach ($f in $jsFiles) { if ($f.Name -ne "main.js") { $moves += ,@($f.FullName, (Join-Path $Dest $f.Name)) } }
    try {
      foreach ($m in $moves) { Copy-Item -LiteralPath $m[0] -Destination "$($m[1]).of-new" -Force }
      Copy-Item -LiteralPath (Join-Path $Src "main.js") -Destination "$destMain.of-new" -Force
      Write-Utf8 (Join-Path $Dest "mod.json.of-new") $modJson
    } catch {
      foreach ($m in $moves) { Remove-Item -LiteralPath "$($m[1]).of-new" -Force -ErrorAction SilentlyContinue }
      Remove-Item -LiteralPath "$destMain.of-new" -Force -ErrorAction SilentlyContinue
      Remove-Item -LiteralPath (Join-Path $Dest "mod.json.of-new") -Force -ErrorAction SilentlyContinue
      Fail "couldn't copy the files into $Dest ($($_.Exception.Message))"
    }
    foreach ($m in $moves) { Move-Item -LiteralPath "$($m[1]).of-new" -Destination $m[1] -Force }
    Move-Item -LiteralPath (Join-Path $Dest "mod.json.of-new") -Destination (Join-Path $Dest "mod.json") -Force
    Move-Item -LiteralPath "$destMain.of-new" -Destination $destMain -Force
    # sprites and modules a newer version no longer ships
    foreach ($f in @(Get-ChildItem -LiteralPath $spritesDest -Filter "*.svg")) {
      if (-not (Test-Path -LiteralPath (Join-Path (Join-Path $Src "sprites") $f.Name))) { Remove-Item -LiteralPath $f.FullName -Force }
    }
    foreach ($f in @(Get-ChildItem -LiteralPath $Dest -Filter "*.js")) {
      if (-not (Test-Path -LiteralPath (Join-Path $Src $f.Name))) { Remove-Item -LiteralPath $f.FullName -Force }
    }
  } else {
    Say "Installing Office into $Dest"
    # A first install is built beside the app folder and moved in with one rename, so Herdr never sees
    # the folder without its mod.json (which says: dock nowhere by itself).
    $Stage = Join-Path (Split-Path -Parent $AppHome) (".office-install-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path (Join-Path $Stage "sprites") -Force | Out-Null
    try {
      foreach ($f in $svgFiles) { Copy-Item -LiteralPath $f.FullName -Destination (Join-Path (Join-Path $Stage "sprites") $f.Name) -Force }
      foreach ($f in $jsFiles) { Copy-Item -LiteralPath $f.FullName -Destination (Join-Path $Stage $f.Name) -Force }
      Write-Utf8 (Join-Path $Stage "mod.json") $modJson
    } catch { Fail "couldn't copy the mod ($($_.Exception.Message))" }
    New-Item -ItemType Directory -Path (Join-Path $AppHome "mods") -Force | Out-Null
    if (Test-Path -LiteralPath $Dest -PathType Container) {
      if (@(Get-ChildItem -LiteralPath $Dest -Force).Count -ne 0) { Fail "$Dest exists and is not empty" }
      Remove-Item -LiteralPath $Dest -Force
    }
    try { Move-Item -LiteralPath $Stage -Destination $Dest } catch { Fail "couldn't move the mod into $(Join-Path $AppHome 'mods')" }
    $Stage = $null
  }

  $checker = Get-Command herdr-app -ErrorAction SilentlyContinue
  if ($checker) {
    $old = $env:HERDR_APP_HOME; $env:HERDR_APP_HOME = $AppHome
    # Windows PowerShell 5.1 turns a native program's stderr into an error under "Stop"; this is only a check.
    $eap = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    try { & $checker.Source check $Dest *> $null; if ($LASTEXITCODE -eq 0) { Say "Checked: it loads." } else { Say "Warning: herdr-app check didn't pass. Run: herdr-app check `"$Dest`"" } }
    catch { Say "Warning: herdr-app check couldn't run. Run: herdr-app check `"$Dest`"" }
    finally { $env:HERDR_APP_HOME = $old; $ErrorActionPreference = $eap }
  }
} finally {
  if ($Tmp) { Remove-Item -LiteralPath $Tmp -Recurse -Force -ErrorAction SilentlyContinue }
  if ($Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
}

Say ""
Say "Done. Office $OfficeVersion is installed. To use it:"
Say "  * In Herdr's command palette: `"Office: open for this space`""
Say "  * Or from a terminal of a space:  herdr-app do tab.new '{`"name`":`"Office`",`"mod`":`"$Name`"}'"
Say "  * Or over the window, once:       herdr-app do mod.open '{`"name`":`"$Name`"}'"
} catch {
  $OfficeCode = 1
  if ("$($_.Exception.Message)" -match '^OFFICE_EXIT:(\d+)$') { $OfficeCode = [int]$Matches[1] }
  else { [Console]::Error.WriteLine("office: $($_.Exception.Message)") }
}
if ($OfficeCode -ne 0) {
  if ($PSCommandPath) { exit $OfficeCode }
  $global:LASTEXITCODE = $OfficeCode
}
