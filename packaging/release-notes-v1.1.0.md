# 图片转点阵工具 1.1.0

首个公开发布版本。把照片变成点阵、马赛克、条纹风格的**离线桌面小工具**：自带 WebView2 内嵌窗口，双击即用，不需要打开浏览器，图片全程本机处理。

## 下载

| 文件 | 说明 |
| --- | --- |
| `DotMatrixTool-1.1.0-Setup.exe` | 安装版：开始菜单快捷方式 + 标准卸载项，安装到当前用户目录，无需管理员权限 |
| `DotMatrixTool-1.1.0-portable.exe` | 绿色版：单文件，免安装 |

安装包内含 `LICENSE` 与 `README.md`；本项目以 GPL-3.0 发布。

校验值（SHA-256）：

```
DotMatrixTool-1.1.0-Setup.exe  8120F111025BF84E1009BAF23B0289FFE6AB694AA0B22A17BE987128914D0059
DotMatrixTool-1.1.0-portable.exe                A6774D5CCFF723322291652B9DA8C1E34F42464B431B44AA7F3586D26C173AF7
```

## 系统要求

- Windows 10 / 11（64 位）
- .NET Framework 4.x（系统自带）
- Microsoft Edge WebView2 运行时（Win10/11 一般随 Edge 自带；缺失时程序会提示并给出下载地址）

## 本版亮点

- **预设管理齐全**：内置 6 个效果预设；「我的预设」支持保存、重命名、删除（带二次确认），另有「恢复默认」一键还原调参数。
- **独立窗口**：界面渲染在程序自己的窗口里，任务栏独立图标，不再调用系统浏览器；右键菜单、开发者工具、误触刷新均已关闭。
- **预设真正落地**：改用 `https://dotmatrix.local` 虚拟域名承载页面，修复旧打包方式下 IndexedDB 不可用、预设存不进去的问题。
- **数据目录稳定**：优先沿用已有预设的目录，支持 `DOTMATRIX_DATA_DIR` 指定位置，避免预设「看起来丢失」。
- **安装包**：新增 Inno Setup 安装程序，支持开始菜单快捷方式与标准卸载。
- **工程质量**：打包产物资源校验 + SHA-256、`dot-matrix.js` 单元测试（16 项）、启动日志、可选的代码签名参数。

## 使用提示

- 首次运行如果出现 SmartScreen「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」即可（本版未做代码签名）。
- 预设与配置保存在 `%LOCALAPPDATA%\DotMatrixTool\`，卸载程序不会删除该目录。
- 遇到启动问题可查看同目录下的 `startup.log`。

## 从源码构建

```powershell
powershell -File packaging\Build-Windows.ps1     # 绿色版 exe
powershell -File packaging\Build-Installer.ps1   # 安装包（需要 Inno Setup 6/7）
node tests\dot-matrix.test.js                    # 单元测试
```

完整变更见仓库内 [CHANGELOG.md](../CHANGELOG.md)。

## 许可证

本项目以 **GPL-3.0** 发布：https://github.com/qinfengqin21014-sys/dot-matrix-tool （tag `v1.1.0`）。
你可以自由使用、修改、分发（含商用），但分发本项目或其衍生作品时必须同样以 GPL-3.0 公开对应源码并保留版权声明。
第三方组件（Microsoft WebView2）不适用该许可证，详见仓库内 [THIRD-PARTY-NOTICES.md](https://github.com/qinfengqin21014-sys/dot-matrix-tool/blob/main/THIRD-PARTY-NOTICES.md)。
## 已知问题

- 未签名，SmartScreen 会提示未知发布者。
- 单实例运行，重复打开会激活已有窗口。
- 导出调用系统「另存为」对话框，不支持批量导出。
