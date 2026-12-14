// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
using Microsoft.CodeAnalysis;
namespace Vexflow.Engine;
public sealed record SourceDiagnostic(string File,int Line,int Column,string Severity,string Code,string Message,string Source);
public static class SourceDiagnostics
{
    public static SourceDiagnostic[] Read(SourceFile file)=>file.Tree.GetDiagnostics()
        .Where(d=>d.Severity is DiagnosticSeverity.Error or DiagnosticSeverity.Warning)
        .Select(d=>{var p=d.Location.GetLineSpan().StartLinePosition;return new SourceDiagnostic(file.Relative,p.Line+1,p.Character+1,d.Severity==DiagnosticSeverity.Warning?"warning":"error",d.Id,d.GetMessage(),"syntax");}).ToArray();
}
