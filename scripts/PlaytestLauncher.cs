using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;

internal static class PlaytestLauncher {
    static readonly string Root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "www");
    static readonly Dictionary<string, string> Types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" }, { ".js", "application/javascript" }, { ".css", "text/css" },
        { ".woff2", "font/woff2" }, { ".svg", "image/svg+xml" }, { ".webp", "image/webp" },
        { ".json", "application/json" }, { ".glb", "model/gltf-binary" }, { ".txt", "text/plain; charset=utf-8" }
    };

    static void Serve(HttpListenerContext context) {
        var response = context.Response;
        try {
            string method = context.Request.HttpMethod;
            if (method != "GET" && method != "HEAD") { response.StatusCode = 405; return; }
            string name = Uri.UnescapeDataString(context.Request.Url.AbsolutePath).TrimStart('/');
            if (name == "") name = "index.html";
            string path = Path.GetFullPath(Path.Combine(Root, name));
            string mime;
            if (!path.StartsWith(Root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
                || name.Contains(":") || !Types.TryGetValue(Path.GetExtension(path), out mime) || !File.Exists(path)) {
                response.StatusCode = 404; return;
            }
            using (var stream = File.OpenRead(path)) {
                response.ContentType = mime;
                response.ContentLength64 = stream.Length;
                response.Headers["Cache-Control"] = "no-cache";
                response.Headers["X-Content-Type-Options"] = "nosniff";
                if (method == "GET") stream.CopyTo(response.OutputStream);
            }
        } catch (Exception) { try { response.StatusCode = 400; } catch (InvalidOperationException) { } }
        finally { try { response.Close(); } catch (HttpListenerException) { } }
    }

    static void Open(string url, bool launchBrowser) {
        Console.WriteLine("万界誓约 · " + url);
        if (launchBrowser) Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    static int Main(string[] args) {
        Console.OutputEncoding = Encoding.UTF8;
        bool launchBrowser = !args.Contains("--no-open");
        try {
            int port = 5178;
            foreach (string arg in args) if (arg.StartsWith("--port=")) port = int.Parse(arg.Substring(7));
            string address = "http://127.0.0.1:" + port + "/";
            string build = File.ReadAllText(Path.Combine(Root, "build-id.txt")).Trim();
            using (var server = new HttpListener()) {
                server.Prefixes.Add(address);
                try { server.Start(); }
                catch (HttpListenerException) {
                    try { using (var client = new WebClient()) if (client.DownloadString(address + "build-id.txt").Trim() == build) { Open(address, launchBrowser); return 0; } }
                    catch (WebException) { }
                    throw new IOException("无法打开本机端口 " + port + "。若其他版本的游戏正在运行，请先关闭其服务窗口。");
                }
                Open(address, launchBrowser);
                Console.WriteLine("游玩期间请保留本窗口。关闭窗口即可退出服务。");
                while (server.IsListening) {
                    var request = server.GetContext();
                    ThreadPool.QueueUserWorkItem(_ => Serve(request));
                }
            }
            return 0;
        } catch (Exception e) {
            Console.Error.WriteLine(e.Message);
            if (launchBrowser && !Console.IsInputRedirected) { Console.WriteLine("按回车退出。"); Console.ReadLine(); }
            return 1;
        }
    }
}
