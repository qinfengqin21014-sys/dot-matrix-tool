# 图片转点阵工具 1.2.0

自定义点形从「只能手绘」升级为「像素网格 + 画笔」双模式：像像素画一样逐格点亮方块，做出来的点形边缘规整、可复现，不再受手抖和笔宽影响。

## 下载

| 文件 | 说明 |
| --- | --- |
| `DotMatrixTool-1.2.0-Setup.exe` | 安装版：开始菜单快捷方式 + 标准卸载项，安装到当前用户目录，无需管理员权限 |
| `DotMatrixTool-1.2.0-portable.exe` | 绿色版：单文件，免安装 |

安装包内含 `LICENSE` 与 `README.md`；本项目以 GPL-3.0 发布。

校验值（SHA-256）：

```
DotMatrixTool-1.2.0-Setup.exe    39BD88B39EF1B833636FDE055E8B56BFA7C722A02A1D98A9BB8EB4910B08066C
DotMatrixTool-1.2.0-portable.exe B512C66095F488649B39CB7F347BEB277BB8C6329B9D990F9909B4F92D355EA0
```

## 本版更新

- **像素网格编辑器**：8 / 16 / 24 / 32 四档网格，点击点亮、再次点击熄灭，拖动可连续绘制；方向键移动、空格切换，Esc/取消不改动原图形。
- **双模式切换**：编辑器顶部可在「像素网格」和「画笔」之间切换，内容自动同步——像素转画笔、画笔转像素，不用二选一。
- **网格尺寸自适应**：切换格子数时按就近采样缩放图案，不丢大体形状；重新打开编辑器会记住上次的网格。
- **归一化**：像素图形按自身包围盒撑满一个点，画在角落的小图案不会变成角落里的一个小点。
- **显示更清楚**：点亮的方块带深色描边、空白格显示浅色网格线；切到画笔时不会把网格线带进手绘内容。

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
node tests\dot-matrix.test.js                    # 单元测试（22 项）
```

完整变更见仓库内 [CHANGELOG.md](https://github.com/qinfengqin21014-sys/dot-matrix-tool/blob/main/CHANGELOG.md)。

## 许可证

本项目以 **GPL-3.0** 发布：https://github.com/qinfengqin21014-sys/dot-matrix-tool （tag `v1.2.0`）。
你可以自由使用、修改、分发（含商用），但分发本项目或其衍生作品时必须同样以 GPL-3.0 公开对应源码并保留版权声明。
第三方组件（Microsoft WebView2）不适用该许可证，详见仓库内 [THIRD-PARTY-NOTICES.md](https://github.com/qinfengqin21014-sys/dot-matrix-tool/blob/main/THIRD-PARTY-NOTICES.md)。

## 已知问题

- 未签名，SmartScreen 会提示未知发布者。
- 单实例运行，重复打开会激活已有窗口。
- 导出调用系统「另存为」对话框，不支持批量导出。
