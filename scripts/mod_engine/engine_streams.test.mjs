// Streams of the linked game given to a mod's method: saved chunks and structures come in a java.io.DataInputStream, and a
// mod that reads compound tags itself (Lithium) calls DataInput's methods on it.
import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import test from "node:test"; import vm from "node:vm";
const context=vm.createContext({console:{log(){},info(){},warn(){},error(){},debug(){}},TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,atob,btoa,URL,queueMicrotask,crypto:globalThis.crypto});
context.window=context.self=context;
for (const name of ["translator","bridge"])
    vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+name+".js",import.meta.url),"utf8"),context);
context.__minecraftEngineMode={table:{strings:[],allocs:[],classes:[]},log() {}};
const rt=context.EaglerJvmTranslator.getSharedRuntime(),imports={},memory=vm.runInContext("new Int8Array(65536)",context),BYTES={};
rt._engine.install(imports);
rt._engine.attach({x_thread:()=>({}),x_jdkClass:name=>({name}),x_is:()=>0,x_classOf:e=>e.array?BYTES:e,x_className:e=>e.name,
    x_readBytes:e=>({array:e.bytes}),x_newArray:()=>({array:[]}),x_arrayKind:()=>66,x_arrayLength:e=>e.array.length,
    x_block:()=>memory,x_save:(e,at,n)=>memory.set(e.array.slice(at,at+n))});
const stream=(name,bytes)=>imports.webeng.other(-32,{name,bytes});
const DATA="java/io/DataInput";

test("a data stream of the game is a DataInput here",()=>{
    const s=stream("java.io.DataInputStream",[10,0,2,72,105,0,0,1,0]);
    assert.equal(rt.isInstanceOf(s,DATA),true);
    assert.equal(rt.invokeInterface(s,DATA,"readByte","()B",[]),10);
    assert.equal(rt.invokeInterface(s,DATA,"readUTF","()Ljava/lang/String;",[]),"Hi");
    assert.equal(rt.invokeInterface(s,DATA,"readInt","()I",[]),256);
    assert.throws(()=>rt.invokeInterface(s,DATA,"readByte","()B",[]),e=>e.__cls==="java/io/EOFException");
});
test("other streams stay plain",()=>{
    const s=stream("java.io.FileInputStream",[7]);
    assert.equal(rt.isInstanceOf(s,DATA),false);
    assert.equal(rt.invokeVirtual(s,"read","()I",[]),7);
    assert.equal(rt.invokeVirtual(s,"read","()I",[]),-1);
});
