import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

// static final CompletableFuture<String> F = CompletableFuture.supplyAsync(Ini::early); static final Object LATE = new Object();
// static String early() { return LATE == null ? "null" : "set"; }   run() gives F.get(): "set" on the JDK, whose other
// thread waits for the end of the initializer.
const CLASS=`yv66vgAAAEUAUgoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEAA0luaQEABExBVEUBABJMamF2YS9sYW5nL09iamVjdDsI
AA4BAARudWxsCAAQAQADc2V0CQAIABIMABMAFAEAAUYBAChMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7CgAWABcHABgMABkAGgEAJmphdmEvdXRpbC9jb25j
dXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlAQADZ2V0AQAUKClMamF2YS9sYW5nL09iamVjdDsHABwBABBqYXZhL2xhbmcvU3RyaW5nCQAeAB8HACAMACEAIgEAEGphdmEvbGFuZy9TeXN0
ZW0BAANvdXQBABVMamF2YS9pby9QcmludFN0cmVhbTsKAAgAJAwAJQAmAQADcnVuAQAUKClMamF2YS9sYW5nL1N0cmluZzsKACgAKQcAKgwAKwAsAQATamF2YS9pby9QcmludFN0cmVh
bQEAB3ByaW50bG4BABUoTGphdmEvbGFuZy9TdHJpbmc7KVYSAAAALgwAGQAvAQAfKClMamF2YS91dGlsL2Z1bmN0aW9uL1N1cHBsaWVyOwoAFgAxDAAyADMBAAtzdXBwbHlBc3luYwEA
RyhMamF2YS91dGlsL2Z1bmN0aW9uL1N1cHBsaWVyOylMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7AQAJU2lnbmF0dXJlAQA8TGphdmEvdXRpbC9jb25jdXJy
ZW50L0NvbXBsZXRhYmxlRnV0dXJlPExqYXZhL2xhbmcvU3RyaW5nOz47AQAEQ29kZQEABWVhcmx5AQANU3RhY2tNYXBUYWJsZQEACkV4Y2VwdGlvbnMHADsBABNqYXZhL2xhbmcvRXhj
ZXB0aW9uAQAEbWFpbgEAFihbTGphdmEvbGFuZy9TdHJpbmc7KVYBAAg8Y2xpbml0PgEAEEJvb3RzdHJhcE1ldGhvZHMQABoPBgBCCgAIAEMMADcAJhAAJg8GAEYKAEcASAcASQwASgBL
AQAiamF2YS9sYW5nL2ludm9rZS9MYW1iZGFNZXRhZmFjdG9yeQEAC21ldGFmYWN0b3J5AQDMKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcv
U3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGU7TGphdmEvbGFu
Zy9pbnZva2UvTWV0aG9kVHlwZTspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7AQAMSW5uZXJDbGFzc2VzBwBOAQAlamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1
cAcAUAEAHmphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcwEABkxvb2t1cAAhAAgAAgAAAAIAGAATABQAAQA0AAAAAgA1ABgACwAMAAAABQABAAUABgABADYAAAARAAEAAQAAAAUq
twABsQAAAAAACAA3ACYAAQA2AAAAJwABAAAAAAAOsgAHxwAIEg2nAAUSD7AAAAABADgAAAAHAAILQQcAGwAJACUAJgACADYAAAAWAAEAAAAAAAqyABG2ABXAABuwAAAAAAA5AAAABAAB
ADoACQA8AD0AAgA2AAAAFgACAAEAAAAKsgAduAAjtgAnsQAAAAAAOQAAAAQAAQA6AAgAPgAGAAEANgAAACIAAgAAAAAAFroALQAAuAAwswARuwACWbcAAbMAB7EAAAAAAAIAPwAAAAwA
AQBFAAMAQABBAEQATAAAAAoAAQBNAE8AUQAZ`;

test("a task started in a class initializer waits for the end of it",()=>{
    const env=vm.createContext({console:{...console,warn(){}},TextEncoder,TextDecoder,URL,atob,btoa,performance,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,crypto});
    env.self=env.window=env;
    for(const n of ["translator","bridge"])vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+n+".js",import.meta.url),"utf8"),env);
    const rt=env.EaglerJvmTranslator.getSharedRuntime();
    env.b=Uint8Array.from(atob(CLASS.replace(/\s/g,"")),c=>c.charCodeAt(0));
    rt.defineClass(env.EaglerJvmTranslator.parseClass(vm.runInContext("new Uint8Array(b)",env)));
    assert.equal(String(rt.invokeStatic("Ini","run","()Ljava/lang/String;",[])),"set");
});

test("who calls a method of its own class: by a call or as a method reference",()=>{
    const env=vm.createContext({console,TextEncoder,TextDecoder,URL,atob,btoa,performance,setTimeout,clearTimeout});
    env.self=env.window=env;
    const src=readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8");
    vm.runInContext(src.replace("function callsOwn(","globalThis.callsOwn=callsOwn; function callsOwn("),env);
    env.b=Uint8Array.from(atob(CLASS.replace(/\s/g,"")),c=>c.charCodeAt(0));
    const c=env.EaglerJvmTranslator.parseClass(vm.runInContext("new Uint8Array(b)",env)),early="early()Ljava/lang/String;",run="run()Ljava/lang/String;";
    const callers=key=>c.methods.filter(m=>env.callsOwn(c.cp,m,"Ini",key)).map(m=>m.name).join();
    assert.equal(callers(early),"<clinit>");
    assert.equal(callers(run),"main");
});
