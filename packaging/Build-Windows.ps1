param(
    [string]$SignThumbprint = '',
    [string]$SignPfx = '',
    [string]$SignPassword = '',
    [string]$TimestampUrl = 'http://timestamp.digicert.com'
)

$ErrorActionPreference = 'Stop'

$projectDir = Split-Path -Parent $PSScriptRoot
$outputDir = Join-Path $projectDir 'dist'
$outputExe = Join-Path $outputDir '图片转点阵工具.exe'
$windowsDir = [Environment]::GetFolderPath([Environment+SpecialFolder]::Windows)
$compiler = Join-Path $windowsDir 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    $compiler = Join-Path $windowsDir 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw '找不到 Windows .NET Framework C# 编译器。'
}

$webViewFolder = Join-Path $PSScriptRoot 'webview2'
$coreAssembly = Join-Path $webViewFolder 'Microsoft.Web.WebView2.Core.dll'
$loaderAssembly = Join-Path $webViewFolder 'WebView2Loader.dll'
foreach ($component in @($coreAssembly, $loaderAssembly)) {
    if (-not (Test-Path -LiteralPath $component -PathType Leaf)) {
        throw "缺少 WebView2 运行时组件：$component"
    }
}

$encoding = [Text.UTF8Encoding]::new($false)
$page = [IO.File]::ReadAllText((Join-Path $projectDir 'index.html'))
$style = [IO.File]::ReadAllText((Join-Path $projectDir 'styles.css'))
$styleTag = '<link rel="stylesheet" href="styles.css">'
foreach ($tag in @($styleTag, '</body>')) {
    if (-not $page.Contains($tag)) { throw "网页入口缺少打包所需的标记：$tag" }
}
if ($style -match '</style') {
    throw '内联资源包含需要转义的结束标签。'
}
$scripts = foreach ($name in 'dot-matrix.js', 'shape-editor.js', 'app.js') {
    $tag = '<script src="' + $name + '" defer></script>'
    if (-not $page.Contains($tag)) { throw "网页入口缺少打包所需的标记：$tag" }
    $scriptSource = [IO.File]::ReadAllText((Join-Path $projectDir $name))
    if ($scriptSource -match '</script') { throw "内联脚本包含需要转义的结束标签：$name" }
    $page = $page.Replace($tag, '')
    "<script>`n$scriptSource`n</script>"
}

Add-Type -AssemblyName System.Drawing
$bitmap = [Drawing.Bitmap]::new(32, 32)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$dimDot = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#858585'))
$brightDot = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#FAF9F7'))
$accentDot = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#FF5B53'))
try {
    $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.Clear([Drawing.ColorTranslator]::FromHtml('#161616'))
    for ($row = 0; $row -lt 3; $row++) {
        for ($column = 0; $column -lt 3; $column++) {
            $position = $row * 3 + $column
            $brush = if ($position -eq 8) { $accentDot } elseif ($position -in 1, 3) { $dimDot } else { $brightDot }
            $graphics.FillEllipse($brush, (6 + 8 * $column), (6 + 8 * $row), 4, 4)
        }
    }
    $iconData = [IO.MemoryStream]::new()
    try {
        $bitmap.Save($iconData, [Drawing.Imaging.ImageFormat]::Png)
        $png = $iconData.ToArray()
    } finally { $iconData.Dispose() }
} finally {
    $accentDot.Dispose()
    $brightDot.Dispose()
    $dimDot.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}

$favicon = '<link rel="icon" href="data:image/png;base64,' + [Convert]::ToBase64String($png) + '">'
$page = $page.Replace($styleTag, "$favicon`n  <style>`n$style`n  </style>")
$page = $page.Replace('</body>', ($scripts -join "`n") + "`n</body>")

