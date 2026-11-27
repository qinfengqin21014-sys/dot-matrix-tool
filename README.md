# 图片转点阵工具

![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)

把照片变成点阵、马赛克、条纹风格的离线小工具。纯前端实现（HTML + CSS + Canvas），
通过 WebView2 内嵌窗口打包成**单文件 Windows 程序**，双击即用，不需要打开浏览器，也不上传任何图片。

当前版本：**1.2.1** ・ [下载最新版](https://github.com/qinfengqin21014-sys/dot-matrix-tool/releases/latest) ・ [更新日志](CHANGELOG.md)

## 下载

从 [Releases](https://github.com/qinfengqin21014-sys/dot-matrix-tool/releases/latest) 下载：

| 文件 | 说明 |
| --- | --- |
| `DotMatrixTool-1.2.1-Setup.exe` | 安装版：开始菜单快捷方式 + 标准卸载项 |
| `DotMatrixTool-1.2.1-portable.exe` | 绿色版：单文件，免安装 |

## 功能

- **点阵生成**：轮廓 / 明暗 / 抖动 / 描边四种模式，网点、像素马赛克、扫描条纹三种图形
- **点形**：圆、方、十字、星、菱形等 6 种内置点形；「自定义图形」支持**像素网格**（8/16/24/32 逐格点亮）与**画笔**两种编辑方式，也可导入 SVG/图片
- **排版**：自由间距 / 固定网格，可调点大小、间距、行列数
- **配色**：单色、双色、保留原图颜色、渐变；渐变支持线性/径向/角度
- **背景**：纯色或图片背景
- **拖尾特效**：回声、光轨等参数化特效
- **预览**：效果图、原图对比、放大镜三种视图
- **预设**：6 个内置效果预设；「我的预设」可保存、重命名、删除当前效果，全部存在本机
- **恢复默认**：一键把「调参数」里的所有数值还原（不影响已载入的图片和自绘点形）
- **导出**：PNG、SVG、JPG，以及供屏幕/LED 使用的 CSV（开关、灰度、RGB 三种格式）

## 使用

### 安装包（推荐给普通用户）

运行安装包 `DotMatrixTool-1.2.1-Setup.exe`（可从 Releases 下载，本地构建产物在 `dist\installer\`），按向导安装即可：

- 安装到当前用户目录（`%LOCALAPPDATA%\Programs\图片转点阵工具`），不需要管理员权限；
- 自动创建开始菜单快捷方式，可选创建桌面快捷方式；
- 在「设置 → 应用」或控制面板中可正常卸载。

### 绿色版（免安装）

双击 `DotMatrixTool-1.2.1-portable.exe`（本地构建产物为 `dist\图片转点阵工具.exe`）。程序会自己开一个独立窗口，任务栏有独立图标；
重复双击只会激活已打开的窗口，不会开第二个。

### 源码模式（开发调试）

直接用浏览器打开 `index.html` 即可，无需任何构建步骤。

## 界面预览

效果视图（含「我的预设」与重命名/删除按钮）：

![效果视图](docs/preview-effects.png)

放大镜视图：

![放大镜视图](docs/preview-lens.png)

自定义点形编辑器（像素网格，可切换画笔）：

![自定义点形](docs/preview-shape-editor.png)

## 运行要求

| 项目 | 要求 |
| --- | --- |
| 系统 | Windows 10 / 11（64 位） |
| 运行时 | .NET Framework 4.x（系统自带） |
| 界面引擎 | Microsoft Edge WebView2 Runtime（Win10/11 基本随 Edge 自带；缺失时程序会提示并给出下载地址） |

## 数据与配置

首次启动会把界面资源、WebView2 组件和预设数据写到本机目录：

```
%LOCALAPPDATA%\DotMatrixTool\
├─ app\        解包出来的界面页面
├─ webview\    WebView2 接口组件（按版本存放）
├─ profile\    WebView2 配置与「我的预设」数据（IndexedDB）
└─ startup.log 启动日志（排查问题时有用）
```

如果标准位置不可写，会依次回退到 `%APPDATA%\DotMatrixTool`、exe 同级的 `DotMatrixTool-data`、
`%TEMP%\DotMatrixTool`。**已经存过预设的目录会被优先沿用**，避免同一台机器出现两套互不相见的数据。

需要固定数据位置时，设置环境变量 `DOTMATRIX_DATA_DIR` 指向目标目录即可（便携模式）。

> 注意：删除 `profile` 目录等于清空「我的预设」。

## 重新打包

```powershell
# 1. 生成绿色版单文件 exe（dist\图片转点阵工具.exe）
powershell -NoProfile -ExecutionPolicy Bypass -File packaging\Build-Windows.ps1

# 2. 生成安装包（dist\installer\图片转点阵工具-1.2.1-安装包.exe）
powershell -NoProfile -ExecutionPolicy Bypass -File packaging\Build-Installer.ps1
```

- 构建脚本会把 CSS、三个 JS、图标、WebView2 组件全部内联进 exe，并做资源完整性校验、打印 SHA-256；
- 安装包需要 [Inno Setup](https://jrsoftware.org/isinfo.php) 6 或 7（脚本自动查找 `ISCC.exe`）；
- 依赖 `packaging\webview2\` 下的两个组件（`Microsoft.Web.WebView2.Core.dll`、`WebView2Loader.dll`），请勿删除；
- 产物为单个绿色版 exe，或一个安装包，无需其他文件。

### 可选：代码签名

程序默认不签名（未购买证书）。构建脚本支持可选签名参数，签名失败会让构建报错：

```powershell
# 使用证书指纹（硬件令牌 / 云 HSM 中的证书）
powershell -File packaging\Build-Windows.ps1 -SignThumbprint <证书指纹>

# 使用 pfx 文件（仅适用于允许导出私钥的老式测试证书）
powershell -File packaging\Build-Windows.ps1 -SignPfx cert.pfx -SignPassword 密码
```

签名依赖 Windows SDK 的 `signtool.exe`；同时会带 RFC 3161 时间戳，证书过期后旧版本签名仍然有效。

## 目录结构

```
点阵工具\
├─ index.html            界面结构
├─ styles.css            样式
├─ app.js                交互、状态、预设、导出
├─ dot-matrix.js         核心渲染与导出（纯函数库，可单测）
├─ shape-editor.js       点形绘制器
├─ packaging\
│  ├─ Build-Windows.ps1   绿色版打包脚本
│  ├─ Build-Installer.ps1 安装包打包脚本
│  ├─ installer.iss       Inno Setup 安装脚本
│  ├─ WindowsLauncher.cs  WebView2 宿主启动器
│  ├─ app.ico             安装包图标
│  └─ webview2\           WebView2 SDK 组件（构建依赖）
├─ tests\                 Node 单元测试
├─ CHANGELOG.md           更新日志
├─ LICENSE                GPL-3.0 许可证
├─ THIRD-PARTY-NOTICES.md 第三方组件声明
└─ dist\                  打包产物（exe、安装包、预览图）
```

## 测试

```powershell
node tests\dot-matrix.test.js
```

覆盖 `dot-matrix.js` 的 `layoutFor`、`svg`、`csv` 等纯逻辑；界面交互曾用无头浏览器做过端到端验证。

## 已知限制

- 单实例运行；需要同时对比两份结果时请另存导出文件。
- 导出走系统「另存为」对话框，浏览器源码模式下则由浏览器接管下载。
- 「我的预设」保存在数据目录的 WebView2 profile 里，换机器或换数据目录不会自动同步。
- 未做代码签名，从网络下载后首次运行可能遇到 SmartScreen 提示（「更多信息」→「仍要运行」）。

## 许可证

本项目采用 **GNU General Public License v3.0**（[LICENSE](LICENSE)）。

- 你可以自由使用、修改、分发本项目，包括商业用途；
- 但分发本项目或其衍生作品（含二进制）时，必须以同一许可证公开对应源码，并保留版权与许可声明；
- 本软件按「现状」提供，不附带任何明示或暗示的担保。

第三方组件（WebView2 等）不适用本许可证，详见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

Copyright (C) 2026 qinfengqin21014-sys
