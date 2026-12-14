// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
namespace Vexflow.Engine;

public static class CityMetrics
{
    public static ProjectFile File(SourceFile source,ProjectMembership[]? projects=null)
    {
        var syntax=source.Tree.GetRoot();var all=syntax.DescendantNodes().ToArray();var codeLines=new HashSet<int>();
        foreach(var token in syntax.DescendantTokens())
        {
            if(token.IsKind(SyntaxKind.EndOfFileToken))continue;
            var span=token.GetLocation().GetLineSpan();for(int i=span.StartLinePosition.Line;i<=span.EndLinePosition.Line;i++)codeLines.Add(i);
        }
        var methods=all.Count(n=>n is MethodDeclarationSyntax or ConstructorDeclarationSyntax or DestructorDeclarationSyntax or OperatorDeclarationSyntax or ConversionOperatorDeclarationSyntax or LocalFunctionStatementSyntax);
        if(all.OfType<GlobalStatementSyntax>().Any())methods++;
        var attributes=all.OfType<FieldDeclarationSyntax>().Sum(n=>n.Declaration.Variables.Count)+all.OfType<EventFieldDeclarationSyntax>().Sum(n=>n.Declaration.Variables.Count)+all.Count(n=>n is PropertyDeclarationSyntax or EventDeclarationSyntax);
        var decisions=all.Count(n=>n is IfStatementSyntax or ForStatementSyntax or ForEachStatementSyntax or WhileStatementSyntax or DoStatementSyntax or CatchClauseSyntax or ConditionalExpressionSyntax or CaseSwitchLabelSyntax or SwitchExpressionArmSyntax || n is BinaryExpressionSyntax b&&(b.IsKind(SyntaxKind.LogicalAndExpression)||b.IsKind(SyntaxKind.LogicalOrExpression)||b.IsKind(SyntaxKind.CoalesceExpression)));
        var metadata=new ProjectFile {Id="file:"+source.Relative,Name=Path.GetFileName(source.Path),Path=source.Relative,FileType="csharp",DisplayType=source.Relative.EndsWith(".Designer.cs",StringComparison.OrdinalIgnoreCase)?"Código C# de designer":"Código C#",Category="code",Language="csharp",SizeBytes=System.IO.File.Exists(source.Path)?new FileInfo(source.Path).Length:0,Generated=source.Relative.EndsWith(".Designer.cs",StringComparison.OrdinalIgnoreCase),Projects=projects??[]};
        return ProjectFiles.WithText(metadata,source.Text) with {Origin=projects?.Length>0?"filesystem+msbuild":"filesystem",Defines=((CSharpParseOptions)source.Tree.Options).PreprocessorSymbolNames.ToArray(),Metrics=new {loc=codeLines.Count,physicalLines=source.Text.Split('\n').Length,methods,attributes,types=all.Count(n=>n is BaseTypeDeclarationSyntax),complexity=Math.Max(1,methods)+decisions}};
    }
}
