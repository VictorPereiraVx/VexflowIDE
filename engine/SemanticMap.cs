// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using System.Text.Json;

namespace Vexflow.Engine;

public sealed record SemanticProject(string Path,string[] Compile,string[] References,string[] Usings);
public sealed record SemanticRole(string Kind,string Label,string Confidence,string[] Evidence);
public sealed record SemanticType(string Name,string QualifiedName,string Project,string Kind,int Line,bool Partial,string[] Bases,int Fields,int Properties,int Methods);
public sealed record SemanticMember(string Name,string Type,string Kind,string Owner,int Line);
public sealed record FileRelation(string From,string To,string Kind,string Symbol,int Line,int TargetLine,string Confidence,string Basis);
public sealed record FileSemantics(string Status,string PrimaryRole,SemanticRole[] Roles,SemanticType[] Types,SemanticMember[] Members,FileRelation[] Dependencies,FileRelation[] ReferencedBy,string? Notice=null);
public sealed record CodeComplex(string Id,string Name,string Kind,string PrimaryFile,string[] Files,string Confidence,string[] Evidence);
public sealed record SemanticResult(List<ProjectFile> Files,List<CodeComplex> Complexes,List<FileRelation> Relations);
public sealed record SemanticRequest(List<ProjectFile> Files,SemanticProject[]? SemanticProjects,Dictionary<string,string>? Drafts);

