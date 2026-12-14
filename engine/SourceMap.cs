// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using System.Security.Cryptography;
using System.Text;

namespace Vexflow.Engine;

public sealed record MapNode(string Id, string Name, string Kind, string File, int Line, int EndLine, int Lines, string? Parent, string Signature, bool Traceable, string? TypeName = null);
public sealed record SourceFile(string Path, string Relative, string Text, SyntaxTree Tree, List<MapNode> Nodes);

public static class SourceMap
{
    public static readonly HashSet<string> Excluded = ProjectInventory.Excluded;
    public static IEnumerable<string> Files(string root,string? excludedRoot=null)
    {
        var inventory=ProjectInventory.Discover(root,excludedRoot);
        // Execution copies must never silently omit unreadable source or resources.
        var failure=inventory.Issues.FirstOrDefault(i=>i.Code is "VEXFLOW_DIRECTORY_READ" or "VEXFLOW_ENTRY_READ");
        if(failure!=null)throw new IOException(failure.Path+": "+failure.Message);
        return inventory.Paths;
    }
    public static string Id(string file, SyntaxNode node) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(file.Replace('\\','/') + ":" + node.SpanStart + ":" + node.RawKind)))[..20].ToLowerInvariant();
    public static string Name(SyntaxNode n) => n switch
    {
        BaseTypeDeclarationSyntax x => x.Identifier.Text,
        MethodDeclarationSyntax x => x.Identifier.Text + "(" + string.Join(", ", x.ParameterList.Parameters.Select(p => p.Type?.ToString() ?? "var")) + ")",
        ConstructorDeclarationSyntax x => x.Identifier.Text + "(" + string.Join(", ", x.ParameterList.Parameters.Select(p => p.Type?.ToString())) + ")",
        DestructorDeclarationSyntax x => "~" + x.Identifier.Text + "()",
        LocalFunctionStatementSyntax x => x.Identifier.Text + "()",
        PropertyDeclarationSyntax x => x.Identifier.Text,
        AccessorDeclarationSyntax x => x.Keyword.Text + " " + ((x.Parent?.Parent as PropertyDeclarationSyntax)?.Identifier.Text ?? "this[]"),
        OperatorDeclarationSyntax x => "operator " + x.OperatorToken.Text,
        ConversionOperatorDeclarationSyntax x => x.ImplicitOrExplicitKeyword.Text + " " + x.Type,
        _ => "Main · top-level"
    };
    public static string Kind(SyntaxNode n) => n switch
    {
        ClassDeclarationSyntax => "class", InterfaceDeclarationSyntax => "interface", StructDeclarationSyntax => "struct", RecordDeclarationSyntax r when r.IsKind(SyntaxKind.RecordStructDeclaration) => "struct", RecordDeclarationSyntax => "record", EnumDeclarationSyntax => "enum",
        ConstructorDeclarationSyntax => "constructor", PropertyDeclarationSyntax => "property", AccessorDeclarationSyntax => "accessor", _ => "method"
    };
    public static bool HasBody(SyntaxNode n) => n switch
    {
        BaseMethodDeclarationSyntax m => m.Body != null || m.ExpressionBody != null,
        LocalFunctionStatementSyntax m => m.Body != null || m.ExpressionBody != null,
        AccessorDeclarationSyntax m => m.Body != null || m.ExpressionBody != null,
        PropertyDeclarationSyntax m => m.ExpressionBody != null,
        GlobalStatementSyntax => true, _ => false
    };
    public static bool Traceable(SyntaxNode n) => HasBody(n) && !n.DescendantNodes(child => child==n || child is not LocalFunctionStatementSyntax && child is not AnonymousFunctionExpressionSyntax).OfType<YieldStatementSyntax>().Any();
    public static string? TypeName(SyntaxNode n)
    {
        if(n is not BaseTypeDeclarationSyntax type)return null;
        var parts=n.Ancestors().Reverse().Select(x=>x switch{BaseNamespaceDeclarationSyntax ns=>ns.Name.ToString(),BaseTypeDeclarationSyntax t=>t.Identifier.Text,_=>null}).Where(x=>x!=null);
        return string.Join(".",parts.Append(type.Identifier.Text));
    }
    public static bool IsSymbol(SyntaxNode n) => n is BaseTypeDeclarationSyntax or BaseMethodDeclarationSyntax or LocalFunctionStatementSyntax or PropertyDeclarationSyntax or AccessorDeclarationSyntax;
    public static SourceFile Read(string root, string file, string[]? constants = null, string? sourceText = null)
    {
        var relative = ProjectInventory.Relative(root,file);
        var text = sourceText ?? System.IO.File.ReadAllText(file);
        var tree = CSharpSyntaxTree.ParseText(text, new CSharpParseOptions(LanguageVersion.Preview,preprocessorSymbols:constants??[]), path: file);
        var syntax = tree.GetRoot(); var nodes = new List<MapNode>();
        foreach (var n in syntax.DescendantNodes().Where(IsSymbol))
        {
            var loc = n.GetLocation().GetLineSpan(); var parent = n.Ancestors().FirstOrDefault(IsSymbol);
            var signature = n.ToString().Split('{')[0].Split("=>")[0].Trim();
            nodes.Add(new(Id(relative,n), Name(n), Kind(n), relative, loc.StartLinePosition.Line + 1, loc.EndLinePosition.Line + 1,
                Math.Max(1,loc.EndLinePosition.Line-loc.StartLinePosition.Line+1), parent != null ? Id(relative,parent) : "file:"+relative,
                signature.Length > 220 ? signature[..220] : signature, Traceable(n), TypeName(n)));
        }
        var globals = syntax.ChildNodes().OfType<GlobalStatementSyntax>().ToArray();
        if (globals.Length > 0)
        {
            var first = globals[0]; var last = globals[^1]; var start = first.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
            var end = last.GetLocation().GetLineSpan().EndLinePosition.Line + 1;
            nodes.Add(new(Id(relative,first),"Main · top-level","method",relative,start,end,Math.Max(1,end-start+1),"file:"+relative,"Top-level statements",true));
        }
        return new(file,relative,text,tree,nodes);
    }
}

