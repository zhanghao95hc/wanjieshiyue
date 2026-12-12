$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$stage = Join-Path $tempRoot ('oath-package-' + [Guid]::NewGuid().ToString('N'))
$output = Join-Path $root 'release'
New-Item -ItemType Directory -Path $stage | Out-Null
Push-Location $root
try {
    $www = Join-Path $stage 'www'
    & node node_modules/typescript/bin/tsc -b
    if ($LASTEXITCODE) { throw 'TypeScript build failed.' }
    & node node_modules/vite/bin/vite.js build --mode playtest --outDir $www
    if ($LASTEXITCODE) { throw 'Vite build failed.' }
    & node scripts/trim-release.mjs $www
    if ($LASTEXITCODE) { throw 'Asset trimming failed.' }
    $fingerprint = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes((Join-Path $www 'index.html')))).Replace('-','').Substring(0,16)
    [IO.File]::WriteAllText((Join-Path $www 'build-id.txt'), "worlds-oath-$version-$fingerprint")
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    if (!(Test-Path $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe' }
    & $compiler /nologo /codepage:65001 /optimize+ /target:exe "/out:$(Join-Path $stage 'Play.exe')" (Join-Path $PSScriptRoot 'PlaytestLauncher.cs')
    if ($LASTEXITCODE) { throw 'Launcher compilation failed.' }
    Copy-Item -LiteralPath 'docs/试玩说明.txt' -Destination $stage
    Copy-Item -LiteralPath 'docs/前四章伙伴名册.md' -Destination $stage
    Copy-Item -LiteralPath 'docs/0.9战役评审与优化方案.md' -Destination $stage
    Copy-Item -LiteralPath 'docs/0.10战术与养成更新.md','docs/0.10搭档支援.md','docs/0.10职业成长.md','docs/0.10敌方战术.md' -Destination $stage
    Copy-Item -LiteralPath 'docs/潮痕工坊_章节起点.json','docs/归航灯塔_章节起点.json' -Destination $stage
    Copy-Item -LiteralPath 'docs/0.11归航灯塔.md','docs/0.11支援后续.md','docs/0.11职业战技.md' -Destination $stage
    Copy-Item -LiteralPath 'docs/0.12远征新援.md','docs/0.12战役难度.md','docs/0.12精英机制.md','docs/0.12成长路线.md' -Destination $stage
    New-Item -ItemType Directory -Force -Path $output | Out-Null
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = Join-Path $output "WorldsOath-$version-Windows.zip"
    $pending = Join-Path $tempRoot ("oath-" + [Guid]::NewGuid().ToString('N') + '.zip')
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $pending)
    Move-Item -Force -LiteralPath $pending -Destination $zip
    Get-Item -LiteralPath $zip | Select-Object FullName,Length
} finally {
    Pop-Location
    $resolved = (Resolve-Path -LiteralPath $stage).Path
    if ([IO.Path]::GetDirectoryName($resolved).TrimEnd('\') -eq $tempRoot.TrimEnd('\') -and [IO.Path]::GetFileName($resolved) -match '^oath-package-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