// Source-only compilations bind local symbols and explicit project references. They
// never load/execute project assemblies, restore packages or run source generators.
public static class SemanticMap
{
    private sealed class Facts
    {
        public List<SemanticRole> Roles=[];
        public List<SemanticType> Types=[];
        public List<SemanticMember> Members=[];
        public bool Partial;
    }
    private static readonly Lazy<MetadataReference[]> PlatformReferences=new(()=>((string?)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")??"").Split(Path.PathSeparator,StringSplitOptions.RemoveEmptyEntries).Select(f=>(MetadataReference)MetadataReference.CreateFromFile(f)).ToArray());
    private static readonly Dictionary<string,(string Label,int Rank)> Labels=new(){
        ["entry"]=("Entrada",100),["controller"]=("Controller",95),["interface"]=("Interface",90),["ui"]=("Interface visual",85),["infrastructure"]=("Infraestrutura",80),["repository"]=("Repositório",75),["service"]=("Serviço",70),["model"]=("Modelo de dados",60),["configuration"]=("Configuração",50),["build"]=("Projeto / build",50),["resource"]=("Recurso",50),["documentation"]=("Documentação",50),["code"]=("Código geral",0)
    };
    private static int Line(SyntaxNode n)=>n.GetLocation().GetLineSpan().StartLinePosition.Line+1;
    private static string Display(ISymbol symbol)=>symbol.ToDisplayString(SymbolDisplayFormat.CSharpErrorMessageFormat);
    private static string Clean(string text)=>text.Replace("global::","");
    private static string Owner(string path,IEnumerable<string> projects)=>projects.Where(p=>{var directory=Path.GetDirectoryName(p)!.Replace('\\','/');return directory.Length==0||path.StartsWith(directory+"/",StringComparison.OrdinalIgnoreCase);}).OrderByDescending(p=>p.Length).FirstOrDefault()??"";
    private static void Add(Facts facts,string kind,string confidence,params string[] evidence)
    {
        var previous=facts.Roles.Find(r=>r.Kind==kind);var label=Labels[kind].Label;
        if(previous!=null){facts.Roles.Remove(previous);confidence=RankConfidence(previous.Confidence)>RankConfidence(confidence)?previous.Confidence:confidence;evidence=previous.Evidence.Concat(evidence).Distinct().Take(12).ToArray();}
        facts.Roles.Add(new(kind,label,confidence,evidence));
    }
    private static int RankConfidence(string value)=>value=="high"?3:value=="medium"?2:1;
    private static string BasicRole(ProjectFile file)=>file.Category switch {"project" or "solution" or "build"=>"build","configuration"=>"configuration","ui"=>"ui","resource"=>"resource","dependency"=>"infrastructure","documentation"=>"documentation",_=>"code"};
    public static SemanticResult Analyze(List<ProjectFile> files,List<SourceFile> sources,IEnumerable<SemanticProject>? context=null)
    {
        var byFile=files.ToDictionary(f=>f.Path,StringComparer.OrdinalIgnoreCase);var sourceFiles=sources.ToDictionary(f=>f.Relative,StringComparer.OrdinalIgnoreCase);
        var byAbsolute=sources.ToDictionary(f=>Path.GetFullPath(f.Path),f=>f.Relative,StringComparer.OrdinalIgnoreCase);
        var facts=files.ToDictionary(f=>f.Path,_=>new Facts(),StringComparer.OrdinalIgnoreCase);var relations=new List<FileRelation>();
        foreach(var file in files.Where(f=>f.FileType!="csharp"))Add(facts[file.Path],BasicRole(file),"high",file.DisplayType+" · formato "+file.FileType);
        var projects=(context??[]).ToDictionary(p=>p.Path,StringComparer.OrdinalIgnoreCase);
        var projectPaths=files.Where(f=>f.FileType=="project").Select(f=>f.Path).ToArray();
        var scopes=new Dictionary<string,List<SourceFile>>(StringComparer.OrdinalIgnoreCase);
        foreach(var source in sources)
        {
            var owners=projects.Values.Where(p=>p.Compile.Contains(source.Relative,StringComparer.OrdinalIgnoreCase)).Select(p=>p.Path).ToArray();
            if(owners.Length==0)owners=["syntax:"+Owner(source.Relative,projectPaths)];
            foreach(var owner in owners){if(!scopes.TryGetValue(owner,out var list))scopes[owner]=list=[];list.Add(source);}
        }
        foreach(var project in projects.Values)scopes.TryAdd(project.Path,[]);
        var compiled=new Dictionary<string,CSharpCompilation>(StringComparer.OrdinalIgnoreCase);var building=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        CSharpCompilation Build(string scope)
        {
            if(compiled.TryGetValue(scope,out var cached))return cached;
            building.Add(scope);var refs=new List<MetadataReference>(PlatformReferences.Value);projects.TryGetValue(scope,out var project);
            if(project!=null)foreach(var reference in project.References.Distinct(StringComparer.OrdinalIgnoreCase))if(scopes.ContainsKey(reference)&&!building.Contains(reference))refs.Add(Build(reference).ToMetadataReference());
            var trees=scopes[scope].Select(s=>s.Tree).ToList();
            if(project?.Usings.Length>0)trees.Add(CSharpSyntaxTree.ParseText(string.Join("\n",project.Usings),new CSharpParseOptions(LanguageVersion.Preview)));
            var compilation=CSharpCompilation.Create("Vexflow.Source."+Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(scope)))[..16],trees,refs,new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));compiled[scope]=compilation;building.Remove(scope);return compilation;
        }
        foreach(var (scope,scopeSources) in scopes.OrderBy(s=>s.Key,StringComparer.Ordinal))
        {
            var compilation=Build(scope);var project=scope.StartsWith("syntax:")?scope[7..]:scope;
            foreach(var source in scopeSources)
            {
                var f=facts[source.Relative];var syntax=source.Tree.GetRoot();var model=compilation.GetSemanticModel(source.Tree);f.Partial|=syntax.ContainsDiagnostics;
                if(syntax.ChildNodes().OfType<GlobalStatementSyntax>().Any())Add(f,"entry","high","Instruções de entrada top-level");
                foreach(var type in syntax.DescendantNodes().OfType<BaseTypeDeclarationSyntax>())
                {
                    var symbol=model.GetDeclaredSymbol(type) as INamedTypeSymbol;var bases=type.BaseList?.Types.Select(t=>t.Type.ToString()).ToArray()??[];
                    var members=type is TypeDeclarationSyntax td?td.Members:default;
                    var fields=members.OfType<FieldDeclarationSyntax>().Sum(n=>n.Declaration.Variables.Count);
                    var properties=members.OfType<PropertyDeclarationSyntax>().Count()+(type is RecordDeclarationSyntax r?r.ParameterList?.Parameters.Count??0:0);
                    var methods=members.OfType<MethodDeclarationSyntax>().Count();
                    var name=symbol!=null?Display(symbol):SourceMap.TypeName(type)??type.Identifier.Text;
                    f.Types.Add(new(type.Identifier.Text,name,project,SourceMap.Kind(type),Line(type),type.Modifiers.Any(SyntaxKind.PartialKeyword),bases,fields,properties,methods));
                    foreach(var member in members)
                    {
                        if(member is FieldDeclarationSyntax field)foreach(var variable in field.Declaration.Variables)f.Members.Add(new(variable.Identifier.Text,field.Declaration.Type.ToString(),"field",name,Line(variable)));
                        else if(member is PropertyDeclarationSyntax prop)f.Members.Add(new(prop.Identifier.Text,prop.Type.ToString(),"property",name,Line(prop)));
                        else if(member is EventDeclarationSyntax evt)f.Members.Add(new(evt.Identifier.Text,evt.Type.ToString(),"event",name,Line(evt)));
                    }
                    if(type is RecordDeclarationSyntax record)foreach(var parameter in record.ParameterList?.Parameters??default)f.Members.Add(new(parameter.Identifier.Text,parameter.Type?.ToString()??"?","property",name,Line(parameter)));
                    if(type is InterfaceDeclarationSyntax)Add(f,"interface","high","Declara interface "+name);
                    if(type is RecordDeclarationSyntax || type is EnumDeclarationSyntax || type is not InterfaceDeclarationSyntax&&properties+fields>0&&methods==0)Add(f,"model",type is RecordDeclarationSyntax or EnumDeclarationSyntax?"high":"medium",name+": estrutura de dados (campos/propriedades, sem métodos declarados)");
                    foreach(var method in members.OfType<MethodDeclarationSyntax>())if(method.Identifier.Text=="Main"&&method.Modifiers.Any(SyntaxKind.StaticKeyword)&&method.TypeParameterList==null&&!(symbol?.IsGenericType??false)&&method.ParameterList.Parameters.Count<=1){
                        var methodSymbol=model.GetDeclaredSymbol(method);var validArgs=methodSymbol!=null&&(methodSymbol.Parameters.Length==0||methodSymbol.Parameters[0].Type is IArrayTypeSymbol array&&array.Rank==1&&array.ElementType.SpecialType==SpecialType.System_String);
                        var returnSymbol=methodSymbol?.ReturnType;var returnType=returnSymbol is INamedTypeSymbol named?Display(named.OriginalDefinition):returnSymbol?.ToDisplayString();
                        if(validArgs&&(returnSymbol?.SpecialType is SpecialType.System_Void or SpecialType.System_Int32 || returnType=="System.Threading.Tasks.Task"||returnType=="System.Threading.Tasks.Task<TResult>"&&returnSymbol is INamedTypeSymbol task&&task.TypeArguments[0].SpecialType==SpecialType.System_Int32))Add(f,"entry","high",name+".Main: assinatura de ponto de entrada");
                    }
                    foreach(var (full,confidence) in BaseClaims(symbol,type,compilation))
                    {
                        if(full is "Microsoft.AspNetCore.Mvc.ControllerBase" or "Microsoft.AspNetCore.Mvc.Controller" or "System.Web.Mvc.Controller")Add(f,"controller",confidence,name+" herda "+full);
                        if(full is "System.Windows.Forms.Form" or "System.Windows.Forms.UserControl" or "System.Windows.Window" or "System.Windows.Controls.UserControl" or "System.Windows.Application" or "Microsoft.Maui.Controls.ContentPage" or "Microsoft.Maui.Controls.Application" or "Microsoft.AspNetCore.Components.ComponentBase")Add(f,"ui",confidence,name+" herda "+full);
                        if(full is "Microsoft.EntityFrameworkCore.DbContext" or "Microsoft.Extensions.Hosting.BackgroundService" or "Microsoft.Extensions.Hosting.IHostedService")Add(f,"infrastructure",confidence,name+" usa contrato "+full);
                    }
                    foreach(var attribute in type.AttributeLists.SelectMany(a=>a.Attributes))
                    {
                        var constructor=model.GetSymbolInfo(attribute).Symbol as IMethodSymbol;var full=constructor!=null?Display(constructor.ContainingType):QualifiedHint(attribute.Name.ToString(),attribute,attribute:true,compilation:compilation);
                        if(full=="Microsoft.AspNetCore.Mvc.ApiControllerAttribute")Add(f,"controller",constructor!=null?"high":"medium",name+" declara [ApiController]");
                    }
                }
                foreach(var node in syntax.DescendantNodes().OfType<SimpleNameSyntax>())
                {
                    var symbol=model.GetSymbolInfo(node).Symbol;if(symbol is IAliasSymbol alias)symbol=alias.Target;
                    if(symbol is not (INamedTypeSymbol or IMethodSymbol or IPropertySymbol or IFieldSymbol or IEventSymbol))continue;
                    if(symbol is INamedTypeSymbol {SpecialType:not SpecialType.None})continue;
                    if(symbol is IMethodSymbol method&&method.ReducedFrom!=null)symbol=method.ReducedFrom;
                    var locations=symbol.OriginalDefinition.DeclaringSyntaxReferences.Select(r=>(r,relative:byAbsolute.GetValueOrDefault(Path.GetFullPath(r.SyntaxTree.FilePath)))).Where(x=>x.relative!=null).OrderBy(x=>x.relative!.EndsWith(".Designer.cs",StringComparison.OrdinalIgnoreCase)).ThenBy(x=>x.relative,StringComparer.Ordinal).ToArray();
                    if(locations.Length==0)continue;var target=locations[0];if(target.relative==source.Relative)continue;
                    var kind=symbol is INamedTypeSymbol?node.Ancestors().Any(a=>a is BaseTypeSyntax)?"inherits":"type-reference":symbol is IMethodSymbol?"call":"member-reference";
                    relations.Add(new(source.Relative,target.relative!,kind,Display(symbol),Line(node),Line(target.r.GetSyntax()),"high","roslyn-source"));
                }
                foreach(var invocation in syntax.DescendantNodes().OfType<InvocationExpressionSyntax>())
                {
                    var generic=invocation.Expression switch {GenericNameSyntax g=>g,MemberAccessExpressionSyntax {Name:GenericNameSyntax g}=>g,_=>null};
                    if(generic!=null&&generic.Identifier.Text is "AddScoped" or "AddTransient" or "AddSingleton" && generic.TypeArgumentList.Arguments.Count is 1 or 2)
                    {
                        var method=model.GetSymbolInfo(invocation).Symbol as IMethodSymbol;var ns=method?.ContainingNamespace?.ToDisplayString();
                        if(ns=="Microsoft.Extensions.DependencyInjection"||method==null&&HasUsing(invocation,"Microsoft.Extensions.DependencyInjection",compilation))
                        {
                            var registered=model.GetTypeInfo(generic.TypeArgumentList.Arguments.Last()).Type as INamedTypeSymbol;
                            if(registered?.TypeKind==TypeKind.Class)foreach(var declaration in registered.DeclaringSyntaxReferences)if(byAbsolute.TryGetValue(Path.GetFullPath(declaration.SyntaxTree.FilePath),out var target))Add(facts[target],"service",method!=null?"high":"medium","Registrado por "+generic.Identifier.Text+" em "+source.Relative+":"+Line(invocation));
                        }
                    }
                }
                var typeTexts=syntax.DescendantNodes().OfType<TypeSyntax>().Where(t=>t.Parent is VariableDeclarationSyntax or ParameterSyntax or PropertyDeclarationSyntax or BaseTypeSyntax).Select(t=>{
                    var resolved=model.GetTypeInfo(t).Type;return resolved!=null&&resolved.TypeKind!=TypeKind.Error?Display(resolved.OriginalDefinition):QualifiedHint(t.ToString(),t,compilation:compilation);
                }).Where(t=>t!=null).ToArray();
                var calls=syntax.DescendantNodes().OfType<InvocationExpressionSyntax>().Select(i=>i.Expression is MemberAccessExpressionSyntax m?m.Name.Identifier.Text:i.Expression.ToString()).ToArray();
                if(typeTexts.Any(t=>t!.StartsWith("Microsoft.EntityFrameworkCore.Db",StringComparison.Ordinal)||t is "System.Data.IDbConnection" or "System.Data.Common.DbConnection" or "Microsoft.Data.SqlClient.SqlConnection")&&calls.Any(c=>c is "SaveChanges" or "SaveChangesAsync" or "ExecuteReader" or "ExecuteReaderAsync" or "ExecuteNonQuery" or "ExecuteNonQueryAsync"))Add(f,"repository","medium","Tipo de persistência e operações de leitura/gravação no corpo do arquivo");
                if(typeTexts.Any(t=>t is "System.Net.Http.HttpClient" or "System.IO.Stream" or "System.Data.IDbConnection"))Add(f,"infrastructure","medium","Dependência explícita de HTTP, I/O ou conexão de dados");
                if(!f.Roles.Any(r=>r.Kind=="service")&&f.Types.Any(t=>t.Name.EndsWith("Service",StringComparison.Ordinal)&&t.Methods>0&&t.Bases.Any(b=>b.Trim().StartsWith('I'))))Add(f,"service","low","Convenção Service + contrato de interface + métodos; função não comprovada por registro");
                if(!f.Roles.Any(r=>r.Kind=="repository")&&f.Types.Any(t=>t.Name.EndsWith("Repository",StringComparison.Ordinal)&&t.Methods>0&&t.Bases.Any(b=>b.Contains("Repository",StringComparison.Ordinal)))&&calls.Length>0)Add(f,"repository","low","Convenção Repository + contrato e chamadas; persistência não comprovada");
            }
        }
        relations=relations.Distinct().OrderBy(r=>r.From,StringComparer.Ordinal).ThenBy(r=>r.Line).ThenBy(r=>r.To,StringComparer.Ordinal).ToList();
        var result=new List<ProjectFile>();
        foreach(var file in files)
        {
            var f=facts[file.Path];if(f.Roles.Count==0)Add(f,"code","low",file.FileType=="csharp"?"Sem evidência suficiente de um papel especializado":"Formato sem papel especializado");
            var roles=f.Roles.OrderByDescending(r=>Labels[r.Kind].Rank).ThenBy(r=>r.Kind,StringComparer.Ordinal).ToArray();
            var semantic=new FileSemantics(file.FileType!="csharp"?"format":sourceFiles.ContainsKey(file.Path)?f.Partial?"partial":"source-model":"unavailable",roles[0].Kind,roles,f.Types.Distinct().ToArray(),f.Members.Distinct().ToArray(),relations.Where(r=>r.From==file.Path).ToArray(),relations.Where(r=>r.To==file.Path).ToArray(),file.FileType=="csharp"?"Relações resolvidas entre fontes; bibliotecas externas, código gerado e SDKs ausentes podem limitar a análise.":null);
            result.Add(file with{Semantics=semantic,ComplexId=null});
        }
        var complexes=ComplexMap.Build(result,relations);
        foreach(var complex in complexes.Where(c=>c.Kind is "xaml" or "winforms"))
            foreach(var path in complex.Files){var index=result.FindIndex(f=>f.Path==path);var file=result[index];if(file.FileType!="csharp"||file.Semantics!.Roles.Any(r=>r.Kind=="ui"))continue;
                var roles=file.Semantics.Roles.Where(r=>r.Kind!="code").Append(new SemanticRole("ui","Interface visual",complex.Confidence,["Código associado ao conjunto "+complex.Name+" ("+complex.Kind+")"])).OrderByDescending(r=>Labels[r.Kind].Rank).ToArray();
                result[index]=file with{Semantics=file.Semantics with{PrimaryRole=roles[0].Kind,Roles=roles}};
            }
        return new(result,complexes,relations);
    }
    private static IEnumerable<UsingDirectiveSyntax> Imports(SyntaxNode node)=>node.AncestorsAndSelf().SelectMany(n=>n switch {CompilationUnitSyntax c=>c.Usings,BaseNamespaceDeclarationSyntax ns=>ns.Usings,_=>default(SyntaxList<UsingDirectiveSyntax>)});
    private static IEnumerable<UsingDirectiveSyntax> ApplicableImports(SyntaxNode node,CSharpCompilation? compilation)=>Imports(node).Concat(compilation?.SyntaxTrees.SelectMany(t=>((CompilationUnitSyntax)t.GetRoot()).Usings).Where(u=>u.GlobalKeyword.IsKind(SyntaxKind.GlobalKeyword))??[]);
    private static bool HasUsing(SyntaxNode node,string ns,CSharpCompilation? compilation=null)=>ApplicableImports(node,compilation).Any(u=>u.Alias==null&&u.Name?.ToString()==ns);
    private static IEnumerable<(string Full,string Confidence)> BaseClaims(INamedTypeSymbol? symbol,BaseTypeDeclarationSyntax type,CSharpCompilation compilation)
    {
        var seen=new HashSet<ISymbol>(SymbolEqualityComparer.Default);var claims=new HashSet<(string,string)>();
        for(var current=symbol;current!=null&&seen.Add(current);current=current.BaseType)
        {
            if(current!=symbol&&current.TypeKind!=TypeKind.Error)claims.Add((Display(current.OriginalDefinition),"high"));
            foreach(var part in current.DeclaringSyntaxReferences)if(compilation.ContainsSyntaxTree(part.SyntaxTree)&&part.GetSyntax() is BaseTypeDeclarationSyntax declaration)
            {
                var model=compilation.GetSemanticModel(part.SyntaxTree);
                foreach(var b in declaration.BaseList?.Types??default)
                {
                    var resolved=model.GetTypeInfo(b.Type).Type;
                    if(resolved?.TypeKind==TypeKind.Error&&QualifiedHint(b.Type.ToString(),b,compilation:compilation) is {} hint)claims.Add((hint,"medium"));
                    else if(resolved!=null)claims.Add((Display(resolved.OriginalDefinition),"high"));
                }
            }
        }
        return claims;
    }
    private static string? QualifiedHint(string text,SyntaxNode root,bool attribute=false,CSharpCompilation? compilation=null)
    {
        text=Clean(text);
        var alias=ApplicableImports(root,compilation).FirstOrDefault(u=>u.Alias?.Name.Identifier.Text==text);
        if(alias?.Name!=null)return Clean(alias.Name.ToString());
        if(attribute&&!text.EndsWith("Attribute"))text+="Attribute";
        if(text.Contains('.'))return text;
        var known=new Dictionary<string,string>{["Controller"]="Microsoft.AspNetCore.Mvc",["ControllerBase"]="Microsoft.AspNetCore.Mvc",["ApiControllerAttribute"]="Microsoft.AspNetCore.Mvc",["Form"]="System.Windows.Forms",["UserControl"]="System.Windows.Controls",["Window"]="System.Windows",["Application"]="System.Windows",["ContentPage"]="Microsoft.Maui.Controls",["ComponentBase"]="Microsoft.AspNetCore.Components",["DbContext"]="Microsoft.EntityFrameworkCore",["BackgroundService"]="Microsoft.Extensions.Hosting",["IHostedService"]="Microsoft.Extensions.Hosting",["HttpClient"]="System.Net.Http",["Stream"]="System.IO",["IDbConnection"]="System.Data",["SqlConnection"]="Microsoft.Data.SqlClient"};
        var name=text.Split('<')[0];if(known.TryGetValue(name,out var ns)&&HasUsing(root,ns,compilation))return ns+"."+text;
        return null;
    }
}
