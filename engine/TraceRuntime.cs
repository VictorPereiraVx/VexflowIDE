// Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
// Injected only into the isolated execution copy. No external package is needed.
namespace Vexflow.Instrumentation
{
    internal static class Flow
    {
        private static readonly object Gate = typeof(global::System.AppDomain);
        private static readonly string Path = global::System.Environment.GetEnvironmentVariable("VEXFLOW_TRACE_PATH");
        private static readonly global::System.Threading.AsyncLocal<string[]> Stack = SharedStack();
        private static readonly long[] Counter = SharedCounter();
        private static readonly global::System.Threading.AsyncLocal<long[]> ObjectStack = SharedObjects();
        private static readonly global::System.Runtime.CompilerServices.ConditionalWeakTable<object,long[]> Instances = SharedInstances();
        private static global::System.Threading.AsyncLocal<long[]> SharedObjects()
        {
            lock(Gate) { var value=global::System.AppDomain.CurrentDomain.GetData("Vexflow.Flow.Objects") as global::System.Threading.AsyncLocal<long[]>;
                if(value==null){value=new global::System.Threading.AsyncLocal<long[]>();global::System.AppDomain.CurrentDomain.SetData("Vexflow.Flow.Objects",value);}return value; }
        }
        private static global::System.Runtime.CompilerServices.ConditionalWeakTable<object,long[]> SharedInstances()
        {
            lock(Gate) { var value=global::System.AppDomain.CurrentDomain.GetData("Vexflow.Flow.Instances") as global::System.Runtime.CompilerServices.ConditionalWeakTable<object,long[]>;
                if(value==null){value=new global::System.Runtime.CompilerServices.ConditionalWeakTable<object,long[]>();global::System.AppDomain.CurrentDomain.SetData("Vexflow.Flow.Instances",value);}return value; }
        }
        private static long InstanceId(object value)
        {
            if(value==null)return 0;lock(Gate)return Instances.GetValue(value,_=>new[]{++Counter[1]})[0];
        }
        private static global::System.Threading.AsyncLocal<string[]> SharedStack()
        {
            lock (Gate)
            {
                var value = global::System.AppDomain.CurrentDomain.GetData("Vexflow.Flow.Stack") as global::System.Threading.AsyncLocal<string[]>;
                if (value == null) { value = new global::System.Threading.AsyncLocal<string[]>(); global::System.AppDomain.CurrentDomain.SetData("Vexflow.Flow.Stack", value); }
                return value;
            }
        }
        private static long[] SharedCounter()
        {
            lock (Gate)
            {
                var value = global::System.AppDomain.CurrentDomain.GetData("Vexflow.Flow.Counter") as long[];
                if (value == null) { value = new long[2]; global::System.AppDomain.CurrentDomain.SetData("Vexflow.Flow.Counter", value); }
                return value;
            }
        }
        // Payload is a bounded shape measurement, never a serialization. It records
        // no argument value, field name, network URL, or user-provided collection getter.
        public sealed class Payload
        {
            internal long Bytes, Items;
            internal bool HasBytes, HasItems, Known, Partial;
            internal int Basis, ByteBasis;
            internal string Json()
            {
                var basis=(Basis&32)!=0?"dto-fields":Basis==1?"byte-array":Basis==2?"string-utf16":Basis==4?"array-items":Basis==8?"bcl-list-items":Basis==16?"bcl-dictionary-items":Basis==0?(Known?"empty":"unknown"):"mixed";
                return "{\"known\":"+(Known?"true":"false")+",\"bytes\":"+(HasBytes?Bytes.ToString(global::System.Globalization.CultureInfo.InvariantCulture):"null")+
                    ",\"items\":"+(HasItems?Items.ToString(global::System.Globalization.CultureInfo.InvariantCulture):"null")+
                    ",\"basis\":"+Quote(basis)+",\"partial\":"+(Partial?"true":"false")+
                    ",\"byteBasis\":"+Quote(ByteBasis==1?"exact":ByteBasis==2?"utf16-estimate":ByteBasis==3?"mixed":null)+"}";
            }
        }
        private sealed class IdentityComparer : global::System.Collections.Generic.IEqualityComparer<object>
        {
            public new bool Equals(object a,object b) { return global::System.Object.ReferenceEquals(a,b); }
            public int GetHashCode(object value) { return global::System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(value); }
        }
        private sealed class FieldPlan
        {
            internal global::System.Reflection.FieldInfo[] Fields;
            internal bool Partial;
        }
        private static readonly object FieldGate=new object();
        private static readonly global::System.Collections.Generic.Dictionary<global::System.Type,FieldPlan> Fields=new global::System.Collections.Generic.Dictionary<global::System.Type,FieldPlan>();
        private static FieldPlan Plan(global::System.Type type)
        {
            lock(FieldGate)
            {
                FieldPlan cached;if(Fields.TryGetValue(type,out cached))return cached;
                if(Fields.Count>=256)return null;
                // Only project assemblies instrumented by this engine are eligible.
                // Do not inspect internals of streams, tasks, BCL or third-party types.
                if(!type.IsClass || typeof(global::System.Delegate).IsAssignableFrom(type) || typeof(global::System.Collections.IEnumerable).IsAssignableFrom(type) ||
                    typeof(global::System.IO.Stream).IsAssignableFrom(type) || typeof(global::System.Threading.Tasks.Task).IsAssignableFrom(type) ||
                    type.Assembly.GetType("Vexflow.Instrumentation.Flow",false)==null)
                { Fields[type]=null;return null; }
                var list=new global::System.Collections.Generic.List<global::System.Reflection.FieldInfo>();var partial=false;
                for(var current=type;current!=null && current!=typeof(object);current=current.BaseType)
                {
                    if(current.Assembly.GetType("Vexflow.Instrumentation.Flow",false)==null){partial=true;break;}
                    foreach(var field in current.GetFields(global::System.Reflection.BindingFlags.Instance|global::System.Reflection.BindingFlags.Public|global::System.Reflection.BindingFlags.NonPublic|global::System.Reflection.BindingFlags.DeclaredOnly))
                    {
                        // Scalar values are not transport buffers. Pointer/ref-like fields
                        // are never boxed, and field values are never retained in the cache.
                        if(field.FieldType.IsValueType || field.FieldType.IsPointer || field.FieldType.IsByRef)
                        { if(!field.FieldType.IsPrimitive && !field.FieldType.IsEnum)partial=true;continue; }
                        if(list.Count>=16){partial=true;break;}list.Add(field);
                    }
                    if(list.Count>=16){partial=true;break;}
                }
                cached=new FieldPlan{Fields=list.ToArray(),Partial=partial};Fields[type]=cached;return cached;
            }
        }
        private static long Sum(long current,long amount)
        {
            // Keep JSON integers exact in the JavaScript renderer even on future runtimes.
            const long limit=9007199254740991L;return amount>limit-current?limit:current+amount;
        }
        public static Payload Capture(int skipped,params object[] values)
        {
            var result=new Payload{Partial=skipped>0};
            try
            {
                var seen=new global::System.Collections.Generic.HashSet<object>(new IdentityComparer());var fields=16;
                for(int i=0;i<values.Length && i<8;i++)Measure(values[i],0,result,seen,ref fields);
                if(values.Length>8)result.Partial=true;
            }
            catch { result.Partial=true; }
            return result;
        }
        private static void Measure(object value,int depth,Payload result,global::System.Collections.Generic.HashSet<object> seen,ref int fields)
        {
            if(value==null){result.Known=true;return;}
            if(!seen.Add(value)){result.Partial=true;return;}
            var text=value as string;
            if(text!=null){result.Known=true;result.HasBytes=true;result.Bytes=Sum(result.Bytes,(long)text.Length*2);result.Basis|=2;result.ByteBasis|=2;return;}
            var bytes=value as byte[];
            if(bytes!=null){result.Known=true;result.HasBytes=true;result.Bytes=Sum(result.Bytes,bytes.LongLength);result.Basis|=1;result.ByteBasis|=1;return;}
            var array=value as global::System.Array;
            if(array!=null){result.Known=true;result.HasItems=true;result.Items=Sum(result.Items,array.LongLength);result.Basis|=4;return;}
            var type=value.GetType();
            if(type.IsGenericType)
            {
                var definition=type.GetGenericTypeDefinition();
                if(definition==typeof(global::System.Collections.Generic.List<>) || definition==typeof(global::System.Collections.Generic.Dictionary<,>))
                {
                    result.Known=true;result.HasItems=true;result.Items=Sum(result.Items,((global::System.Collections.ICollection)value).Count);
                    result.Basis|=definition==typeof(global::System.Collections.Generic.List<>)?8:16;return;
                }
            }
            var plan=depth<2?Plan(type):null;
            if(plan==null){result.Partial=true;return;}
            result.Basis|=32;result.Known=true;result.Partial|=plan.Partial;
            foreach(var field in plan.Fields)
            {
                if(fields<=0){result.Partial=true;break;}fields--;
                try { Measure(field.GetValue(value),depth+1,result,seen,ref fields); }
                catch { result.Partial=true; }
            }
        }
        public static Scope Enter(string id, object instance = null,Payload payload=null)
        {
            var previous = Stack.Value ?? new string[0];
            var current = new string[previous.Length + 1];
            global::System.Array.Copy(previous, current, previous.Length); current[previous.Length] = id;
            var previousObjects=ObjectStack.Value??new long[0];var objects=new long[previousObjects.Length+1];global::System.Array.Copy(previousObjects,objects,previousObjects.Length);objects[previousObjects.Length]=InstanceId(instance);
            Stack.Value = current;ObjectStack.Value=objects; Emit("enter", id, null, null, current,objects[objects.Length-1],payload:payload);
            return new Scope(id, previous,previousObjects,objects[objects.Length-1]);
        }
        public static T Created<T>(T value, string targetId)
        {
            var previous = Stack.Value ?? new string[0];
            var trail = new string[previous.Length + 1];
            global::System.Array.Copy(previous, trail, previous.Length); trail[previous.Length] = targetId;
            Emit("create", targetId, value == null ? null : value.GetType().FullName, "Nova instância", trail,InstanceId(value as object));
            return value;
        }
        public static string ReadInput(string value,string id)
        {
            // Log consumption, never the input contents. EOF must not create a visitor.
            if(value!=null)Emit("input",id,null,null,Stack.Value??new string[0]);return value;
        }
        // Return the original task: identity, result, cancellation and exception propagation stay intact.
        public static global::System.Threading.Tasks.Task<T> External<T>(global::System.Threading.Tasks.Task<T> task,string id,string service,string operation)
        {
            var trail=Stack.Value??new string[0];Emit("externalEnter",id,null,null,trail,0,service,operation);
            task.ContinueWith(completed=>
            {
                // Reading Result is safe only after successful completion. Never touch
                // Exception/Result on faulted or canceled tasks, or consume a response body.
                var payload=completed.Status==global::System.Threading.Tasks.TaskStatus.RanToCompletion?Capture(0,(object)completed.Result):null;
                Emit(completed.IsFaulted?"externalException":"externalExit",id,null,completed.IsCanceled?"Cancelada":null,trail,0,service,operation,payload);
            },global::System.Threading.CancellationToken.None,global::System.Threading.Tasks.TaskContinuationOptions.ExecuteSynchronously,global::System.Threading.Tasks.TaskScheduler.Default);
            return task;
        }
        public static global::System.Threading.Tasks.Task External(global::System.Threading.Tasks.Task task,string id,string service,string operation)
        {
            ObserveExternal(task,id,service,operation);return task;
        }
        private static void ObserveExternal(global::System.Threading.Tasks.Task task,string id,string service,string operation)
        {
            var trail=Stack.Value??new string[0];Emit("externalEnter",id,null,null,trail,0,service,operation);
            task.ContinueWith(completed=>Emit(completed.IsFaulted?"externalException":"externalExit",id,null,completed.IsCanceled?"Cancelada":null,trail,0,service,operation),global::System.Threading.CancellationToken.None,global::System.Threading.Tasks.TaskContinuationOptions.ExecuteSynchronously,global::System.Threading.Tasks.TaskScheduler.Default);
        }
        // A false filter logs the exception without catching it or changing propagation.
        public static bool Fail(global::System.Exception ex, string id)
        {
            string file=null;int line=0,column=0;
            try { foreach(var frame in new global::System.Diagnostics.StackTrace(ex,true).GetFrames() ?? new global::System.Diagnostics.StackFrame[0])
                if(frame.GetFileLineNumber()>0 && !string.IsNullOrEmpty(frame.GetFileName())) { file=frame.GetFileName();line=frame.GetFileLineNumber();column=frame.GetFileColumnNumber();break; } }
            catch { }
            var objects=ObjectStack.Value;Emit("exception", id, ex.GetType().FullName, ex.Message, Stack.Value ?? new string[0],objects==null||objects.Length==0?0:objects[objects.Length-1],sourceFile:file,sourceLine:line,sourceColumn:column);
            return false;
        }
        private static string Quote(string value)
        {
            if (value == null) return "null";
            var result = new global::System.Text.StringBuilder("\"");
            foreach (char ch in value)
            {
                if (ch == '"') result.Append("\\\""); else if (ch == '\\') result.Append("\\\\");
                else if (ch == '\n') result.Append("\\n"); else if (ch == '\r') result.Append("\\r");
                else if (ch == '\t') result.Append("\\t"); else if (ch < 32) result.Append("\\u" + ((int)ch).ToString("x4")); else result.Append(ch);
            }
            return result.Append('"').ToString();
        }
        private static void Emit(string kind, string id, string type, string message, string[] stack,long objectId=0,string service=null,string operation=null,Payload payload=null,string sourceFile=null,int sourceLine=0,int sourceColumn=0)
        {
            if (string.IsNullOrEmpty(Path)) return;
            // Telemetry failures must never replace exceptions from the user's program.
            try
            {
                lock (Gate)
                {
                    var json = new global::System.Text.StringBuilder("{\"kind\":").Append(Quote(kind))
                        .Append(",\"id\":").Append(Quote(id)).Append(",\"sequence\":").Append(++Counter[0])
                        .Append(",\"time\":").Append(global::System.DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())
                        .Append(",\"thread\":").Append(global::System.Environment.CurrentManagedThreadId)
                        .Append(",\"objectId\":").Append(objectId)
                        .Append(",\"service\":").Append(Quote(service)).Append(",\"operation\":").Append(Quote(operation))
                        .Append(",\"exceptionType\":").Append(Quote(type)).Append(",\"message\":").Append(Quote(message)).Append(",\"stack\":[");
                    for (int i = 0; i < stack.Length; i++) { if (i > 0) json.Append(','); json.Append(Quote(stack[i])); }
                    json.Append(']');if(payload!=null)json.Append(",\"payload\":").Append(payload.Json());
                    if(sourceFile!=null)json.Append(",\"sourceFile\":").Append(Quote(sourceFile)).Append(",\"sourceLine\":").Append(sourceLine).Append(",\"sourceColumn\":").Append(sourceColumn);
                    global::System.IO.File.AppendAllText(Path, json.Append("}\n").ToString(), new global::System.Text.UTF8Encoding(false));
                }
            }
            catch { }
        }
        public sealed class Scope : global::System.IDisposable
        {
            private readonly string id; private readonly string[] previous;private readonly long[] previousObjects;private readonly long objectId; private bool disposed;
            internal Scope(string id, string[] previous,long[] previousObjects,long objectId) { this.id = id; this.previous = previous;this.previousObjects=previousObjects;this.objectId=objectId; }
            public void Dispose() { if (disposed) return; disposed = true; Emit("exit", id, null, null, Stack.Value ?? new string[0],objectId); Stack.Value = previous;ObjectStack.Value=previousObjects; }
        }
    }
}
