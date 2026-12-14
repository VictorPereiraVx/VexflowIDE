# Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$installRoot = 'D:\VexflowIDE'
& (Join-Path $PSScriptRoot 'build-launcher.ps1')
$locationDir = Join-Path $env:LOCALAPPDATA 'Vexflow'
New-Item -ItemType Directory -Path $locationDir -Force | Out-Null
Set-Content -LiteralPath (Join-Path $locationDir 'install-root.txt') -Value $installRoot -Encoding ascii
New-Item -ItemType Directory -Path $installRoot -Force | Out-Null
# Immutable engine versions let an existing traced program finish while an update is installed.
$engineHash = (Get-FileHash -LiteralPath (Join-Path $projectRoot 'engine-publish\Vexflow.Engine.dll') -Algorithm SHA256).Hash.Substring(0,16).ToLowerInvariant()
$engineDir = Join-Path $installRoot "engines\$engineHash"
if (-not (Test-Path -LiteralPath (Join-Path $engineDir '.complete'))) {
    New-Item -ItemType Directory -Path $engineDir -Force | Out-Null
    Copy-Item -Path (Join-Path $projectRoot 'engine-publish\*') -Destination $engineDir -Recurse -Force
    Set-Content -LiteralPath (Join-Path $engineDir '.complete') -Value $engineHash
}
$engineDll = Join-Path $engineDir 'Vexflow.Engine.dll'
$demoDir = Join-Path $installRoot 'demo'
New-Item -ItemType Directory -Path $demoDir -Force | Out-Null
Copy-Item -Path (Join-Path $projectRoot 'demo\*') -Destination $demoDir -Recurse -Force
$extensionDir = Join-Path $installRoot 'extensions\vexflow.vexflow-core-0.1.0'
New-Item -ItemType Directory -Path $extensionDir -Force | Out-Null
Copy-Item -Path (Join-Path $projectRoot 'extension\*') -Destination $extensionDir -Recurse -Force
$userDir = Join-Path $installRoot 'profile\User'
New-Item -ItemType Directory -Path $userDir -Force | Out-Null
$settingsPath = Join-Path $userDir 'settings.json'
if (-not (Test-Path -LiteralPath $settingsPath)) {
    $settings = @{
        'workbench.colorTheme'='Vexflow Midnight'; 'workbench.startupEditor'='none';
        'window.title'='${rootName}${separator}${activeEditorShort}${separator}Vexflow IDE';
        'window.commandCenter'=$false; 'window.restoreWindows'='all'; 'window.zoomLevel'=-0.5;
        'workbench.layoutControl.enabled'=$false; 'workbench.editor.enablePreview'=$false;
        'editor.fontFamily'='Cascadia Code, Consolas, monospace'; 'editor.fontSize'=14;
        'editor.lineHeight'=23; 'editor.minimap.enabled'=$false; 'editor.bracketPairColorization.enabled'=$true;
        'breadcrumbs.enabled'=$true; 'files.autoSave'='off';
        'telemetry.telemetryLevel'='off'; 'update.mode'='none';
        'git.openRepositoryInParentFolders'='never'; 'extensions.ignoreRecommendations'=$true;
        'vexflow.enginePath'=$engineDll;
        'vexflow.autoOpenCity'=$true; 'dotnetAcquisitionExtension.existingDotnetPath'=@(@{'extensionId'='muhammad-sammy.csharp';'path'='C:\Program Files\dotnet\dotnet.exe'})
    }
    $settings | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $settingsPath -Encoding utf8
}
$loadedSettings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
$cleanSettings = @{}
foreach ($setting in $loadedSettings.PSObject.Properties) { $cleanSettings[$setting.Name] = $setting.Value }
$cleanSettings['chat.disableAIFeatures'] = $true
$cleanSettings['security.workspace.trust.enabled'] = $false
$cleanSettings['workbench.activityBar.location'] = 'hidden'
$cleanSettings['workbench.sideBar.location'] = 'left'
$cleanSettings['workbench.secondarySideBar.defaultVisibility'] = 'hidden'
$cleanSettings['workbench.editor.autoLockGroups'] = @{'mainThreadWebview-vexflow.city'=$true}
$cleanSettings['window.commandCenter'] = $false
$cleanSettings['window.titleBarStyle'] = 'native'
$cleanSettings['window.menuBarVisibility'] = 'hidden'
$cleanSettings['window.title'] = '${rootName}${separator}Vexflow IDE'
$cleanSettings['window.zoomLevel'] = 0
$cleanSettings['workbench.statusBar.visible'] = $false
$cleanSettings['workbench.editor.showTabs'] = 'none'
$cleanSettings['workbench.editor.editorActionsLocation'] = 'hidden'
$cleanSettings['editor.codeLens'] = $false
$cleanSettings['editor.minimap.enabled'] = $false
$cleanSettings['breadcrumbs.enabled'] = $false
$cleanSettings['editor.stickyScroll.enabled'] = $false
$cleanSettings['files.exclude'] = @{'**/bin'=$true;'**/obj'=$true}
$cleanSettings['csharp.suppressBuildAssetsNotification'] = $true
$cleanSettings['csharp.suppressDotnetRestoreNotification'] = $true
$cleanSettings['vexflow.enginePath'] = $engineDll
$cleanSettings | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $settingsPath -Encoding utf8
@(@{key='f5';command='vexflow.run'},@{key='shift+f5';command='vexflow.stop'},@{key='ctrl+shift+m';command='vexflow.openCity'}) | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $userDir 'keybindings.json') -Encoding utf8
$desktopDir = [Environment]::GetFolderPath('Desktop')
Copy-Item -LiteralPath (Join-Path $projectRoot 'Vexflow IDE.exe') -Destination (Join-Path $desktopDir 'Vexflow IDE.exe') -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'Vexflow IDE.exe') -Destination (Join-Path $installRoot 'Vexflow IDE.exe') -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'AUTHORS.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'docs') -Destination $installRoot -Recurse -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'README.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'CITY-METRICS.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'ASSET-SOURCES.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'ASSETS.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'PLANO_IMPLEMENTACAO.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'PAYLOAD-METRICS.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'CSHARP-COMPATIBILITY.md') -Destination $installRoot -Force
Copy-Item -LiteralPath (Join-Path $projectRoot 'THIRD-PARTY.md') -Destination $installRoot -Force
Write-Output "Vexflow IDE instalada em $installRoot"
Write-Output "Executável: $(Join-Path $desktopDir 'Vexflow IDE.exe')"
