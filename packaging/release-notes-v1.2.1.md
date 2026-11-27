# 图片转点阵工具 1.2.1

小版本修复：把「像素网格」的形状真正带进预设里——保存后再载入，重新打开编辑器是**逐格还原**，不再重新采样。

## 下载

| 文件 | 说明 |
| --- | --- |
| `DotMatrixTool-1.2.1-Setup.exe` | 安装版：开始菜单快捷方式 + 标准卸载项，安装到当前用户目录，无需管理员权限 |
| `DotMatrixTool-1.2.1-portable.exe` | 绿色版：单文件，免安装 |

安装包内含 `LICENSE` 与 `README.md`；本项目以 GPL-3.0 发布。

校验值（SHA-256）：

```
DotMatrixTool-1.2.1-Setup.exe    0C0C7DF102CD320F567380DDF99AB852B4627EB3A51E9DA0AA6E9C7C9EA0D684
DotMatrixTool-1.2.1-portable.exe 2FADAF5D6A5A773BC78AB34662B00E2B1CA9FBF1E0D75E57CE598676E3DA8AED
```

## 本版更新

- **预设记住原始网格**：像素图形现在会把网格尺寸（8/16/24/32）和每一格的内容一起存进「我的预设」；恢复预设后打开编辑器，格子与保存时完全一致，不会因为重新采样而丢掉小细节。
- `customShapeFromGrid` 的返回值新增 `grid` 字段，供持久化与恢复使用；导入 SVG/图片与手绘图形不受影响（它们没有网格，仍按形状自动采样）。
- 单元测试增至 23 项。

## 系统要求

- Windows 10 / 11（64 位）
- .NET Framework 4.x（系统自带）
- Microsoft Edge WebView2 运行时（Win10/11 一般随 Edge 自带；缺失时程序会提示并给出下载地址）

## 使用提示

- 首次运行如果出现 SmartScreen「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」即可（本版仍未做代码签名）。
- 预设与配置保存在 `%LOCALAPPDATA%\DotMatrixTool\`，卸载程序不会删除该目录。
- 遇到启动问题可查看同目录下的 `startup.log`。

## 从源码构建

```powershell
powershell -File packaging\Build-Windows.ps1     # 绿色版 exe
powershell -File packaging\Build-Installer.ps1   # 安装包（需要 Inno Setup 6/7）
node tests\dot-matrix.test.js                    # 单元测试（23 项）
```

完整变更见仓库内 [CHANGELOG.md](https://github.com/qinfengqin21014-sys/dot-matrix-tool/blob/main/CHANGELOG.md)。

## 许可证

本项目以 **GPL-3.0** 发布：https://github.com/qinfengqin21014-sys/dot-matrix-tool （tag `v1.2.1`）。
你可以自由使用、修改、分发（含商用），但分发本项目或其衍生作品时必须同样以 GPL-3.0 公开对应源码并保留版权声明。
第三方组件（Microsoft WebView2）不适用该许可证，详见仓库内 [THIRD-PARTY-NOTICES.md](https://github.com/qinfengqin21014-sys/dot-matrix-tool/blob/main/THIRD-PARTY-NOTICES.md)。

## 已知问题

- 未签名，SmartScreen 会提示未知发布者。
- 单实例运行，重复打开会激活已有窗口。
- 导出调用系统「另存为」对话框，不支持批量导出。
