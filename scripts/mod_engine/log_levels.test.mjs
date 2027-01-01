// log4j's Logger.log(level, ...) must print like the method named after the level: Simple Voice Chat logs nothing else.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const lines=[],logger={};
for(const k of ["log","info","warn","error","debug"])logger[k]=(...a)=>lines.push([k,a.join(" ")]);
const context=vm.createContext({console:logger,TextEncoder,TextDecoder,URL,performance,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,atob,btoa});
context.window=context.self=context;
for(const f of ["translator","bridge"])
    vm.runInContext(readFileSync(new URL(`../../target_teavm_263/wasm-gc/minecraft-web-jvm-${f}.js`,import.meta.url),"utf8"),context);
const r=context.EaglerJvmTranslator.getSharedRuntime?.()||context.EaglerJvmTranslator.createRuntime();
const L="org/apache/logging/log4j/",logged=(level,desc,args)=>{
    const log=r.invokeStatic(L+"LogManager","getLogger",`(Ljava/lang/String;)L${L}Logger;`,["voice"]);
    lines.length=0;
    r.invokeInterface(log,L+"Logger","log",`(L${L}Level;${desc})V`,[r.getStatic(L+"Level",level,`L${L}Level;`),...args]);
    return lines.map(([k,s])=>k+" "+s);
};

test("log(level, text, arguments) prints at that level",()=>{
    const args=r._newObjectArray("java/lang/Object",1);(args._arr||args)[0]="world";
    const text="Ljava/lang/String;[Ljava/lang/Object;";
    assert.deepEqual(logged("INFO",text,["hello {}",args]),["info [mod:voice] hello world"]);
    assert.deepEqual(logged("WARN",text,["hello {}",args]),["warn [mod:voice] hello world"]);
    assert.deepEqual(logged("FATAL",text,["hello {}",args]),["error [mod:voice] hello world"]);
    assert.deepEqual(logged("OFF",text,["hello {}",args]),[]);
});

test("log(level, text, exception) names the exception",()=>{
    const [line]=logged("ERROR","Ljava/lang/String;Ljava/lang/Throwable;",["failed",r.makeException("java/io/IOException","boom")]);
    assert.match(line,/^error \[mod:voice\] failed .*IOException: boom/);
});
