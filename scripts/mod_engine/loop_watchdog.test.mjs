// The watchdog stops a loop that waits for something that never comes. A loop that is only slow, because each pass does real
// work, has to get through: aborting it loses a mod's blocks, models or recipes.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

// The runtime's clock only moves when the code under test says so.
let now=0;
const context=vm.createContext({console:{log(){},info(){},warn(){},error(){},debug(){}},TextEncoder,TextDecoder,performance:{now:()=>now},setTimeout,clearTimeout,atob,btoa,URL,queueMicrotask});
context.window=context.self=context;
for (const name of ["translator","bridge"]) {
    vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+name+".js",import.meta.url),"utf8"),context);
}
const rt=context.EaglerJvmTranslator.createRuntime();
rt.loopBudgetMs=500;

const define=(name,interfaces,method)=>rt.defineClass({name,superName:"java/lang/Object",interfaces,accessFlags:1,fields:[],bootstrapMethods:[],annotations:[],
    cp:[null,{tag:10,owner:method.calls,name:"pass",descriptor:"()V"}],
    methods:[{...method,annotations:[],code:{bytes:Uint8Array.from(method.bytes),exceptionTable:[],maxStack:2,maxLocals:2}}]});
let made=0;
/** static int run(int n) { int i = 0; while (i < n) { Pass.pass(); i++; } return i; } */
function loop(passes,pass) {
    const name="fixture/Loop"+made,calls="fixture/Pass"+made++,start=now;
    rt.registerNativeClass(calls,{staticMethods:{"pass()V":pass}});
    define(name,[],{name:"run",descriptor:"(I)I",accessFlags:9,calls,bytes:[3,60,27,26,162,0,13,184,0,1,132,1,1,167,255,245,0,27,172]});
    const run=()=>rt.invokeStatic(name,"run","(I)I",[passes]);
    try { return {result:run(),ms:now-start,run}; }
    catch (error) { return {error,ms:now-start,run}; }
}

test("a loop whose passes each do real work outlives the budget",()=>{
    const r=loop(6000,()=>{now+=0.15;});
    assert.equal(r.error,undefined);
    assert.equal(r.result,6000);
    assert.ok(r.ms>rt.loopBudgetMs);
    // Nothing was held against it: the next call is free to take as long.
    assert.equal(r.run(),6000);
});

test("even such a loop ends some time",()=>{
    const r=loop(2147483647,()=>{now+=0.15;});
    assert.ok(r.error?.__jvmLoopBudget,String(r.error));
    assert.ok(r.ms>rt.loopBudgetMs*9 && r.ms<rt.loopBudgetMs*12,r.ms+" ms");
});

test("a loop that spins is stopped after the budget, and sooner the next time",()=>{
    const r=loop(2147483647,()=>{now+=0.001;});
    assert.ok(r.error?.__jvmLoopBudget,String(r.error));
    assert.ok(r.ms<rt.loopBudgetMs*1.5,r.ms+" ms");
    const start=now;
    assert.throws(r.run,e=>e.__jvmLoopBudget===true);
    assert.ok(now-start<150,now-start+" ms");
});

test("what a background thread does is not work of the loop that waits for it",()=>{
    rt.registerNativeClass("fixture/Tick",{staticMethods:{"pass()V"() { now+=0.01; }}});
    define("fixture/Forever",["java/lang/Runnable"],{name:"run",descriptor:"()V",accessFlags:1,calls:"fixture/Tick",bytes:[184,0,1,167,255,253]});
    rt.invokeVirtual(rt.newInstance("java/lang/Thread","(Ljava/lang/Runnable;)V",[rt.newInstance("fixture/Forever")]),"start","()V",[]);
    assert.ok(rt.hasBackgroundWork());
    const r=loop(2147483647,()=>{now+=0.001;rt.stepBackgroundThreads(0.3);});
    assert.ok(r.error?.__jvmLoopBudget,String(r.error));
    assert.ok(rt._bgSpentMs>rt.loopBudgetMs);
    assert.ok(r.ms<rt.loopBudgetMs*5,r.ms+" ms");
});
