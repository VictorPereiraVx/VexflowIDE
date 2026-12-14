// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis;

namespace Vexflow.Engine;

internal static class Program
{
    private static readonly object OutputGate = new();
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private static Process? child;
    private static Process? inputTarget;
    private static readonly object InputGate=new();
    private static readonly Queue<string> PendingInput=new();
    private static volatile bool stopRequested;
    public static void Emit(object data) { lock(OutputGate) Console.WriteLine(JsonSerializer.Serialize(data,Json)); }
    public static async Task<int> Main(string[] args)
    {
        Console.OutputEncoding=new UTF8Encoding(false);Console.InputEncoding=Encoding.UTF8;
        try
        {
            if (args.Length < 2) throw new ArgumentException("Use scan <pasta> ou run <pasta> [projeto.csproj].");
            var root = Path.GetFullPath(args[1]);
            if (!Directory.Exists(root)) throw new DirectoryNotFoundException("A pasta do projeto não existe.");
            if(args[0]=="analyze")
            {
                var file=Path.GetFullPath(args[2],root);if(!Inside(root,file))throw new ArgumentException("Arquivo fora do projeto.");
                var text=await Console.In.ReadToEndAsync();
                if(ProjectFiles.TypeFor(file)=="csharp"&&Encoding.UTF8.GetByteCount(text)<=ProjectFiles.MaxTextBytes){var source=SourceMap.Read(root,file,args.Skip(3).ToArray(),sourceText:text);Emit(new {kind="fileUpdate",file=CityMetrics.File(source),nodes=source.Nodes,diagnostics=SourceDiagnostics.Read(source)});}
                else Emit(new {kind="fileUpdate",file=ProjectFiles.Read(root,file,draft:text),nodes=Array.Empty<MapNode>(),diagnostics=Array.Empty<SourceDiagnostic>()});
                return 0;
            }
            if(args[0]=="semantics")
            {
                var request=JsonSerializer.Deserialize<SemanticRequest>(await Console.In.ReadToEndAsync(),new JsonSerializerOptions{PropertyNameCaseInsensitive=true})??throw new ArgumentException("Mapa ausente.");
                var semanticSources=new List<SourceFile>();
                foreach(var descriptor in request.Files.Where(f=>f.FileType=="csharp"&&f.IsText&&f.SizeBytes<=ProjectFiles.MaxTextBytes))
                {
                    var full=Path.GetFullPath(descriptor.Path,root);if(!Inside(root,full))continue;
                    var draft=request.Drafts?.GetValueOrDefault(descriptor.Path);
                    if(draft!=null&&Encoding.UTF8.GetByteCount(draft)>ProjectFiles.MaxTextBytes)continue;
                    if(File.Exists(full)&&new FileInfo(full).Length<=ProjectFiles.MaxTextBytes)semanticSources.Add(SourceMap.Read(root,full,descriptor.Defines,draft));
                }
                var analysis=SemanticMap.Analyze(request.Files,semanticSources,request.SemanticProjects);
                Emit(new{kind="semanticUpdate",files=analysis.Files.Select(f=>new{f.Path,f.Semantics,f.ComplexId}),complexes=analysis.Complexes,relations=analysis.Relations});return 0;
            }
            if (args[0] == "scan") { await Scan(root,evaluateProjects:!args.Skip(2).Contains("--syntax-only")); return 0; }
            if (args[0] != "run") throw new ArgumentException("Comando desconhecido.");
            Console.CancelKeyPress += (_,e) => { e.Cancel = true; try { child?.Kill(true); } catch {} };
            // The parent sends STOP over stdin so stopping also terminates dotnet/app children.
            _ = Task.Run(async () => { while(await Console.In.ReadLineAsync() is { } line) {
                if(line == "STOP") { stopRequested=true;try { child?.Kill(true); } catch {} }
                else if(line.StartsWith("INPUT:"))lock(InputGate){if(inputTarget==null)PendingInput.Enqueue(line[6..]);else try{inputTarget.StandardInput.WriteLine(line[6..]);}catch{}}
            } });
            return await Run(root,args.ElementAtOrDefault(2));
        }
        catch(Exception ex) { Emit(new { kind="engineError",message=ex.Message }); return 1; }
    }
    private static async Task<object> Scan(string root, bool emit = true, string? originalRoot = null, bool evaluateProjects = true)
    {
        var storage=Environment.GetEnvironmentVariable("VEXFLOW_STORAGE_PATH");
        var excludedRuns=storage!=null?Path.GetFullPath(Path.Combine(storage,"runs")):null;
        if(excludedRuns!=null&&!Inside(root,excludedRuns))excludedRuns=null;
        // A single snapshot keeps project evaluation and C# discovery consistent.
        // The execution copy is intentionally scanned even though it is under runs.
        var inventory=ProjectInventory.Discover(root,originalRoot==null?excludedRuns:null);
        var discoveryIssues=inventory.Issues.ToList();
        var projectPaths=inventory.Paths.Where(f=>f.EndsWith(".csproj",StringComparison.OrdinalIgnoreCase)).ToArray();
        var files = new List<ProjectFile>(); var nodes = new List<MapNode>(); var errors = new List<object>();
        var defines=new Dictionary<string,string[]>(StringComparer.OrdinalIgnoreCase);
        var memberships=new Dictionary<string,List<ProjectMembership>>(StringComparer.OrdinalIgnoreCase);
        var inventoryPaths=new HashSet<string>(inventory.Paths,StringComparer.OrdinalIgnoreCase);
        var projectMaps=new List<object>();var semanticProjects=new List<SemanticProject>();
        foreach(var project in evaluateProjects?projectPaths:Enumerable.Empty<string>())
        {
            try {
                var evaluated=await Evaluate(project,root,includeFiles:true);var constants=evaluated.Property("DefineConstants").Split(';',StringSplitOptions.RemoveEmptyEntries);
                foreach(var itemType in new[]{"Compile","Content","None","EmbeddedResource","Resource","Page","ApplicationDefinition","MauiImage","MauiFont","MauiAsset","AdditionalFiles","Reference"})
                    foreach(var item in evaluated.Items(itemType))
                    {
                        var full=itemType=="Reference"&&item.TryGetProperty("HintPath",out var hint)&&!string.IsNullOrWhiteSpace(hint.GetString())?Path.GetFullPath(hint.GetString()!,Path.GetDirectoryName(project)!):item.TryGetProperty("FullPath",out var fullPath)?fullPath.GetString():null;
                        if(full==null||!inventoryPaths.Contains(full))continue;
                        if(!memberships.TryGetValue(full,out var list))memberships[full]=list=[];
                        var membership=new ProjectMembership(ProjectInventory.Relative(root,project),itemType,item.TryGetProperty("DependentUpon",out var dependent)&&!string.IsNullOrWhiteSpace(dependent.GetString())?dependent.GetString():null);if(!list.Contains(membership))list.Add(membership);
                    }
                foreach(var item in evaluated.Items("Compile"))
                {
                    var full=item.GetProperty("FullPath").GetString()!;defines[full]=constants;
                    if(!Inside(root,full)&&File.Exists(full)&&full.EndsWith(".cs",StringComparison.OrdinalIgnoreCase))
                        discoveryIssues.Add(new(ProjectInventory.Relative(root,project),"VEXFLOW_EXTERNAL_SOURCE","Fonte vinculada fora da raiz, não incluída nesta cidade: "+full));
                }
                var semanticCompile=evaluated.Items("Compile").Select(i=>i.GetProperty("FullPath").GetString()!).Where(inventoryPaths.Contains).Select(f=>ProjectInventory.Relative(root,f)).ToArray();
                var semanticReferences=evaluated.Items("ProjectReference").Select(i=>i.GetProperty("FullPath").GetString()!).Where(inventoryPaths.Contains).Select(f=>ProjectInventory.Relative(root,f)).ToArray();
                var semanticUsings=evaluated.Items("Using").Select(i=>"global using "+(i.TryGetProperty("Static",out var st)&&st.GetString()=="true"?"static ":"")+(i.TryGetProperty("Alias",out var alias)&&!string.IsNullOrEmpty(alias.GetString())?alias.GetString()+" = ":"")+i.GetProperty("Identity").GetString()+";").ToArray();
                semanticProjects.Add(new(ProjectInventory.Relative(root,project),semanticCompile,semanticReferences,semanticUsings));
                projectMaps.Add(new{path=Path.GetRelativePath(root,project).Replace('\\','/'),name=Path.GetFileNameWithoutExtension(project),executable=evaluated.Executable,framework=evaluated.Property("TargetFramework"),evaluation="msbuild"});
            }catch(Exception ex){projectMaps.Add(new{path=Path.GetRelativePath(root,project).Replace('\\','/'),name=Path.GetFileNameWithoutExtension(project),executable=IsExecutable(project),evaluation="syntax",message=ex.Message});}
        }
        var paths=inventory.Paths.Where(f=>ProjectFiles.TypeFor(f)!=null||memberships.ContainsKey(f)).ToArray();
        var sources=new List<SourceFile>();
        foreach(var path in paths)
        {
            try
            {
                var member=memberships.GetValueOrDefault(path)?.ToArray()??[];
                var preview=ProjectFiles.Read(root,path,member);
                if(preview.FileType!="csharp"||!preview.IsText||preview.SizeBytes>ProjectFiles.MaxTextBytes){files.Add(preview);continue;}
                var source=SourceMap.Read(root,path,defines.GetValueOrDefault(path));
                nodes.AddRange(source.Nodes);sources.Add(source);
                files.Add(CityMetrics.File(source,member) with {TextEncoding=preview.TextEncoding});
                errors.AddRange(SourceDiagnostics.Read(source));
            }
            catch(Exception ex) when(ex is IOException or UnauthorizedAccessException){var message="Não foi possível ler este arquivo: "+ex.Message;var relative=ProjectInventory.Relative(root,path);errors.Add(new{file=relative,line=1,message,code="VEXFLOW_READ"});discoveryIssues.Add(new(relative,"VEXFLOW_FILE_READ",message));continue;}
        }
        if(!evaluateProjects)projectMaps.AddRange(projectPaths.Select(f=>(object)new { path=Path.GetRelativePath(root,f).Replace('\\','/'),name=Path.GetFileNameWithoutExtension(f),executable=IsExecutable(f),evaluation="syntax" }));
        var semantic=SemanticMap.Analyze(files,sources,semanticProjects);files=semantic.Files;
        var targets=Targets(nodes);var edges=new List<object>();
        foreach(var source in sources)
            foreach(var creation in source.Tree.GetRoot().DescendantNodes().OfType<ObjectCreationExpressionSyntax>())
            {
                var type=creation.Type.ToString();var shortName=type.Split('<')[0].Split('.').Last();
                if(!targets.TryGetValue(type,out var target) && !targets.TryGetValue(shortName,out target))continue;
                var owner=creation.Ancestors().FirstOrDefault(n=>SourceMap.IsSymbol(n));
                var from=owner!=null?SourceMap.Id(source.Relative,owner):source.Nodes.FirstOrDefault(n=>n.Name=="Main · top-level")?.Id??"file:"+source.Relative;
                edges.Add(new{from,to=target,kind="instantiates",line=creation.GetLocation().GetLineSpan().StartLinePosition.Line+1,file=source.Relative,basis="syntax-unique-type"});
            }
        var result=new { kind="map",root=originalRoot??root,name=Path.GetFileName(originalRoot??root),files,nodes,projects=projectMaps,diagnostics=errors,edges,complexes=semantic.Complexes,relations=semantic.Relations,semanticProjects,analysis=evaluateProjects?"evaluated":"syntax-only",discovery=new{complete=discoveryIssues.Count==0,sourceFiles=paths.Count(f=>ProjectFiles.TypeFor(f)=="csharp"),relevantFiles=paths.Length,mappedFiles=files.Count,issues=discoveryIssues,ignoredDirectories=inventory.IgnoredDirectories} };
        if(emit)Emit(result);return result;
    }
    private static Dictionary<string,string> Targets(IEnumerable<MapNode> nodes)
    {
        var all=nodes.Where(n=>n.Kind is "class" or "record").ToArray();var result=new Dictionary<string,string>();
        foreach(var group in all.GroupBy(n=>n.Name))if(group.Count()==1)result[group.Key]=group.First().Id;
        foreach(var group in all.Where(n=>n.TypeName!=null).GroupBy(n=>n.TypeName!))if(group.Count()==1)result[group.Key]=group.First().Id;
        return result;
    }
    private static bool IsExecutable(string file)
    {
        try { return XDocument.Load(file).Descendants().Any(e=>e.Name.LocalName=="OutputType" && e.Value is "Exe" or "WinExe") || XDocument.Load(file).Root?.Attribute("Sdk")?.Value.Contains("Web") == true; }
        catch { return false; }
    }
    private sealed record ProjectEvaluation(JsonElement Data)
    {
        public string Property(string name)=>Data.GetProperty("Properties").TryGetProperty(name,out var p)?p.GetString()??"":"";
        public IEnumerable<JsonElement> Items(string name)=>Data.GetProperty("Items").TryGetProperty(name,out var p)?p.EnumerateArray():Enumerable.Empty<JsonElement>();
        public bool Executable=>Property("OutputType") is "Exe" or "WinExe";
    }
    private static async Task<ProjectEvaluation> Evaluate(string project,string root,string? framework=null,bool implicitConstants=false,bool includeFiles=false)
    {
        var args=new List<string>{"msbuild",project,"-nologo","-getItem:Compile,Using,ProjectReference","-getProperty:DefineConstants,TargetFramework,TargetFrameworks,OutputType,LangVersion,UsingMicrosoftNETSdk"};
        if(includeFiles)args[3]+=",Content,None,EmbeddedResource,Resource,Page,ApplicationDefinition,MauiImage,MauiFont,MauiAsset,AdditionalFiles,Reference";
        if(!string.IsNullOrEmpty(framework))args.Add("-p:TargetFramework="+framework);
        if(implicitConstants)args.Add("-target:AddImplicitDefineConstants");
        var result=await Capture("dotnet",args,root);
        if(result.ExitCode!=0)throw new InvalidOperationException("Não foi possível avaliar "+Path.GetFileName(project)+": "+result.Text.Trim());
        using var json=JsonDocument.Parse(result.Text);var evaluated=new ProjectEvaluation(json.RootElement.Clone());
        if(string.IsNullOrEmpty(framework)&&string.IsNullOrEmpty(evaluated.Property("TargetFramework")))
        {
            var frameworks=evaluated.Property("TargetFrameworks").Split(';',StringSplitOptions.RemoveEmptyEntries);
            var preferred=OperatingSystem.IsWindows()?frameworks.FirstOrDefault(f=>f.Contains("-windows",StringComparison.OrdinalIgnoreCase)):null;
            if((preferred??frameworks.FirstOrDefault()) is { } first)return await Evaluate(project,root,first,includeFiles:includeFiles);
        }
        if(!implicitConstants&&string.Equals(evaluated.Property("UsingMicrosoftNETSdk"),"true",StringComparison.OrdinalIgnoreCase))return await Evaluate(project,root,evaluated.Property("TargetFramework"),true,includeFiles);
        return evaluated;
    }
    private static async Task<int> Run(string root,string? selected)
    {
        var projects = SourceMap.Files(root).Where(f=>f.EndsWith(".csproj",StringComparison.OrdinalIgnoreCase)).ToArray();
        string? project=selected!=null?Path.GetFullPath(selected,root):null;
        if(project==null)foreach(var candidate in projects){try{if((await Evaluate(candidate,root)).Executable){project=candidate;break;}}catch{}}
        if(project == null || !File.Exists(project)) throw new ArgumentException("Escolha um projeto executável C# (.csproj com OutputType Exe/WinExe ou SDK Web).");
        if(!Inside(root,project)) throw new ArgumentException("O projeto deve estar dentro da pasta aberta.");
        var selectedInfo=await Evaluate(project,root);
        if(!selectedInfo.Executable)throw new ArgumentException("Este projeto é uma biblioteca. Abra ou selecione um aplicativo executável que a utilize para observar seu fluxo.");
        var storage=Environment.GetEnvironmentVariable("VEXFLOW_STORAGE_PATH")??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Vexflow");
        var runRoot = Path.GetFullPath(Path.Combine(storage,"runs",Guid.NewGuid().ToString("N")));
        Directory.CreateDirectory(runRoot); var trace = Path.Combine(runRoot,"trace.jsonl");
        File.WriteAllText(trace,""); var clone = Path.Combine(runRoot,"workspace"); Directory.CreateDirectory(clone);
        Emit(new { kind="phase",phase="prepare",message="Preparando cópia isolada para executar com rastreamento…",tracePath=trace });
        foreach(var file in SourceMap.Files(root,Path.GetFullPath(Path.Combine(storage,"runs"))))
        {
            var relative=Path.GetRelativePath(root,file); var dest=Path.Combine(clone,relative);
            Directory.CreateDirectory(Path.GetDirectoryName(dest)!); File.Copy(file,dest);
        }
        // Bring inherited build configuration into the isolated tree without altering the original.
        foreach(var name in new[]{"Directory.Build.props","Directory.Build.targets","Directory.Packages.props","NuGet.Config","nuget.config","global.json"})
            if(!File.Exists(Path.Combine(clone,name)))
                for(var parent=Directory.GetParent(root);parent!=null;parent=parent.Parent)
                    if(File.Exists(Path.Combine(parent.FullName,name))) { File.Copy(Path.Combine(parent.FullName,name),Path.Combine(clone,name));break; }
        var shadowProject=Path.Combine(clone,Path.GetRelativePath(root,project));
        // The execution map comes from the exact immutable copy being compiled,
        // including edits made while a previous indexing operation was running.
        await Scan(clone,true,root);
        // Only the selected application and its evaluated project references participate.
        // A broken sample/test/unrelated project beside it must not prevent execution.
        var shadowProjects=new List<string>();var evaluatedProjects=new Dictionary<string,ProjectEvaluation>(StringComparer.OrdinalIgnoreCase);
        var pendingProjects=new Queue<string>();pendingProjects.Enqueue(shadowProject);
        while(pendingProjects.TryDequeue(out var candidate))
        {
            candidate=Path.GetFullPath(candidate);if(evaluatedProjects.ContainsKey(candidate))continue;
            if(!Inside(clone,candidate))throw new InvalidOperationException("Há projetos referenciados fora da pasta aberta. Abra a pasta que contém a solução inteira.");
            var evaluated=await Evaluate(candidate,clone);evaluatedProjects[candidate]=evaluated;shadowProjects.Add(candidate);
            foreach(var reference in evaluated.Items("ProjectReference"))
            {
                var referenced=reference.TryGetProperty("FullPath",out var full)?full.GetString():null;
                if(!string.IsNullOrEmpty(referenced))pendingProjects.Enqueue(referenced);
            }
        }
        var originals=new Dictionary<string,byte[]>(StringComparer.OrdinalIgnoreCase);var injected=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using var runtimeResource=typeof(Program).Assembly.GetManifestResourceStream("Vexflow.Engine.TraceRuntime.cs")!;
        using var runtimeReader=new StreamReader(runtimeResource); var runtimeCode=await runtimeReader.ReadToEndAsync();
        foreach(var csproj in shadowProjects)
        {
            originals[csproj]=File.ReadAllBytes(csproj);var doc=XDocument.Load(csproj); var xmlns=doc.Root!.Name.Namespace;
            foreach(var reference in doc.Descendants().Where(e=>e.Name.LocalName is "ProjectReference" or "Compile"))
            {
                var include=reference.Attribute("Include")?.Value;
                if(include == null || include.Contains("$(") || include.Contains('*')) continue;
                var referenced=Path.GetFullPath(include.Replace('\\',Path.DirectorySeparatorChar),Path.GetDirectoryName(csproj)!);
                if(!Inside(clone,referenced)) throw new InvalidOperationException("Há arquivos ou projetos referenciados fora da pasta aberta. Abra a pasta que contém a solução inteira para rastrear todas as dependências.");
            }
            var support=Path.Combine(Path.GetDirectoryName(csproj)!,".vexflow","VexflowTraceRuntime.g.cs");Directory.CreateDirectory(Path.GetDirectoryName(support)!);File.WriteAllText(support,"#nullable disable\n"+runtimeCode);injected.Add(support);
            // Explicit include also supports projects with EnableDefaultCompileItems=false.
            doc.Root.Add(new XElement(xmlns+"ItemGroup",new XElement(xmlns+"Compile",new XAttribute("Remove",".vexflow/VexflowTraceRuntime.g.cs")),new XElement(xmlns+"Compile",new XAttribute("Include",".vexflow/VexflowTraceRuntime.g.cs"))));
            doc.Save(csproj);
        }
        var targets=Targets(SourceMap.Files(clone).Where(f=>f.EndsWith(".cs",StringComparison.OrdinalIgnoreCase)&&Path.GetFileName(f)!="VexflowTraceRuntime.g.cs").SelectMany(f=>SourceMap.Read(clone,f).Nodes));
        var rewritten=new HashSet<string>(StringComparer.OrdinalIgnoreCase); var unsupported=new List<string>();
        foreach(var csproj in shadowProjects)
        {
            var evaluated=evaluatedProjects[csproj];
            var constants=evaluated.Property("DefineConstants").Split(';',StringSplitOptions.RemoveEmptyEntries);
            var syntaxTrees=evaluated.Items("Compile")
                .Select(item=>item.GetProperty("FullPath").GetString()!).Where(File.Exists).Where(f=>Path.GetFileName(f)!="VexflowTraceRuntime.g.cs")
                .Select(f=>CSharpSyntaxTree.ParseText(File.ReadAllText(f),new CSharpParseOptions(LanguageVersion.Preview,preprocessorSymbols:constants),path:f)).ToArray();
            var references=((string?)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")??"").Split(Path.PathSeparator,StringSplitOptions.RemoveEmptyEntries).Select(f=>MetadataReference.CreateFromFile(f));
            // A clean project has not generated GlobalUsings.g.cs yet. Resolve SDK implicit imports too.
            var imports=new StringBuilder();
                foreach(var item in evaluated.Items("Using"))
                {
                    var name=item.GetProperty("Identity").GetString();var alias=item.TryGetProperty("Alias",out var a)?a.GetString():null;
                    var isStatic=item.TryGetProperty("Static",out var s)&&string.Equals(s.GetString(),"true",StringComparison.OrdinalIgnoreCase);
                    imports.Append("global using ").Append(isStatic?"static ":"").Append(string.IsNullOrEmpty(alias)?"":alias+" = ").Append(name).AppendLine(";");
                }
            var compilation=CSharpCompilation.Create("Vexflow.Semantic",syntaxTrees.Append(CSharpSyntaxTree.ParseText(imports.ToString(),new CSharpParseOptions(LanguageVersion.Preview,preprocessorSymbols:constants))),references,new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
            foreach(var item in evaluated.Items("Compile"))
            {
                var file=item.GetProperty("FullPath").GetString()!;
                if(Path.GetFileName(file)=="VexflowTraceRuntime.g.cs" || !File.Exists(file) || !file.EndsWith(".cs",StringComparison.OrdinalIgnoreCase) || !rewritten.Add(file))continue;
                if(!Inside(clone,file))throw new InvalidOperationException("Compile contém um arquivo externo à pasta aberta: "+Path.GetFileName(file));
                var relative=Path.GetRelativePath(clone,file).Replace('\\','/'); var original=Path.Combine(root,relative);
                var tree=syntaxTrees.FirstOrDefault(t=>t.FilePath==file)??CSharpSyntaxTree.ParseText(File.ReadAllText(file),new CSharpParseOptions(LanguageVersion.Preview,preprocessorSymbols:constants),path:file);
                var syntax=(CompilationUnitSyntax)tree.GetRoot();
                foreach(var n in syntax.DescendantNodes().Where(SourceMap.IsSymbol).Where(n=>SourceMap.HasBody(n)&&!SourceMap.Traceable(n)))unsupported.Add(relative+":"+SourceMap.Name(n));
                originals.TryAdd(file,File.ReadAllBytes(file));var instrumented=new Instrumenter(relative,original,targets,compilation.SyntaxTrees.Contains(tree)?compilation.GetSemanticModel(tree):null).Rewrite(syntax);File.WriteAllText(file,instrumented.ToFullString());
            }
        }
        if(stopRequested){Emit(new{kind="complete",exitCode=-1,reason="stopped",tracePath=trace});return 1;}
        if(unsupported.Count>0)Emit(new{kind="warning",message="Iteradores com yield aparecem no mapa, mas não recebem rastreamento nesta versão.",symbols=unsupported});
        Emit(new{kind="phase",phase="build",message="Compilando o projeto instrumentado…"});
        var framework=evaluatedProjects[shadowProject].Property("TargetFramework");
        var buildArgs=new List<string>{"build",shadowProject,"--configuration","Debug","--nologo","-p:DebugType=portable"};
        if(!string.IsNullOrEmpty(framework))buildArgs.AddRange(new[]{"--framework",framework});
        var built=await Capture("dotnet",buildArgs,clone);var code=built.ExitCode;var traceMode="instrumented";
        if(code!=0&&!stopRequested)
        {
            // Rewriting must never be a prerequisite for executing valid C#. Restore the
            // exact source bytes in the private copy and ask the real compiler again.
            foreach(var original in originals)File.WriteAllBytes(original.Key,original.Value);
            foreach(var helper in injected)if(Inside(clone,helper))File.Delete(helper);
            var traceDiagnostics=string.Join('\n',built.Text.Split('\n').Where(line=>line.Contains(": error ",StringComparison.OrdinalIgnoreCase)).Distinct().Take(12));
            Emit(new{kind="warning",message="Esta combinação de C# não aceitou o rastreamento. Tentando executar a cópia original, sem animações de execução. O mapa continua disponível.",code="VEXFLOW_TRACE_FALLBACK",details=traceDiagnostics});
            Emit(new{kind="phase",phase="build",message="Verificando o projeto original sem instrumentação…"});
            built=await Capture("dotnet",buildArgs,clone);code=built.ExitCode;traceMode="untraced";
        }
        foreach(var line in built.Text.Split('\n'))if(!string.IsNullOrWhiteSpace(line))Emit(new{kind="output",text=line.TrimEnd('\r'),stream="stdout"});
        if(code!=0){Emit(new{kind="complete",exitCode=code,reason="build",tracePath=trace});return code;}
        Emit(new{kind="phase",phase="running",message=traceMode=="instrumented"?"Executando C# · eventos reais de métodos":"Executando C# sem rastreamento · mapa estático",tracePath=trace,traceMode,framework});
        using var stopTail=new CancellationTokenSource();
        var tail=Tail(trace,stopTail.Token);
        var runArgs=new List<string>{"run","--project",shadowProject,"--configuration","Debug","--no-build","--no-launch-profile"};
        if(!string.IsNullOrEmpty(framework))runArgs.AddRange(new[]{"--framework",framework});
        var exitCode=await StreamProcess("dotnet",runArgs,root,trace);
        await Task.Delay(100);stopTail.Cancel();await tail;
        Emit(new{kind="complete",exitCode,reason="execution",tracePath=trace,isolatedWorkspace=clone,traceMode,framework});
        return exitCode;
    }
    private static bool Inside(string root,string path) => Path.GetFullPath(path).StartsWith(Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase);
    private static ProcessStartInfo StartInfo(string exe,IEnumerable<string> args,string cwd)
    {
        var start=new ProcessStartInfo(exe){WorkingDirectory=cwd,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8};
        foreach(var arg in args)start.ArgumentList.Add(arg);return start;
    }
    private static async Task<(int ExitCode,string Text)> Capture(string exe,IEnumerable<string> args,string cwd)
    {
        if(stopRequested)return(-1,"Execução interrompida.");
        using var p=Process.Start(StartInfo(exe,args,cwd))!;child=p;
        if(stopRequested)try{p.Kill(true);}catch{}
        var stdout=p.StandardOutput.ReadToEndAsync();var stderr=p.StandardError.ReadToEndAsync();await p.WaitForExitAsync();
        var text=await stdout;var error=await stderr;child=null;return(p.ExitCode,p.ExitCode==0?text:text+error);
    }
    private static async Task<int> StreamProcess(string exe,IEnumerable<string> args,string cwd,string? trace)
    {
        if(stopRequested)return -1;
        var start=StartInfo(exe,args,cwd);start.RedirectStandardInput=true;
        if(trace!=null)start.Environment["VEXFLOW_TRACE_PATH"]=trace;
        using var p=Process.Start(start)!;child=p;
        if(stopRequested)try{p.Kill(true);}catch{}
        if(trace!=null)lock(InputGate){inputTarget=p;while(PendingInput.TryDequeue(out var input))try{p.StandardInput.WriteLine(input);}catch{}}
        // Application input is forwarded as INPUT:<text> by the desktop extension.
        async Task Pump(StreamReader reader,string channel)
        {
            if(trace==null){while(await reader.ReadLineAsync() is { } line)Emit(new{kind="output",text=line,stream=channel});return;}
            // Console.Write prompts must appear before the program waits for ReadLine.
            var buffer=new char[2048];int read;
            while((read=await reader.ReadAsync(buffer.AsMemory()))>0)Emit(new{kind="output",text=new string(buffer,0,read),stream=channel,append=true});
        }
        var stdout=Pump(p.StandardOutput,"stdout");var stderr=Pump(p.StandardError,"stderr");
        await p.WaitForExitAsync();await Task.WhenAll(stdout,stderr);lock(InputGate){if(inputTarget==p)inputTarget=null;}child=null;return p.ExitCode;
    }
    private static async Task Tail(string file,CancellationToken stop)
    {
        using var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite);
        using var reader=new StreamReader(stream,Encoding.UTF8);var carry="";
        do
        {
            carry+=await reader.ReadToEndAsync();var split=carry.Split('\n');carry=split[^1];
            foreach(var line in split[..^1])if(!string.IsNullOrWhiteSpace(line))
                try{using var data=JsonDocument.Parse(line);lock(OutputGate)Console.WriteLine(data.RootElement.GetRawText());}catch(JsonException){}
            if(stop.IsCancellationRequested)break;await Task.Delay(25);
        }while(true);
    }
}
