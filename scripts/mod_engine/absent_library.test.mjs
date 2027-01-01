// A class of a library that is not installed: mods call it and catch the error (Plasmo Voice's settings need Cloth
// Config). While a mod starts that held, but later, when the game calls a mod, the call quietly gave null.
import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import test from "node:test"; import vm from "node:vm";
const context=vm.createContext({console:{log(){},info(){},warn(){},error(){},debug(){}},TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,atob,btoa,URL,queueMicrotask,crypto:globalThis.crypto});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8"),context);
const LIB="me/shedaniel/clothconfig2/api/ConfigBuilder",table={strings:[],allocs:[],classes:[]};
const absent=e=>e.__cls==="java/lang/NoClassDefFoundError"&&e.detailMessage===LIB;

test("with the linked game it is missing at any time",()=>{
    const rt=context.EaglerJvmTranslator.createRuntime({engine:{table}});
    assert.throws(()=>rt.invokeStatic(LIB,"create","()L"+LIB+";",[]),absent);
    rt.currentModId="some_mod";
    assert.throws(()=>rt.invokeStatic(LIB,"create","()L"+LIB+";",[]),absent);
});
test("a gap in the page's own stand-ins stays soft",()=>{
    const rt=context.EaglerJvmTranslator.createRuntime({engine:{table}});
    assert.doesNotThrow(()=>rt.invokeStatic("com/sun/nothing/Here","create","()V",[]));
});
