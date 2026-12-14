// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using System.Text;
using System.Text.Json;

namespace Vexflow.Engine;

public sealed record FileType(string Label,string Category,string Language,bool Binary=false);
public sealed record ProjectMembership(string Project,string ItemType, [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? DependentUpon=null);
public sealed record ProjectFile
{
    public required string Id {get;init;}
    public required string Name {get;init;}
    public required string Path {get;init;}
    public string FileType {get;init;}="declared";
    public string DisplayType {get;init;}="Arquivo declarado no projeto";
    public string Category {get;init;}="resource";
    public string Language {get;init;}="plaintext";
    public string Origin {get;init;}="filesystem";
    public ProjectMembership[] Projects {get;init;}=[];
    public long SizeBytes {get;init;}
    public bool IsText {get;init;}
    public bool Generated {get;init;}
    public string Source {get;init;}="";
    public int? Lines {get;init;}
    public string PreviewStatus {get;init;}="binary";
    public string? TextEncoding {get;init;}
    public string? Notice {get;init;}
    public string[] Defines {get;init;}=[];
    public object? Metrics {get;init;}
    public FileSemantics? Semantics {get;init;}
    public string? ComplexId {get;init;}
}

public static class ProjectFiles
{
    public const int MaxTextBytes=2*1024*1024,MaxPreviewChars=64*1024;
    private static readonly JsonElement Catalog=ReadCatalog();
    private static JsonElement ReadCatalog(){using var stream=typeof(ProjectFiles).Assembly.GetManifestResourceStream("Vexflow.Engine.FileTypes.json")!;using var json=JsonDocument.Parse(stream);return json.RootElement.Clone();}
    public static string? TypeFor(string file)
    {
        var name=System.IO.Path.GetFileName(file);
        foreach(var entry in Catalog.GetProperty("names").EnumerateObject())if(string.Equals(entry.Name,name,StringComparison.OrdinalIgnoreCase))return entry.Value.GetString();
        var extension=System.IO.Path.GetExtension(file).ToLowerInvariant();return Catalog.GetProperty("extensions").TryGetProperty(extension,out var type)?type.GetString():null;
    }
    public static FileType Describe(string type)=>JsonSerializer.Deserialize<FileType>(Catalog.GetProperty("types").GetProperty(type),new JsonSerializerOptions{PropertyNameCaseInsensitive=true})!;
    public static ProjectFile Metadata(string root,string file,ProjectMembership[]? projects=null)
    {
        var relative=ProjectInventory.Relative(root,file);var type=TypeFor(file)??"declared";var description=Describe(type);
        return new(){Id="file:"+relative,Name=System.IO.Path.GetFileName(file),Path=relative,FileType=type,DisplayType=description.Label,Category=description.Category,Language=description.Language,SizeBytes=new FileInfo(file).Length,Projects=projects??[],Origin=projects?.Length>0?"filesystem+msbuild":"filesystem",Generated=relative.EndsWith(".Designer.cs",StringComparison.OrdinalIgnoreCase),IsText=!description.Binary};
    }
    public static ProjectFile WithText(ProjectFile metadata,string text,string encoding="utf-8",bool truncated=false)
    {
        var preview=text.Length>MaxPreviewChars?text[..MaxPreviewChars]:text;
        return metadata with {IsText=true,Source=preview,Lines=truncated?null:text.Count(c=>c=='\n')+1,TextEncoding=encoding,PreviewStatus=truncated||preview.Length<text.Length?"truncated":"complete",Notice=truncated?"Arquivo grande: prévia limitada; abra no editor para acessar o conteúdo completo.":preview.Length<text.Length?"Prévia limitada; abra no editor para acessar o conteúdo completo.":null};
    }
    public static ProjectFile Read(string root,string file,ProjectMembership[]? projects=null,string? draft=null)
    {
        var metadata=Metadata(root,file,projects);if(!metadata.IsText)return metadata;
        if(draft!=null)return WithText(metadata,draft);
        using var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
        var limit=metadata.SizeBytes>MaxTextBytes?MaxPreviewChars*4:MaxTextBytes;
        var bytes=new byte[(int)Math.Min(metadata.SizeBytes,limit)];var count=0;
        while(count<bytes.Length){var n=stream.Read(bytes,count,bytes.Length-count);if(n==0)break;count+=n;}
        var incomplete=stream.ReadByte()!=-1;
        try
        {
            Encoding encoding=new UTF8Encoding(false,true);var offset=0;
            if(count>=4&&bytes[0]==0xff&&bytes[1]==0xfe&&bytes[2]==0&&bytes[3]==0){encoding=new UTF32Encoding(false,true,true);offset=4;}
            else if(count>=4&&bytes[0]==0&&bytes[1]==0&&bytes[2]==0xfe&&bytes[3]==0xff){encoding=new UTF32Encoding(true,true,true);offset=4;}
            else if(count>=2&&bytes[0]==0xff&&bytes[1]==0xfe){encoding=new UnicodeEncoding(false,true,true);offset=2;}
            else if(count>=2&&bytes[0]==0xfe&&bytes[1]==0xff){encoding=new UnicodeEncoding(true,true,true);offset=2;}
            else if(count>=3&&bytes[0]==0xef&&bytes[1]==0xbb&&bytes[2]==0xbf)offset=3;
            // Decoder leaves an incomplete final UTF-8/UTF-16 sequence buffered.
            var chars=new char[encoding.GetMaxCharCount(count-offset)];var length=encoding.GetDecoder().GetChars(bytes,offset,count-offset,chars,0,!incomplete);var text=new string(chars,0,length);
            if(text.Any(c=>c=='\0'||char.IsControl(c)&&c is not '\r' and not '\n' and not '\t' and not '\f'))return metadata with{IsText=false,PreviewStatus="binary",Notice="Conteúdo binário ou codificação de texto não reconhecida."};
            return WithText(metadata,text,encoding.WebName,incomplete);
        }
        catch(DecoderFallbackException){return metadata with{IsText=false,PreviewStatus="binary",Notice="Conteúdo binário ou codificação de texto não reconhecida."};}
    }
}
