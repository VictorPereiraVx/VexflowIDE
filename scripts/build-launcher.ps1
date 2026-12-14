# Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler)) { throw 'Compilador .NET Framework não encontrado.' }
$output = Join-Path $projectRoot 'Vexflow IDE.exe'
& $compiler /nologo /target:winexe /optimize+ /platform:anycpu "/out:$output" "/win32icon:$(Join-Path $projectRoot 'vexflow.ico')" /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll (Join-Path $projectRoot 'launcher\Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw "A compilação do inicializador falhou: $LASTEXITCODE" }
Write-Output "Inicializador compilado: $output"