$buildDir = Join-Path ([IO.Path]::GetTempPath()) ('dot-matrix-build-' + [Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($buildDir) | Out-Null
$packedPage = Join-Path $buildDir 'index.html'
$packedIcon = Join-Path $buildDir 'app.ico'
$compiledExe = Join-Path $buildDir 'DotMatrixTool.exe'
try {
    [IO.File]::WriteAllText($packedPage, $page, $encoding)
    $iconFile = [IO.BinaryWriter]::new([IO.File]::Create($packedIcon))
    try {
        $iconFile.Write([uint16]0)
        $iconFile.Write([uint16]1)
        $iconFile.Write([uint16]1)
        $iconFile.Write([byte[]](32, 32, 0, 0))
        $iconFile.Write([uint16]1)
        $iconFile.Write([uint16]32)
        $iconFile.Write([uint32]$png.Length)
        $iconFile.Write([uint32]22)
        $iconFile.Write($png)
    } finally { $iconFile.Dispose() }

    $launcher = Join-Path $PSScriptRoot 'WindowsLauncher.cs'
    & $compiler /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 /reference:System.Windows.Forms.dll `
        /reference:System.Drawing.dll "/reference:$coreAssembly" `
        "/out:$compiledExe" "/resource:$packedPage,DotMatrix.Page.html" `
        "/resource:$coreAssembly,DotMatrix.WebView2.Core.dll" `
        "/resource:$loaderAssembly,DotMatrix.WebView2Loader.dll" `
        "/win32icon:$packedIcon" $launcher
    if ($LASTEXITCODE -ne 0) { throw 'Windows 工具编译失败。' }

    [IO.Directory]::CreateDirectory($outputDir) | Out-Null
    [IO.File]::Copy($compiledExe, $outputExe, $true)
} finally {
    foreach ($temporaryFile in @($packedPage, $packedIcon, $compiledExe)) {
        if (Test-Path -LiteralPath $temporaryFile -PathType Leaf) { Remove-Item -LiteralPath $temporaryFile }
    }
    Remove-Item -LiteralPath $buildDir
}

# ---- 产物校验 ----
$artifact = Get-Item -LiteralPath $outputExe
if ($artifact.Length -lt 600KB) { throw "产物体积异常：$($artifact.Length) 字节。" }
$artifactBytes = [IO.File]::ReadAllBytes($outputExe)
$artifactText = [Text.Encoding]::UTF8.GetString($artifactBytes)
foreach ($marker in 'DotMatrix.Page.html', 'DotMatrix.WebView2.Core.dll', 'DotMatrix.WebView2Loader.dll') {
    if (-not $artifactText.Contains($marker)) { throw "产物缺少内嵌资源：$marker" }
}
foreach ($marker in 'id="matrix-canvas"', 'function createShowcaseSource', 'restoreDefaultSettings', 'deleteSavedCard', 'customShapeFromGrid', 'id="pixel-canvas"') {
    if (-not $artifactText.Contains($marker)) { throw "产物缺少界面代码：$marker" }
}
foreach ($marker in '<script src=', 'rel="stylesheet" href="styles.css"') {
    if ($artifactText.Contains($marker)) { throw "产物仍含未内联的外部引用：$marker" }
}

# ---- 可选签名 ----
if ($SignThumbprint -or $SignPfx) {
    $signTool = $null
    $kitRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
    if (Test-Path -LiteralPath $kitRoot) {
        $signTool = Get-ChildItem -LiteralPath $kitRoot -Directory |
            Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName 'x64\signtool.exe' } |
            Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
            Select-Object -First 1
    }
    if (-not $signTool) {
        $command = Get-Command 'signtool.exe' -ErrorAction SilentlyContinue
        if ($command) { $signTool = $command.Source }
    }
    if (-not $signTool) { throw '找不到 signtool.exe（需要安装 Windows SDK），无法执行签名。' }

    $signArguments = @('sign', '/fd', 'sha256', '/tr', $TimestampUrl, '/td', 'sha256')
    if ($SignThumbprint) { $signArguments += @('/sha1', $SignThumbprint, '/sm') }
    if ($SignPfx) {
        $signArguments += @('/f', $SignPfx)
        if ($SignPassword) { $signArguments += @('/p', $SignPassword) }
    }
    $signArguments += $outputExe
    & $signTool @signArguments
    if ($LASTEXITCODE -ne 0) { throw '代码签名失败。' }

    & $signTool verify /pa /v $outputExe
    if ($LASTEXITCODE -ne 0) { throw '签名校验失败。' }
    Write-Host '已签名并通过校验。'
} else {
    Write-Host '未签名：未提供 -SignThumbprint 或 -SignPfx，已跳过签名。'
}

$hash = (Get-FileHash -LiteralPath $outputExe -Algorithm SHA256).Hash
Write-Host ''
Write-Host '打包完成'
Write-Host "  产物   $($artifact.FullName)"
Write-Host "  大小   $($artifact.Length) 字节"
Write-Host "  时间   $($artifact.LastWriteTime)"
Write-Host "  哈希   SHA-256 $hash"
