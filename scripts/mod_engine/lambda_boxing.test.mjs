// A lambda for a primitive functional interface that the game calls through the generic one: fastutil's
// Function.apply(Object) asks for get(Object), which Float2FloatFunction answers by unboxing, get(float) and boxing.
// The lambda's own function in its place gave a bare number, a Double to the game (Player Animation Library's easings).
import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import test from "node:test"; import vm from "node:vm";
const context=vm.createContext({console:{log(){},info(){},warn(){},error(){},debug(){}},TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,atob,btoa,URL,queueMicrotask,crypto:globalThis.crypto});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8"),context);

const ANY="lib/Function",F2F="lib/FloatFunction",OO="(Ljava/lang/Object;)Ljava/lang/Object;",FF="(F)F";
const S=[ANY,F2F,"java/lang/Object","get",OO,FF],ABSTRACT=0x401,INTERFACE=0x601;
const table={strings:S,allocs:[],classes:[
    [0,2,INTERFACE,0,[],[3,4,ABSTRACT,3],[]],
    [1,2,INTERFACE,0,[0],[3,5,ABSTRACT,3, 3,4,1,3],[]]]};
const rt=context.EaglerJvmTranslator.createRuntime({engine:{table,keepStandIns:true}}),imports={};
const boxed=[];
rt._engine.install(imports);
// Slots count through the methods of one shape: of (Object)Object the game's own are Function's and FloatFunction's.
rt._engine.attach({x_thread:()=>({}),x_boxD:v=>({box:"Double",v}),x_boxF:v=>({box:"Float",v}),
    x_string:v=>v,x_peerClass:()=>({}),x_peerItf(){},x_peerAdd(){},x_peer:v=>({peer:v}),
    t_L_L_0(slot,{peer}){boxed.push(slot);return imports.webeng.box(-5,peer.__jsCallable(.5));}});
const lambda=(iface,desc,fn)=>({__cls:iface,__interfaces:[iface],__jsCallable:fn,__samMethodMap:{["get"+desc]:true,get:true,__samArity:1}});
const GET=0;

test("the default that boxes runs for a lambda of the primitive kind",()=>{
    const r=imports.webeng.r_L_L(GET,lambda(F2F,FF,x=>x*x),{});
    assert.equal(r.box,"Float");
    assert.equal(r.v,.25);
    assert.equal(boxed.length,1);
});
test("a lambda of the generic interface is called directly",()=>{
    const key={};
    assert.equal(imports.webeng.r_L_L(GET,lambda(ANY,OO,x=>x===key?"yes":"no"),key),"yes");
    assert.equal(boxed.length,1);
});
