using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

[assembly: AssemblyTitle("图片转点阵工具")]
[assembly: AssemblyProduct("图片转点阵工具")]
[assembly: AssemblyDescription("离线图片点阵、马赛克和条纹编辑工具")]
[assembly: AssemblyVersion("1.1.0.0")]
[assembly: AssemblyFileVersion("1.1.0.0")]

internal static class App
{
    internal const string Title = "图片转点阵工具";
    internal const string HostName = "dotmatrix.local";
    internal const string CoreVersion = "1.0.1938.49";
    internal const string RuntimeDownloadPage = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";
    internal const string DataFolderVariable = "DOTMATRIX_DATA_DIR";

    private const string PageResource = "DotMatrix.Page.html";
    private const string CoreResource = "DotMatrix.WebView2.Core.dll";
    private const string LoaderResource = "DotMatrix.WebView2Loader.dll";
    private const string InstanceMutexName = @"Local\DotMatrixToolApp";
    private const string InstallMutexName = @"Local\DotMatrixToolInstall";
    private const string CoreAssemblyName = "Microsoft.Web.WebView2.Core";

    internal static string DataRoot;
    internal static string DataRootReason;
    internal static string AppFolder;
    internal static string PageUrl;
    internal static string ProfileFolder;

    private static Mutex instanceMutex;
    private static string coreAssemblyPath;
    private static Assembly coreAssembly;

    [STAThread]
    private static int Main()
    {
        bool createdNew;
        instanceMutex = new Mutex(true, InstanceMutexName, out createdNew);
        if (!createdNew)
        {
            NativeMethods.ActivateWindow(Title);
            return 0;
        }

        try
        {
            DataRoot = ResolveDataRoot();
            WriteLog("启动。程序=" + Application.ExecutablePath + "，数据目录=" + DataRoot + "（" + DataRootReason + "）");
            WriteLog("内嵌资源=" + String.Join(" | ", Assembly.GetExecutingAssembly().GetManifestResourceNames()));

            string binFolder = Path.Combine(Path.Combine(DataRoot, "webview"), CoreVersion);
            coreAssemblyPath = Path.Combine(binFolder, CoreAssemblyName + ".dll");
            string loaderPath = Path.Combine(binFolder, "WebView2Loader.dll");
            ExtractResource(CoreResource, coreAssemblyPath);
            ExtractResource(LoaderResource, loaderPath);
            NativeMethods.PrepareNativeFolder(binFolder);
            NativeMethods.LoadLibrary(loaderPath);
            AppDomain.CurrentDomain.AssemblyResolve += OnResolveAssembly;
            Assembly coreAssembly = LoadCoreAssembly();
            WriteLog("运行时组件已就绪：" + binFolder + "，接口程序集：" + coreAssembly.FullName);

            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += OnThreadException;

            NativeMethods.EnableDpiAwareness();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string pageHash;
            string page = InstallPage(Path.Combine(DataRoot, "app"), out pageHash);
            AppFolder = Path.GetDirectoryName(page);
            PageUrl = "https://" + HostName + "/index.html?v=" + pageHash;
            ProfileFolder = Path.Combine(DataRoot, "profile");
            Directory.CreateDirectory(ProfileFolder);
            WriteLog("页面=" + page + "，预设数据目录=" + ProfileFolder);

            Application.Run(new AppWindow());
            return 0;
        }
        catch (Exception error)
        {
            WriteLog("启动失败：" + error);
            MessageBox.Show("启动失败。\r\n" + error.Message + "\r\n\r\n详细信息已写入日志：" + DescribeLogPath(),
                Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
        finally
        {
            if (instanceMutex != null) instanceMutex.Dispose();
        }
    }

    private static string ResolveDataRoot()
    {
        string localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string roaming = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        string exeFolder = null;
        try { exeFolder = Path.GetDirectoryName(Application.ExecutablePath); }
        catch (Exception) { }

        var candidates = new System.Collections.Generic.List<string>();
        string overridePath = Environment.GetEnvironmentVariable(DataFolderVariable);
        if (!String.IsNullOrEmpty(overridePath)) candidates.Add(overridePath);
        if (!String.IsNullOrEmpty(localData)) candidates.Add(Path.Combine(localData, "DotMatrixTool"));
        if (!String.IsNullOrEmpty(roaming)) candidates.Add(Path.Combine(roaming, "DotMatrixTool"));
        if (!String.IsNullOrEmpty(exeFolder)) candidates.Add(Path.Combine(exeFolder, "DotMatrixTool-data"));
        candidates.Add(Path.Combine(Path.GetTempPath(), "DotMatrixTool"));

        // 已经存过预设的目录优先沿用，避免同一台机器上出现两套互不相见的数据。
        foreach (string candidate in candidates)
        {
            if (!HasStoredProfile(candidate)) continue;
            if (TryPrepareFolder(candidate))
            {
                DataRootReason = "沿用已有预设目录";
                WriteLog("沿用已有数据目录：" + candidate);
                return candidate;
            }
            WriteLog("已有数据目录不可写：" + candidate);
        }

        foreach (string candidate in candidates)
        {
            if (TryPrepareFolder(candidate))
            {
                DataRootReason = "新建数据目录";
                WriteLog("新建数据目录：" + candidate);
                return candidate;
            }
            WriteLog("数据目录不可写，尝试下一个：" + candidate);
        }
        throw new IOException("无法创建数据目录，请检查磁盘剩余空间，或把程序放到有写入权限的文件夹后重试。");
    }

    private static bool HasStoredProfile(string folder)
    {
        try { return Directory.Exists(Path.Combine(Path.Combine(folder, "profile"), "EBWebView")); }
        catch (Exception) { return false; }
    }

    private static bool TryPrepareFolder(string folder)
    {
        try
        {
            Directory.CreateDirectory(folder);
            string probe = Path.Combine(folder, ".write-probe");
            File.WriteAllText(probe, "ok");
            File.Delete(probe);
            return true;
        }
        catch (Exception)
        {
            return false;
        }
    }

    internal static string DescribeLogPath()
    {
        try
        {
            string folder = String.IsNullOrEmpty(DataRoot)
                ? Path.Combine(Path.GetTempPath(), "DotMatrixTool")
                : DataRoot;
            return Path.Combine(folder, "startup.log");
        }
        catch (Exception)
        {
            return "(临时目录)";
        }
    }

    internal static void WriteLog(string text)
    {
        string[] candidates =
        {
            String.IsNullOrEmpty(DataRoot) ? null : Path.Combine(DataRoot, "startup.log"),
            Path.Combine(Path.GetTempPath(), "DotMatrixTool", "startup.log"),
        };
        foreach (string candidate in candidates)
        {
            if (String.IsNullOrEmpty(candidate)) continue;
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(candidate));
                File.AppendAllText(candidate, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + text + Environment.NewLine);
                return;
            }
            catch (Exception) { }
        }
    }

