param(
    [string]$Owner = '',
    [string]$Repo = 'dot-matrix-tool',
    [string]$Version = '1.1.0',
    [string]$Branch = 'main',
    [string]$Token = '',
    [string]$NotesPath = ''
)

$ErrorActionPreference = 'Stop'

$projectDir = Split-Path -Parent $PSScriptRoot
$git = 'C:\Users\Administrator\Tools\MinGit\cmd\git.exe'
if (-not (Test-Path -LiteralPath $git -PathType Leaf)) {
    $command = Get-Command 'git.exe' -ErrorAction SilentlyContinue
    if ($command) { $git = $command.Source } else { throw '找不到 git.exe。' }
}

if (-not $Token) { $Token = $env:GITHUB_TOKEN }
if (-not $Token) { throw '缺少 GitHub token：请设置环境变量 GITHUB_TOKEN，或通过 -Token 传入。' }

if (-not $NotesPath) { $NotesPath = Join-Path $PSScriptRoot "release-notes-v$Version.md" }
if (-not (Test-Path -LiteralPath $NotesPath -PathType Leaf)) { throw "找不到发布说明：$NotesPath" }

$assets = @(
    (Join-Path $projectDir 'dist\installer\图片转点阵工具-1.1.0-安装包.exe'),
    (Join-Path $projectDir 'dist\图片转点阵工具.exe')
)
foreach ($asset in $assets) {
    if (-not (Test-Path -LiteralPath $asset -PathType Leaf)) { throw "缺少发布产物：$asset" }
}

$headers = @{
    Authorization          = "Bearer $Token"
    'User-Agent'           = 'dot-matrix-tool-release'
    'X-GitHub-Api-Version' = '2022-11-28'
}

$user = Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers $headers -TimeoutSec 60
if (-not $Owner) { $Owner = $user.login }
Write-Host "发布账号：$($user.login)，目标仓库：$Owner/$Repo"

$repoInfo = $null
try {
    $repoInfo = Invoke-RestMethod -Uri "https://api.github.com/repos/$Owner/$Repo" -Headers $headers -TimeoutSec 60
} catch {
    throw "无法访问仓库 $Owner/$Repo（请先在 GitHub 上创建空仓库，并确认 token 有 Contents 读写权限）。"
}
Write-Host "仓库已存在：$($repoInfo.full_name)（$($repoInfo.visibility)）"

# 分支统一为 main 并推送
& $git -C $projectDir branch -M $Branch
$existing = & $git -C $projectDir remote 2>$null
if ($existing -contains 'origin') { & $git -C $projectDir remote remove origin }
& $git -C $projectDir remote add origin "https://github.com/$Owner/$Repo.git"

$basic = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("x-access-token:$Token"))
& $git -C $projectDir -c "http.https://github.com/.extraheader=AUTHORIZATION: Basic $basic" push -u origin $Branch
if ($LASTEXITCODE -ne 0) { throw '推送代码失败。' }

# 仓库描述与主页（失败不阻断发布）
try {
    $patch = @{
        description = '离线图片转点阵 / 马赛克 / 条纹工具，WebView2 内嵌窗口，单文件运行'
        homepage    = ''
        topics      = @('dot-matrix', 'halftone', 'image-processing', 'webview2', 'windows', 'offline')
    } | ConvertTo-Json
    Invoke-RestMethod -Method Patch -Uri "https://api.github.com/repos/$Owner/$Repo" -Headers $headers `
        -Body ([Text.Encoding]::UTF8.GetBytes($patch)) -ContentType 'application/json; charset=utf-8' | Out-Null
} catch {
    Write-Host "仓库信息更新失败（忽略）：$($_.Exception.Message)"
}

# 创建 Release
$notes = [IO.File]::ReadAllText($NotesPath)
$payload = @{
    tag_name   = "v$Version"
    name       = "图片转点阵工具 $Version"
    body       = $notes
    draft      = $false
    prerelease = $false
} | ConvertTo-Json
$release = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$Owner/$Repo/releases" -Headers $headers `
    -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType 'application/json; charset=utf-8'
Write-Host "Release 已创建：$($release.html_url)"

# 上传安装包与绿色版
foreach ($asset in $assets) {
    $name = Split-Path $asset -Leaf
    $bytes = [IO.File]::ReadAllBytes($asset)
    $encoded = [Uri]::EscapeDataString($name)
    $uri = "https://uploads.github.com/repos/$Owner/$Repo/releases/$($release.id)/assets?name=$encoded"
    $uploaded = Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -Body $bytes `
        -ContentType 'application/octet-stream' -TimeoutSec 600
    Write-Host ("  已上传 {0}（{1:N0} 字节）" -f $name, $uploaded.size)
}

Write-Host ''
Write-Host '发布完成'
Write-Host "  仓库     https://github.com/$Owner/$Repo"
Write-Host "  Release  $($release.html_url)"
