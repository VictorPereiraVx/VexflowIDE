// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyCompany("Victor Pereira (@VictorPereiraVx)")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Victor Pereira (@VictorPereiraVx)")]
[assembly: AssemblyTitle("Vexflow IDE")]
[assembly: AssemblyDescription("Inicializador desktop da Vexflow IDE")]
[assembly: AssemblyProduct("Vexflow IDE")]
[assembly: AssemblyVersion("0.1.1.0")]
[assembly: AssemblyFileVersion("0.1.1.0")]

internal static class Launcher
{
    internal sealed class Installation
    {
        public string Root;
        public string Source;
    }

    [STAThread]
    private static void Main(string[] args)
    {
        var metadata = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Vexflow");
        var pointer = Path.Combine(metadata, "install-root.txt");
        var diagnostic = args.Length >= 2 && args[0] == "--vexflow-diagnose" ? args[1] : null;
        try
        {
            var forwarded = diagnostic == null ? args : Slice(args, 2);
            var installation = ResolveInstall(AppDomain.CurrentDomain.BaseDirectory, pointer, DefaultLocations(metadata));
            var app = Path.Combine(installation.Root, "app", "Vexflow.exe");
            var arguments = BuildArguments(installation.Root, forwarded);
            if (diagnostic != null)
            {
                WriteJson(diagnostic, new { InstallRoot = installation.Root, Executable = app,
                    WorkingDirectory = installation.Root, Arguments = arguments, ResolvedBy = installation.Source,
                    Pointer = pointer, Valid = true });
                return;
            }
            var process = Process.Start(new ProcessStartInfo(app, arguments) {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = installation.Root
            });
            if (process == null) throw new InvalidOperationException("O Windows não conseguiu iniciar a Vexflow IDE.");
            // Recovery updates the next launch target. Metadata failure cannot invalidate an app already started.
            try
            {
                Directory.CreateDirectory(metadata);
                File.WriteAllText(pointer, installation.Root, new UTF8Encoding(false));
                WriteJson(Path.Combine(metadata, "last-launch.json"), new {
                    StartedAt = DateTime.UtcNow.ToString("O"), Executable = app,
                    InstallRoot = installation.Root, ResolvedBy = installation.Source, ProcessId = process.Id
                });
                File.WriteAllText(Path.Combine(installation.Root, "started"), DateTime.UtcNow.ToString("O"));
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            process.Dispose();
        }
        catch (Exception ex)
        {
            Environment.ExitCode = 1;
            if (diagnostic != null)
            {
                try { WriteJson(diagnostic, new { Valid = false, Error = ex.Message, Pointer = pointer }); }
                catch { }
            }
            else MessageBox.Show(ex.Message, "Vexflow IDE", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    internal static Installation ResolveInstall(string launcherDirectory, string pointer, string[] fallbackRoots)
    {
        var candidates = new List<Installation>();
        candidates.Add(new Installation { Root = launcherDirectory, Source = "pasta do executável" });
        try
        {
            if (File.Exists(pointer)) candidates.Add(new Installation {
                Root = File.ReadAllText(pointer), Source = "local de instalação salvo"
            });
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        foreach (var candidate in fallbackRoots)
            candidates.Add(new Installation { Root = candidate, Source = "instalação localizada automaticamente" });
        foreach (var candidate in candidates)
        {
            var root = NormalizeRoot(candidate.Root);
            if (root == null) continue;
            if (!File.Exists(Path.Combine(root, "app", "Vexflow.exe")) ||
                !File.Exists(Path.Combine(root, "app", "resources", "app", "product.json"))) continue;
            return new Installation { Root = root, Source = candidate.Source };
        }
        throw new FileNotFoundException("A instalação da Vexflow IDE não foi localizada. " +
            "Mantenha a pasta VexflowIDE completa, incluindo app\\Vexflow.exe. " +
            "O local salvo pode ser corrigido em:\n" + pointer);
    }

    private static string NormalizeRoot(string candidate)
    {
        if (String.IsNullOrWhiteSpace(candidate)) return null;
        try
        {
            var root = Environment.ExpandEnvironmentVariables(candidate.Trim().Trim('\uFEFF').Trim().Trim('"'));
            // Accept an installation folder or an app/executable path stored by an older launcher.
            if (!Path.IsPathRooted(root)) return null;
            root = Path.GetFullPath(root);
            if (String.Equals(Path.GetFileName(root), "Vexflow.exe", StringComparison.OrdinalIgnoreCase))
                root = Path.GetDirectoryName(root);
            if (String.Equals(Path.GetFileName(root.TrimEnd(Path.DirectorySeparatorChar)), "app", StringComparison.OrdinalIgnoreCase))
                root = Path.GetDirectoryName(root.TrimEnd(Path.DirectorySeparatorChar));
            return root;
        }
        catch (ArgumentException) { return null; }
        catch (NotSupportedException) { return null; }
        catch (PathTooLongException) { return null; }
    }

    private static string[] DefaultLocations(string metadata)
    {
        var roots = new List<string>();
        roots.Add(metadata);
        roots.Add(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "VexflowIDE"));
        foreach (var drive in DriveInfo.GetDrives())
        {
            // Check known locations only; never crawl disks or network shares.
            if (drive.DriveType == DriveType.Fixed)
                roots.Add(Path.Combine(drive.RootDirectory.FullName, "VexflowIDE"));
        }
        return roots.ToArray();
    }

    internal static string BuildArguments(string root, string[] args)
    {
        var options = new Dictionary<string, string> {
            { "--user-data-dir", Path.Combine(root, "profile") },
            { "--extensions-dir", Path.Combine(root, "extensions") },
            { "--locale", "pt-br" }
        };
        var forwarded = new List<string>();
        for (var i = 0; i < args.Length; i++)
        {
            var argument = args[i];
            var separator = argument.IndexOf('=');
            var name = separator < 0 ? argument : argument.Substring(0, separator);
            if (options.ContainsKey(name))
            {
                var value = separator < 0 ? (i + 1 < args.Length ? args[++i] : null) : argument.Substring(separator + 1);
                if (String.IsNullOrWhiteSpace(value) || value.StartsWith("--", StringComparison.Ordinal))
                    throw new ArgumentException("Falta informar o valor de " + name + ".");
                options[name] = value;
            }
            else forwarded.Add(argument);
        }
        // Electron's CLI parser returns an array for duplicate options, which breaks path.resolve.
        var arguments = "--user-data-dir " + Quote(options["--user-data-dir"]) +
            " --extensions-dir " + Quote(options["--extensions-dir"]) + " --locale " + Quote(options["--locale"]);
        if (args.Length > 0) foreach (var arg in forwarded) arguments += " " + Quote(arg);
        else if (!File.Exists(Path.Combine(root, "started")) && Directory.Exists(Path.Combine(root, "demo", "GatoLive")))
            arguments += " " + Quote(Path.Combine(root, "demo", "GatoLive"));
        return arguments;
    }

    private static string[] Slice(string[] values, int start)
    {
        var result = new string[values.Length - start];
        Array.Copy(values, start, result, 0, result.Length);
        return result;
    }

    private static void WriteJson(string path, object value)
    {
        File.WriteAllText(path, new JavaScriptSerializer().Serialize(value), new UTF8Encoding(false));
    }

    internal static string Quote(string text)
    {
        var value = new StringBuilder(); value.Append('"'); int slashes = 0;
        foreach (var ch in text)
        {
            if (ch == '\\') { slashes++; continue; }
            if (ch == '"') { value.Append('\\', slashes * 2 + 1); value.Append(ch); }
            else { value.Append('\\', slashes); value.Append(ch); }
            slashes = 0;
        }
        value.Append('\\', slashes * 2); value.Append('"'); return value.ToString();
    }
}
