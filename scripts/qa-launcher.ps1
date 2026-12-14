# Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$projectRoot = Split-Path -Parent $PSScriptRoot
$assembly = [Reflection.Assembly]::LoadFile((Join-Path $projectRoot 'Vexflow IDE.exe'))
$launcherType = $assembly.GetType('Launcher')
$flags = [Reflection.BindingFlags]'Static,NonPublic'
$resolveMethod = $launcherType.GetMethod('ResolveInstall', $flags)
$quoteMethod = $launcherType.GetMethod('Quote', $flags)
$argumentMethod = $launcherType.GetMethod('BuildArguments', $flags)
$fixtureRoot = Join-Path 'D:\VexflowIDE' ('qa-launcher-paths-' + [Guid]::NewGuid().ToString('N'))
$localRoot = Join-Path $fixtureRoot 'Instalação local com espaços'
$movedRoot = Join-Path $fixtureRoot 'Instalação movida'
$absentRoot = Join-Path $fixtureRoot 'ausente'
$pointer = Join-Path $fixtureRoot 'install-root.txt'
foreach ($candidate in @($localRoot, $movedRoot)) {
    New-Item -ItemType Directory -Path (Join-Path $candidate 'app\resources\app') -Force | Out-Null
    Set-Content -LiteralPath (Join-Path $candidate 'app\Vexflow.exe') -Value 'fixture' -Encoding utf8
    Set-Content -LiteralPath (Join-Path $candidate 'app\resources\app\product.json') -Value '{}' -Encoding utf8
}
$checks = New-Object 'System.Collections.Generic.List[string]'
function Check-Resolution([string]$label, [string]$nearby, [string[]]$fallback, [string]$expected) {
    $result = $resolveMethod.Invoke($null, [object[]]@($nearby.ToString(), $pointer.ToString(), $fallback))
    if ($result.Root -ne $expected) { throw "$label resolved '$($result.Root)', expected '$expected'." }
    $checks.Add($label)
}
Set-Content -LiteralPath $pointer -Value $absentRoot -Encoding utf8
Check-Resolution 'launcher beside installation survives stale pointer' $localRoot @($movedRoot) $localRoot
Check-Resolution 'desktop recovers moved installation from stale pointer' $absentRoot @($movedRoot) $movedRoot
Set-Content -LiteralPath $pointer -Value ('"' + $localRoot + '"') -Encoding utf8
Check-Resolution 'quoted Unicode installation path with spaces' $absentRoot @($movedRoot) $localRoot
Set-Content -LiteralPath $pointer -Value (Join-Path $localRoot 'app\Vexflow.exe') -Encoding utf8
Check-Resolution 'pointer accepts actual executable path' $absentRoot @($movedRoot) $localRoot
Set-Content -LiteralPath $pointer -Value (Join-Path $localRoot 'app') -Encoding utf8
Check-Resolution 'pointer accepts application folder' $absentRoot @($movedRoot) $localRoot
Set-Content -LiteralPath $pointer -Value '?:invalid|path' -Encoding utf8
Check-Resolution 'malformed pointer falls back safely' $absentRoot @($movedRoot) $movedRoot
try {
    $null = $resolveMethod.Invoke($null, [object[]]@($absentRoot.ToString(), $pointer.ToString(), [string[]]@($absentRoot)))
    throw 'Missing installation unexpectedly resolved.'
} catch {
    if ($_.Exception.GetBaseException() -isnot [IO.FileNotFoundException]) { throw }
    $checks.Add('missing installation gives actionable error')
}
$quoted = $quoteMethod.Invoke($null, [object[]]@('D:\Projeto com espaço\'))
if ($quoted -cne '"D:\Projeto com espaço\\"') { throw "Trailing slash quoting is wrong: $quoted" }
$checks.Add('Windows argument quoting preserves trailing slash')
$quoted = $quoteMethod.Invoke($null, [object[]]@('value"quoted'))
if ($quoted -cne '"value\"quoted"') { throw "Embedded quote escaping is wrong: $quoted" }
$checks.Add('Windows argument quoting preserves embedded quotes')
$arguments = $argumentMethod.Invoke($null, [object[]]@($localRoot.ToString(), [string[]]@('--user-data-dir', 'D:\Perfil antigo', '--user-data-dir=D:\Perfil novo', '--extensions-dir=D:\Extensões', '--locale', 'en', 'D:\Projeto.csproj')))
foreach ($flag in @('--user-data-dir', '--extensions-dir', '--locale')) {
    if ([regex]::Matches($arguments, [regex]::Escape($flag)).Count -ne 1) { throw "Duplicate CLI flag survived: $arguments" }
}
if (-not $arguments.Contains('"D:\Perfil novo"') -or -not $arguments.Contains('"D:\Extensões"') -or -not $arguments.Contains('"en"')) { throw "Explicit CLI override lost: $arguments" }
$checks.Add('CLI overrides appear once, preventing Electron array-path startup crash')
@{ passed = $true; checks = $checks; fixtureRoot = $fixtureRoot; desktop = [Environment]::GetFolderPath('Desktop') } | ConvertTo-Json -Depth 4
