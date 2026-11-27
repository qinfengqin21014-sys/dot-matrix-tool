# 第三方组件声明

本项目自身代码以 GNU General Public License v3.0 发布（见 [LICENSE](LICENSE)）。
下列第三方组件不适用该许可证，各自遵循其原始许可条款。

## Microsoft Edge WebView2

| 文件 | 来源 | 版本 |
| --- | --- | --- |
| `packaging/webview2/Microsoft.Web.WebView2.Core.dll` | Microsoft WebView2 SDK（.NET 互操作封装） | 1.0.1938.49 |
| `packaging/webview2/WebView2Loader.dll` | Microsoft WebView2 SDK（原生加载器） | 1.0.1938.49 |

- 用途：在打包版中承载界面（WebView2 宿主启动器）。
- 许可：Microsoft 的 WebView2 SDK 许可条款允许随应用程序再分发上述组件；组件本身仍归 Microsoft 所有。
- 运行时：Microsoft Edge WebView2 Runtime 属于系统组件，本项目**不打包**该运行时，仅在缺失时提示用户前往微软官方页面安装。

## 构建期工具（不随产物分发）

- **Inno Setup**：生成安装包，遵循其自身许可。
- **Node.js**：仅用于运行 `tests/` 下的单元测试。
- **MinGit / .NET Framework csc**：本地构建与版本管理工具。

## 设计与素材

`design-directions/`、`docs/` 下的界面截图与设计稿均为本项目产物，随本项目一并按 GPL-3.0 发布。
