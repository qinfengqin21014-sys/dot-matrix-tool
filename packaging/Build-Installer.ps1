param(
    [string]$Version = '1.2.0'
)

$ErrorActionPreference = 'Stop'

$projectDir = Split-Path -Parent $PSScriptRoot
$script = Join-Path $PSScriptRoot 'installer.iss'

$isccCandidates = @(
    (Join-Path ${env:ProgramFiles} 'Inno Setup 7\ISCC.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 7\ISCC.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
    (Join-Path ${env:ProgramFiles} 'Inno Setup 6\ISCC.exe')
)
$iscc = $isccCandidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
if (-not $iscc) {
    throw '找不到 Inno Setup 编译器 ISCC.exe，请先安装 Inno Setup 6 或 7。'
}

$exe = Join-Path $projectDir 'dist\图片转点阵工具.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {
    throw '缺少 dist\图片转点阵工具.exe，请先运行 packaging\Build-Windows.ps1。'
}

& $iscc "/DAppVersion=$Version" $script
if ($LASTEXITCODE -ne 0) { throw '安装包编译失败。' }

$installer = Join-Path $projectDir "dist\installer\图片转点阵工具-$Version-安装包.exe"
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
    throw "安装包未生成：$installer"
}

$item = Get-Item -LiteralPath $installer
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
Write-Host ''
Write-Host '安装包完成'
Write-Host "  产物   $($item.FullName)"
Write-Host "  大小   $($item.Length) 字节"
Write-Host "  哈希   SHA-256 $hash"
