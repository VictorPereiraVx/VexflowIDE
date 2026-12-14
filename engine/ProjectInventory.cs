// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
namespace Vexflow.Engine;

public sealed record DiscoveryIssue(string Path,string Code,string Message);
public sealed record IgnoredDirectory(string Path,string Reason);
public sealed record ProjectInventory(string[] Paths,DiscoveryIssue[] Issues,IgnoredDirectory[] IgnoredDirectories)
{
    private static readonly StringComparer PathsComparer=OperatingSystem.IsWindows()?StringComparer.OrdinalIgnoreCase:StringComparer.Ordinal;
    public static readonly HashSet<string> Excluded=new(StringComparer.OrdinalIgnoreCase)
        { ".git", ".vs", ".vexflow", ".outrider", "bin", "obj", "node_modules" };
    public static string Relative(string root,string file)=>System.IO.Path.GetRelativePath(System.IO.Path.GetFullPath(root),System.IO.Path.GetFullPath(file)).Replace('\\','/');
    private static bool Within(string root,string path)=>PathsComparer.Equals(root,path)||path.StartsWith(root.TrimEnd(System.IO.Path.DirectorySeparatorChar)+System.IO.Path.DirectorySeparatorChar,OperatingSystem.IsWindows()?StringComparison.OrdinalIgnoreCase:StringComparison.Ordinal);

    public static ProjectInventory Discover(string root,string? excludedRoot=null)
    {
        root=System.IO.Path.TrimEndingDirectorySeparator(System.IO.Path.GetFullPath(root));
        var rootInfo=new DirectoryInfo(root);
        var physicalRoot=System.IO.Path.TrimEndingDirectorySeparator((rootInfo.LinkTarget!=null?rootInfo.ResolveLinkTarget(true)?.FullName:null)??root);
        var paths=new HashSet<string>(PathsComparer);var visited=new HashSet<string>(PathsComparer);
        var issues=new List<DiscoveryIssue>();var ignored=new List<IgnoredDirectory>();
        var pending=new Queue<string>();pending.Enqueue(physicalRoot);
        string Logical(string physical)=>System.IO.Path.Combine(root,System.IO.Path.GetRelativePath(physicalRoot,physical));
        bool ExcludedStorage(string physical)=>excludedRoot!=null&&Within(System.IO.Path.GetFullPath(excludedRoot),Logical(physical));
        while(pending.TryDequeue(out var dir))
        {
            if(ExcludedStorage(dir)){ignored.Add(new(Relative(root,Logical(dir)),"Armazenamento de execuções da Vexflow"));continue;}
            if(!visited.Add(dir))continue;
            FileSystemInfo[] entries;
            try { entries=new DirectoryInfo(dir).GetFileSystemInfos().OrderBy(e=>e.Name,StringComparer.Ordinal).ToArray(); }
            catch(Exception ex) when(ex is IOException or UnauthorizedAccessException)
            { issues.Add(new(Relative(root,Logical(dir)),"VEXFLOW_DIRECTORY_READ","Não foi possível ler esta pasta: "+ex.Message));continue; }
            foreach(var entry in entries)
            {
                try
                {
                    if(entry is not DirectoryInfo sub)
                    {
                        if(entry.LinkTarget!=null)
                        {
                            var target=entry.ResolveLinkTarget(true);
                            if(target==null||!File.Exists(target.FullName))
                            {issues.Add(new(Relative(root,Logical(entry.FullName)),"VEXFLOW_FILE_LINK","Link de arquivo sem destino acessível."));continue;}
                            if(!Within(physicalRoot,target.FullName))
                            {issues.Add(new(Relative(root,Logical(entry.FullName)),"VEXFLOW_EXTERNAL_FILE","Este arquivo aponta para fora da raiz aberta e não foi incluído."));continue;}
                        }
                        // File links retain their logical name: Alias.cs can point
                        // at Source.txt, and MSBuild uses the logical extension.
                        paths.Add(Logical(entry.FullName));continue;
                    }
                    var relative=Relative(root,Logical(sub.FullName));
                    if(Excluded.Contains(sub.Name)){ignored.Add(new(relative,"Saída de build, cache ou dependências geradas"));continue;}
                    // ReparsePoint alone also marks cloud-backed OneDrive folders.
                    // Only an actual LinkTarget is a symbolic link/junction.
                    if(sub.LinkTarget!=null)
                    {
                        var target=sub.ResolveLinkTarget(true);
                        if(target==null||!Directory.Exists(target.FullName))
                        {issues.Add(new(relative,"VEXFLOW_DIRECTORY_LINK","Link de pasta sem destino acessível."));continue;}
                        if(!Within(physicalRoot,target.FullName))
                        {issues.Add(new(relative,"VEXFLOW_EXTERNAL_DIRECTORY","Esta pasta aponta para fora da raiz aberta. Abra a pasta comum para incluir seu código."));continue;}
                        var targetRelative=System.IO.Path.GetRelativePath(physicalRoot,target.FullName);
                        if(targetRelative.Split(System.IO.Path.DirectorySeparatorChar,System.IO.Path.AltDirectorySeparatorChar).Any(Excluded.Contains))
                        {ignored.Add(new(relative,"Link para saída de build ou cache"));continue;}
                        // Canonical paths make aliases and cycles visit the same folder
                        // once and keep identity independent of enumeration order.
                        pending.Enqueue(target.FullName);
                        ignored.Add(new(relative,"Alias interno; conteúdo representado em "+Relative(root,Logical(target.FullName))));
                    }
                    else pending.Enqueue(sub.FullName);
                }
                catch(Exception ex) when(ex is IOException or UnauthorizedAccessException)
                {issues.Add(new(Relative(root,Logical(entry.FullName)),"VEXFLOW_ENTRY_READ","Não foi possível acessar este item: "+ex.Message));}
            }
        }
        return new(paths.OrderBy(p=>Relative(root,p),StringComparer.Ordinal).ToArray(),issues.ToArray(),ignored.ToArray());
    }
}