    private static Assembly OnResolveAssembly(object sender, ResolveEventArgs args)
    {
        var name = new AssemblyName(args.Name);
        if (!String.Equals(name.Name, CoreAssemblyName, StringComparison.OrdinalIgnoreCase)) return null;
        try { return LoadCoreAssembly(); }
        catch (Exception error)
        {
            WriteLog("加载接口程序集失败：" + error);
            return null;
        }
    }

    private static Assembly LoadCoreAssembly()
    {
        if (coreAssembly != null) return coreAssembly;
        if (String.IsNullOrEmpty(coreAssemblyPath)) throw new InvalidOperationException("接口程序集路径为空。");
        try
        {
            coreAssembly = Assembly.LoadFrom(coreAssemblyPath);
        }
        catch (Exception error)
        {
            WriteLog("按路径加载失败（" + error.GetType().Name + "），改从内存加载：" + error.Message);
            coreAssembly = Assembly.Load(File.ReadAllBytes(coreAssemblyPath));
        }
        return coreAssembly;
    }

    private static void OnThreadException(object sender, ThreadExceptionEventArgs e)
    {
        WriteLog("界面线程异常：" + e.Exception);
        MessageBox.Show("界面出现异常。\r\n" + e.Exception.Message + "\r\n\r\n详细信息已写入日志：" + DescribeLogPath(),
            Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    private static void ExtractResource(string resourceName, string targetPath)
    {
        byte[] content = ReadResource(resourceName);
        using (var mutex = new Mutex(false, InstallMutexName))
        {
            bool acquired;
            try { acquired = mutex.WaitOne(TimeSpan.FromSeconds(15)); }
            catch (AbandonedMutexException) { acquired = true; }
            if (!acquired) throw new IOException("工具正在启动，请稍后重试。");

            try
            {
                string folder = Path.GetDirectoryName(targetPath);
                if (!String.IsNullOrEmpty(folder)) Directory.CreateDirectory(folder);
                if (File.Exists(targetPath) && new FileInfo(targetPath).Length == content.Length) return;

                string temporary = targetPath + "." + Guid.NewGuid().ToString("N") + ".tmp";
                try
                {
                    File.WriteAllBytes(temporary, content);
                    if (File.Exists(targetPath)) File.Delete(targetPath);
                    File.Move(temporary, targetPath);
                }
                finally
                {
                    if (File.Exists(temporary)) File.Delete(temporary);
                }
            }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static string InstallPage(string directory, out string pageHash)
    {
        byte[] content = ReadResource(PageResource);
        pageHash = ContentHash(content);

        string page = Path.Combine(directory, "index.html");
        using (var mutex = new Mutex(false, InstallMutexName))
        {
            bool acquired;
            try { acquired = mutex.WaitOne(TimeSpan.FromSeconds(15)); }
            catch (AbandonedMutexException) { acquired = true; }
            if (!acquired) throw new IOException("工具正在启动，请稍后重试。");

            try
            {
                Directory.CreateDirectory(directory);
                if (File.Exists(page) && File.ReadAllBytes(page).SequenceEqual(content)) return page;

                string temporaryPage = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".html");
                try
                {
                    File.WriteAllBytes(temporaryPage, content);
                    if (File.Exists(page)) File.Replace(temporaryPage, page, null);
                    else File.Move(temporaryPage, page);
                }
                finally
                {
                    if (File.Exists(temporaryPage)) File.Delete(temporaryPage);
                }
                return page;
            }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static byte[] ReadResource(string resourceName)
    {
        using (Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
        using (var buffer = new MemoryStream())
        {
            if (resource == null) throw new InvalidDataException("程序内缺少资源：" + resourceName);
            resource.CopyTo(buffer);
            return buffer.ToArray();
        }
    }

    private static string ContentHash(byte[] content)
    {
        using (var sha = SHA256.Create())
        {
            byte[] digest = sha.ComputeHash(content);
            var builder = new StringBuilder(16);
            for (int index = 0; index < 8; index++) builder.Append(digest[index].ToString("x2"));
            return builder.ToString();
        }
    }
}

internal static class NativeMethods
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    internal static extern IntPtr LoadLibrary(string fileName);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool SetDllDirectory(string pathName);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string className, string windowName);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    internal static void PrepareNativeFolder(string folder)
    {
        try { SetDllDirectory(folder); }
        catch (EntryPointNotFoundException) { }
        catch (DllNotFoundException) { }
    }

    internal static void EnableDpiAwareness()
    {
        try
        {
            if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
        }
        catch (EntryPointNotFoundException) { }
        catch (DllNotFoundException) { }
        try { SetProcessDPIAware(); }
        catch (EntryPointNotFoundException) { }
        catch (DllNotFoundException) { }
    }

    internal static void ActivateWindow(string title)
    {
        IntPtr window = FindWindow(null, title);
        if (window == IntPtr.Zero) return;
        ShowWindow(window, 9);
        SetForegroundWindow(window);
    }
}

internal sealed class AppWindow : Form
{
    private CoreWebView2Environment environment;
    private CoreWebView2Controller controller;
    private bool starting;

    public AppWindow()
    {
        Text = App.Title;
        BackColor = Color.FromArgb(0x16, 0x16, 0x16);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(1000, 640);
        AutoScaleMode = AutoScaleMode.None;
        Rectangle workingArea = Screen.PrimaryScreen.WorkingArea;
        ClientSize = new Size(
            Math.Max(1000, Math.Min(1440, workingArea.Width - 80)),
            Math.Max(640, Math.Min(900, workingArea.Height - 80)));
        try { Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
        catch (Exception) { }
        Shown += OnShown;
        Resize += OnResize;
        FormClosed += OnClosed;
    }

    private async void OnShown(object sender, EventArgs e)
    {
        if (starting) return;
        starting = true;
        try
        {
            WriteLogSafe("WebView2 运行时版本：" + DescribeRuntimeVersion());
            environment = await CoreWebView2Environment.CreateAsync(null, App.ProfileFolder, null);
            WriteLogSafe("WebView2 环境已创建，浏览器版本：" + environment.BrowserVersionString);
            controller = await environment.CreateCoreWebView2ControllerAsync(Handle);
            WriteLogSafe("WebView2 控制器已创建");

            CoreWebView2 webView = controller.CoreWebView2;
            CoreWebView2Settings settings = webView.Settings;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDevToolsEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsZoomControlEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = false;

            webView.SetVirtualHostNameToFolderMapping(App.HostName, App.AppFolder, CoreWebView2HostResourceAccessKind.DenyCors);
            webView.DownloadStarting += OnDownloadStarting;
            webView.NewWindowRequested += OnNewWindowRequested;
            webView.ProcessFailed += OnProcessFailed;
            webView.NavigationCompleted += OnNavigationCompleted;

            controller.Bounds = new Rectangle(0, 0, ClientSize.Width, ClientSize.Height);
            controller.IsVisible = true;
            webView.Navigate(App.PageUrl);
            WriteLogSafe("开始加载页面：" + App.PageUrl);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            WriteLogSafe("未找到 WebView2 运行时。");
            DialogResult answer = MessageBox.Show(
                "需要 Microsoft Edge WebView2 运行时才能显示这个工具的界面。\r\n\r\n"
                    + "Windows 10 / 11 通常已自带；若缺失，安装后重新打开即可。\r\n\r\n是否打开官方下载页面？",
                App.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information);
            if (answer == DialogResult.Yes) OpenRuntimeDownloadPage();
            Close();
        }
        catch (Exception error)
        {
            WriteLogSafe("界面初始化失败：" + error);
            MessageBox.Show("界面初始化失败。\r\n" + error.Message + "\r\n\r\n详细信息已写入日志：" + App.DescribeLogPath(),
                App.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private static string DescribeRuntimeVersion()
    {
        try { return CoreWebView2Environment.GetAvailableBrowserVersionString(); }
        catch (Exception error) { return "不可用（" + error.Message + "）"; }
    }

    private static void WriteLogSafe(string text)
    {
        App.WriteLog(text);
    }

    private static void OpenRuntimeDownloadPage()
    {
        try
        {
            var start = new System.Diagnostics.ProcessStartInfo(App.RuntimeDownloadPage);
            start.UseShellExecute = true;
            System.Diagnostics.Process.Start(start);
        }
        catch (Exception error)
        {
            MessageBox.Show("无法打开下载页面，请手动访问：\r\n" + App.RuntimeDownloadPage + "\r\n\r\n" + error.Message,
                App.Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        WriteLogSafe(e.IsSuccess
            ? "页面加载完成。"
            : "页面加载失败：" + e.WebErrorStatus);
    }

    private void OnResize(object sender, EventArgs e)
    {
        if (controller == null) return;
        controller.Bounds = new Rectangle(0, 0, ClientSize.Width, ClientSize.Height);
    }

    private void OnDownloadStarting(object sender, CoreWebView2DownloadStartingEventArgs e)
    {
        string suggested = Path.GetFileName(e.ResultFilePath);
        if (String.IsNullOrEmpty(suggested)) suggested = "点阵导出.png";
        using (var dialog = new SaveFileDialog())
        {
            dialog.Title = "导出文件";
            dialog.FileName = suggested;
            string extension = Path.GetExtension(suggested);
            if (String.IsNullOrEmpty(extension))
            {
                dialog.Filter = "所有文件|*.*";
            }
            else
            {
                string label = extension.TrimStart('.').ToUpperInvariant();
                dialog.Filter = label + " 文件|*" + extension + "|所有文件|*.*";
                dialog.DefaultExt = extension.TrimStart('.');
                dialog.AddExtension = true;
            }
            dialog.RestoreDirectory = true;
            if (dialog.ShowDialog(this) != DialogResult.OK)
            {
                e.Cancel = true;
                e.Handled = true;
                return;
            }
            e.ResultFilePath = dialog.FileName;
            e.Handled = true;
        }
    }

    private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (controller != null) controller.CoreWebView2.Navigate(e.Uri);
    }

    private void OnProcessFailed(object sender, CoreWebView2ProcessFailedEventArgs e)
    {
        WriteLogSafe("WebView2 进程异常：" + e.ProcessFailedKind);
        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
        {
            MessageBox.Show("界面进程意外退出，请重新打开工具。\r\n\r\n详细信息已写入日志：" + App.DescribeLogPath(),
                App.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private void OnClosed(object sender, FormClosedEventArgs e)
    {
        WriteLogSafe("窗口已关闭。");
        if (controller != null)
        {
            CoreWebView2Controller closing = controller;
            controller = null;
            try { closing.Close(); }
            catch (Exception) { }
        }
        environment = null;
    }
}