public sealed class Instrumenter(string relative, string originalFile, Dictionary<string,string>? targets = null, SemanticModel? semanticModel = null) : CSharpSyntaxRewriter
{
    private static readonly string Flow = "global::Vexflow.Instrumentation.Flow";
    private static string Q(string s) => System.Text.Json.JsonSerializer.Serialize(s);
    private string PayloadArguments(SyntaxNode original)
    {
        // Read already-bound parameter variables inside the method body. Never repeat
        // a call-site expression, box a ref-like value, or read an unassigned out value.
        var symbol=semanticModel?.GetDeclaredSymbol(original) as IMethodSymbol;
        if(symbol==null || symbol.Parameters.Length==0)return "";
        var safe=symbol.Parameters.Where(p=>p.RefKind==RefKind.None &&
            p.Type.TypeKind!=TypeKind.TypeParameter && p.Type.TypeKind!=TypeKind.Error &&
            !p.Type.IsRefLikeType && (p.Type.IsReferenceType || p.Type.TypeKind==TypeKind.Dynamic)).Take(8).ToArray();
        if(safe.Length==0)return "";
        return ", "+Flow+".Capture("+(symbol.Parameters.Length-safe.Length)+", "+
            string.Join(", ",safe.Select(p=>"(object)@"+p.Name+"!"))+")";
    }
    private BlockSyntax Wrap(SyntaxNode original, BlockSyntax body)
    {
        if (!SourceMap.Traceable(original)) return body;
        var id = SourceMap.Id(relative,original);
        var type=original.Ancestors().OfType<BaseTypeDeclarationSyntax>().FirstOrDefault();
        var instance=type is ClassDeclarationSyntax || (type is RecordDeclarationSyntax record && !record.IsKind(SyntaxKind.RecordStructDeclaration));
        if(original.AncestorsAndSelf().Any(n=>n switch {BaseMethodDeclarationSyntax m=>m.Modifiers.Any(SyntaxKind.StaticKeyword),PropertyDeclarationSyntax p=>p.Modifiers.Any(SyntaxKind.StaticKeyword),LocalFunctionStatementSyntax l=>l.Modifiers.Any(SyntaxKind.StaticKeyword),_=>false}))instance=false;
        if(original is GlobalStatementSyntax)instance=false;
        // Each original statement keeps its source coordinates through #line directives.
        var mapped = new StringBuilder();
        foreach (var statement in body.Statements)
        {
            var line = original.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
            // Rewritten child spans can lose coordinates. Use the corresponding original statement.
            var originalBody = original switch { BaseMethodDeclarationSyntax m => m.Body, LocalFunctionStatementSyntax l => l.Body, AccessorDeclarationSyntax a => a.Body, _ => null };
            var index = body.Statements.IndexOf(statement);
            if (originalBody != null && index < originalBody.Statements.Count) line = originalBody.Statements[index].GetLocation().GetLineSpan().StartLinePosition.Line + 1;
            if(original is GlobalStatementSyntax && original.Parent is CompilationUnitSyntax unit)
            {
                var globals=unit.Members.OfType<GlobalStatementSyntax>().ToArray();
                if(index<globals.Length)line=globals[index].GetLocation().GetLineSpan().StartLinePosition.Line+1;
            }
            mapped.Append("\n#line ").Append(line).Append(' ').Append(Q(originalFile)).Append('\n').Append(statement.ToFullString()).Append('\n');
        }
        var code = "{\n#line hidden\nusing (var __vexflow_"+id+" = "+Flow+".Enter("+Q(id)+(instance?", this":", null")+PayloadArguments(original)+")) { try {"+mapped+"\n#line hidden\n} catch (global::System.Exception __vexflow_ex_"+id+") when ("+Flow+".Fail(__vexflow_ex_"+id+", "+Q(id)+")) { throw; } }\n#line default\n}";
        return (BlockSyntax)SyntaxFactory.ParseStatement(code,options:original.SyntaxTree.Options as CSharpParseOptions).WithTrailingTrivia(SyntaxFactory.CarriageReturnLineFeed);
    }
    private static BlockSyntax ExpressionBody(ExpressionSyntax expression, bool returnsVoid)
    {
        StatementSyntax statement = expression is ThrowExpressionSyntax t ? SyntaxFactory.ThrowStatement(t.Expression) :
            returnsVoid ? SyntaxFactory.ExpressionStatement(expression) : SyntaxFactory.ReturnStatement(expression);
        return SyntaxFactory.Block(statement.NormalizeWhitespace());
    }
    private bool Void(TypeSyntax type, SyntaxTokenList modifiers)
    {
        var symbol=semanticModel?.GetTypeInfo(type).Type;
        return symbol?.SpecialType==SpecialType.System_Void || type.ToString()=="void" ||
            (modifiers.Any(SyntaxKind.AsyncKeyword) && (symbol is INamedTypeSymbol named && named.Arity==0 && named.Name is "Task" or "ValueTask" ||
            type.ToString() is "Task" or "ValueTask" or "System.Threading.Tasks.Task" or "System.Threading.Tasks.ValueTask"));
    }
    // LINQ providers inspect expression trees as data. Inserting a Created/External call
    // can silently change their meaning even when compilation still succeeds.
    private bool PreserveLambda(AnonymousFunctionExpressionSyntax node)
    {
        var converted=semanticModel?.GetTypeInfo(node).ConvertedType;
        return converted == null || converted.TypeKind==TypeKind.Error ||
            converted is INamedTypeSymbol named && named.Name=="Expression" && named.ContainingNamespace.ToDisplayString()=="System.Linq.Expressions";
    }
    public override SyntaxNode? VisitSimpleLambdaExpression(SimpleLambdaExpressionSyntax n) => PreserveLambda(n)?n:base.VisitSimpleLambdaExpression(n);
    public override SyntaxNode? VisitParenthesizedLambdaExpression(ParenthesizedLambdaExpressionSyntax n) => PreserveLambda(n)?n:base.VisitParenthesizedLambdaExpression(n);
    public override SyntaxNode? VisitAnonymousMethodExpression(AnonymousMethodExpressionSyntax n) => PreserveLambda(n)?n:base.VisitAnonymousMethodExpression(n);
    public override SyntaxNode? VisitInvocationExpression(InvocationExpressionSyntax n)
    {
        var visited=(InvocationExpressionSyntax)base.VisitInvocationExpression(n)!;
        if(n.Expression is MemberBindingExpressionSyntax || semanticModel?.GetSymbolInfo(n).Symbol is not IMethodSymbol method)return visited;
        var service=method.ContainingType.ToDisplayString();
        var input=service=="System.Console"&&method.Name=="ReadLine"&&method.Parameters.Length==0;
        if(!input&&(service is not "System.Net.Http.HttpClient" and not "System.Net.Http.HttpMessageInvoker"))return visited;
        if(!input&&(method.ReturnType is not INamedTypeSymbol result || result.Name!="Task" || result.ContainingNamespace.ToDisplayString()!="System.Threading.Tasks"))return visited;
        var owner=n.Ancestors().FirstOrDefault(x=>SourceMap.IsSymbol(x)&&SourceMap.Traceable(x));
        owner??=n.Ancestors().OfType<CompilationUnitSyntax>().FirstOrDefault()?.Members.OfType<GlobalStatementSyntax>().FirstOrDefault();
        if(owner==null)return visited;
        if(input)return SyntaxFactory.InvocationExpression(SyntaxFactory.ParseExpression(Flow+".ReadInput"),SyntaxFactory.ArgumentList(SyntaxFactory.SeparatedList(new[]{SyntaxFactory.Argument(visited.WithoutTrivia()),SyntaxFactory.Argument(SyntaxFactory.ParseExpression(Q(SourceMap.Id(relative,owner))))}))).WithTriviaFrom(n);
        var args=new[]{SyntaxFactory.Argument(visited.WithoutTrivia()),SyntaxFactory.Argument(SyntaxFactory.ParseExpression(Q(SourceMap.Id(relative,owner)))),SyntaxFactory.Argument(SyntaxFactory.ParseExpression(Q(service))),SyntaxFactory.Argument(SyntaxFactory.ParseExpression(Q(method.Name)))};
        return SyntaxFactory.InvocationExpression(SyntaxFactory.ParseExpression(Flow+".External"),SyntaxFactory.ArgumentList(SyntaxFactory.SeparatedList(args))).WithTriviaFrom(n);
    }
    public override SyntaxNode? VisitObjectCreationExpression(ObjectCreationExpressionSyntax n)
    {
        var v=(ObjectCreationExpressionSyntax)base.VisitObjectCreationExpression(n)!;
        if(semanticModel?.GetTypeInfo(n).Type is { } type && type.TypeKind!=TypeKind.Class && type.TypeKind!=TypeKind.Error)return v;
        var name=n.Type.ToString();var shortName=name.Split('<')[0].Split('.').Last();
        if(targets == null || (!targets.TryGetValue(name,out var id) && !targets.TryGetValue(shortName,out id)))return v;
        return SyntaxFactory.InvocationExpression(SyntaxFactory.ParseExpression(Flow+".Created"),SyntaxFactory.ArgumentList(SyntaxFactory.SeparatedList(new[]{SyntaxFactory.Argument(v.WithoutTrivia()),SyntaxFactory.Argument(SyntaxFactory.ParseExpression(Q(id)))}))).WithTriviaFrom(n);
    }
    public override SyntaxNode? VisitImplicitObjectCreationExpression(ImplicitObjectCreationExpressionSyntax n)
    {
        var v=(ImplicitObjectCreationExpressionSyntax)base.VisitImplicitObjectCreationExpression(n)!;
        if(semanticModel?.GetTypeInfo(n).Type is not INamedTypeSymbol type || type.TypeKind!=TypeKind.Class || targets==null)return v;
        var qualified=type.OriginalDefinition.ToDisplayString().Split('<')[0];
        if(!targets.TryGetValue(qualified,out var id) && !targets.TryGetValue(type.Name,out id))return v;
        var explicitNew=SyntaxFactory.ObjectCreationExpression(SyntaxFactory.ParseTypeName(type.ToDisplayString(SymbolDisplayFormat.FullyQualifiedFormat))).WithNewKeyword(SyntaxFactory.Token(SyntaxKind.NewKeyword).WithTrailingTrivia(SyntaxFactory.Space)).WithArgumentList(v.ArgumentList).WithInitializer(v.Initializer);
        return SyntaxFactory.InvocationExpression(SyntaxFactory.ParseExpression(Flow+".Created"),SyntaxFactory.ArgumentList(SyntaxFactory.SeparatedList(new[]{SyntaxFactory.Argument(explicitNew),SyntaxFactory.Argument(SyntaxFactory.ParseExpression(Q(id)))}))).WithTriviaFrom(n);
    }
    public override SyntaxNode? VisitMethodDeclaration(MethodDeclarationSyntax n)
    {
        var visited = (MethodDeclarationSyntax)base.VisitMethodDeclaration(n)!;
        if (!SourceMap.Traceable(n)) return visited;
        var body = visited.Body ?? ExpressionBody(visited.ExpressionBody!.Expression,Void(n.ReturnType,n.Modifiers));
        return visited.WithBody(Wrap(n,body)).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitConstructorDeclaration(ConstructorDeclarationSyntax n)
    {
        var v = (ConstructorDeclarationSyntax)base.VisitConstructorDeclaration(n)!;
        return !SourceMap.Traceable(n) ? v : v.WithBody(Wrap(n,v.Body??ExpressionBody(v.ExpressionBody!.Expression,true))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitDestructorDeclaration(DestructorDeclarationSyntax n)
    {
        var v = (DestructorDeclarationSyntax)base.VisitDestructorDeclaration(n)!;
        return !SourceMap.Traceable(n) ? v : v.WithBody(Wrap(n,v.Body??ExpressionBody(v.ExpressionBody!.Expression,true))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitLocalFunctionStatement(LocalFunctionStatementSyntax n)
    {
        var v = (LocalFunctionStatementSyntax)base.VisitLocalFunctionStatement(n)!;
        return !SourceMap.Traceable(n) ? v : v.WithBody(Wrap(n,v.Body??ExpressionBody(v.ExpressionBody!.Expression,Void(n.ReturnType,n.Modifiers)))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitAccessorDeclaration(AccessorDeclarationSyntax n)
    {
        var v = (AccessorDeclarationSyntax)base.VisitAccessorDeclaration(n)!;
        return !SourceMap.Traceable(n) ? v : v.WithBody(Wrap(n,v.Body??ExpressionBody(v.ExpressionBody!.Expression,n.Keyword.Text!="get"))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitPropertyDeclaration(PropertyDeclarationSyntax n)
    {
        var v = (PropertyDeclarationSyntax)base.VisitPropertyDeclaration(n)!;
        if (v.ExpressionBody == null) return v;
        var getter = SyntaxFactory.AccessorDeclaration(SyntaxKind.GetAccessorDeclaration).WithBody(Wrap(n,ExpressionBody(v.ExpressionBody.Expression,false)));
        return v.WithAccessorList(SyntaxFactory.AccessorList(SyntaxFactory.SingletonList(getter))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitOperatorDeclaration(OperatorDeclarationSyntax n)
    {
        var v = (OperatorDeclarationSyntax)base.VisitOperatorDeclaration(n)!;
        return !SourceMap.Traceable(n) ? v : v.WithBody(Wrap(n,v.Body??ExpressionBody(v.ExpressionBody!.Expression,false))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public override SyntaxNode? VisitConversionOperatorDeclaration(ConversionOperatorDeclarationSyntax n)
    {
        var v = (ConversionOperatorDeclarationSyntax)base.VisitConversionOperatorDeclaration(n)!;
        return !SourceMap.Traceable(n) ? v : v.WithBody(Wrap(n,v.Body??ExpressionBody(v.ExpressionBody!.Expression,false))).WithExpressionBody(null).WithSemicolonToken(default);
    }
    public CompilationUnitSyntax Rewrite(CompilationUnitSyntax root)
    {
        var result = (CompilationUnitSyntax)Visit(root)!;
        var globals = root.Members.OfType<GlobalStatementSyntax>().ToArray();
        if (globals.Length > 0)
        {
            var statements=result.Members.OfType<GlobalStatementSyntax>().Select(x=>x.Statement).ToArray();
            var block=Wrap(globals[0],SyntaxFactory.Block(statements));
            // Leading directives/comments are already carried by the first statement.
            // Duplicating them around the wrapper can unbalance #if/#else/#endif.
            var top=SyntaxFactory.GlobalStatement(block);
            result=result.WithMembers(SyntaxFactory.List(new[]{(MemberDeclarationSyntax)top}.Concat(result.Members.Where(x=>x is not GlobalStatementSyntax))));
        }
        return result;
    }
}
