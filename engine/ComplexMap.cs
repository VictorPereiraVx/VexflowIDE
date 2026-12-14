// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using System.Security.Cryptography;
using System.Text;
using System.Xml;
using System.Xml.Linq;
namespace Vexflow.Engine;

public static class ComplexMap
{
    public static List<CodeComplex> Build(List<ProjectFile> files,List<FileRelation> relations)
    {
        var byPath=files.ToDictionary(f=>f.Path,StringComparer.OrdinalIgnoreCase);var parent=files.ToDictionary(f=>f.Path,f=>f.Path,StringComparer.OrdinalIgnoreCase);
        var links=new List<(string A,string B,string Kind,string Evidence,string Confidence)>();
        string Find(string path){while(parent[path]!=path){parent[path]=parent[parent[path]];path=parent[path];}return path;}
        void Link(string a,string b,string kind,string evidence,string confidence){if(a==b)return;parent[Find(b)]=Find(a);links.Add((a,b,kind,evidence,confidence));relations.Add(new(a,b,"companion",kind,1,1,confidence,evidence));}
        var types=files.SelectMany(f=>(f.Semantics?.Types??[]).Select(t=>(File:f,Type:t))).ToArray();
        foreach(var group in types.Where(t=>t.Type.Partial).GroupBy(t=>t.Type.Project+"|"+t.Type.QualifiedName+"|"+t.Type.Kind))
        {
            var members=group.Select(t=>t.File.Path).Distinct().Order(StringComparer.Ordinal).ToArray();
            for(int i=1;i<members.Length;i++)Link(members[0],members[i],"partial","Partes do mesmo tipo partial: "+group.First().Type.QualifiedName,"high");
        }
        foreach(var file in files)
        {
            foreach(var membership in file.Projects.Where(p=>!string.IsNullOrWhiteSpace(p.DependentUpon)))
            {
                var dependency=membership.DependentUpon!.Replace('\\','/');if(dependency.Contains('/')||dependency is "." or "..")continue;
                var target=Path.Join(Path.GetDirectoryName(file.Path),dependency).Replace('\\','/');
                if(byPath.TryGetValue(target,out var match)&&match.Projects.Any(p=>p.Project.Equals(membership.Project,StringComparison.OrdinalIgnoreCase)))Link(match.Path,file.Path,"dependent","MSBuild DependentUpon: "+membership.Project+" · "+dependency,"high");
            }
            if(file.FileType=="xaml"&&file.PreviewStatus=="complete"&&file.IsText)
            {
                var document=Xml(file.Source);var className=document?.Root?.Attribute(XName.Get("Class","http://schemas.microsoft.com/winfx/2006/xaml"))?.Value;
                if(string.IsNullOrWhiteSpace(className))continue;
                var candidateTypes=types.Where(t=>t.Type.Partial&&t.Type.Kind=="class"&&t.Type.QualifiedName==className&&SameProject(file,t.File,files)).ToArray();
                if(candidateTypes.Select(t=>t.Type.Project).Distinct().Count()!=1)continue;
                foreach(var member in candidateTypes.Select(t=>t.File.Path).Distinct())Link(file.Path,member,"xaml","x:Class identifica "+className,"high");
            }
        }
        foreach(var resource in files.Where(f=>f.FileType=="resource-xml"&&f.Path.EndsWith(".resx",StringComparison.OrdinalIgnoreCase)))
        {
            // Only Form/UserControl-backed files qualify. A matching stem by itself is insufficient.
            var stem=resource.Path[..^5];var main=files.FirstOrDefault(f=>f.Path.Equals(stem+".cs",StringComparison.OrdinalIgnoreCase)&&f.Semantics?.Roles.Any(r=>r.Kind=="ui"&&r.Evidence.Any(e=>e.Contains("System.Windows.Forms.",StringComparison.Ordinal)))==true);
            if(main!=null&&SameProject(main,resource,files))Link(main.Path,resource.Path,"winforms","Recurso .resx junto ao formulário WinForms de mesmo nome","medium");
        }
        var result=new List<CodeComplex>();
        foreach(var group in files.GroupBy(f=>Find(f.Path)).Where(g=>g.Count()>1))
        {
            var members=group.Select(f=>f.Path).Order(StringComparer.Ordinal).ToArray();var proof=links.Where(l=>members.Contains(l.A)&&members.Contains(l.B)).ToArray();
            var kind=proof.Any(l=>l.Kind=="xaml")?"xaml":proof.Any(l=>l.Kind=="winforms")||group.Any(f=>f.Semantics?.Roles.Any(r=>r.Evidence.Any(e=>e.Contains("System.Windows.Forms.",StringComparison.Ordinal)))==true)?"winforms":proof.Any(l=>l.Kind=="partial")?"partial":"dependent";
            var main=group.OrderBy(f=>kind=="xaml"?f.FileType=="xaml"?0:1:f.FileType=="csharp"&&!f.Generated?0:1).ThenBy(f=>f.Path,StringComparer.Ordinal).First();
            var name=main.Semantics?.Types.FirstOrDefault()?.Name??Path.GetFileNameWithoutExtension(main.Path);
            var id="complex:"+Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(main.Path+"|"+kind)))[..20].ToLowerInvariant();
            var complex=new CodeComplex(id,name,kind,main.Path,members,proof.Any(l=>l.Confidence!="high")?"medium":"high",proof.Select(l=>l.Evidence).Distinct().ToArray());result.Add(complex);
            foreach(var member in group){var index=files.FindIndex(f=>f.Path==member.Path);files[index]=member with{ComplexId=id};}
        }
        return result.OrderBy(c=>c.PrimaryFile,StringComparer.Ordinal).ToList();
    }
    private static bool SameProject(ProjectFile a,ProjectFile b,List<ProjectFile> files)
    {
        var aProjects=a.Projects.Select(p=>p.Project).Distinct().ToArray();var bProjects=b.Projects.Select(p=>p.Project).Distinct().ToArray();
        if(aProjects.Length>0&&bProjects.Length>0)return aProjects.Intersect(bProjects,StringComparer.OrdinalIgnoreCase).Any();
        string Owner(ProjectFile f)=>files.Where(p=>p.FileType=="project").Select(p=>p.Path).Where(p=>{var dir=Path.GetDirectoryName(p)!.Replace('\\','/');return dir.Length==0||f.Path.StartsWith(dir+"/",StringComparison.OrdinalIgnoreCase);}).OrderByDescending(p=>p.Length).FirstOrDefault()??"";
        return Owner(a)==Owner(b);
    }
    private static XDocument? Xml(string source)
    {
        try{using var reader=XmlReader.Create(new StringReader(source),new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=ProjectFiles.MaxPreviewChars});return XDocument.Load(reader);}catch(XmlException){return null;}
    }
}
