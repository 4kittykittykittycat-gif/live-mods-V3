// The port shows its last picture of the HUD again while nothing of the game's own on it changes: a mod's icon came late
// and stayed. A mod that adds something to Fabric's HUD registry turns that off, also after the game has set it back.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

let tick=null;
const context=vm.createContext({console,TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,setInterval(f,ms){if(ms===1000)tick=f;return 1;},clearInterval(){},atob,btoa,URL});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8"),context);

test("adding a HUD element keeps the HUD live",()=>{
    const r=context.EaglerJvmTranslator.engineMods({side:"client",jars:[],table:{allocs:[],strings:["java/lang/Object"],classes:[[0,-1,1,0,[],[],[]]]}}).runtime;
    const R="net/fabricmc/fabric/impl/client/rendering/hud/HudElementRegistryImpl",D="(Ljava/lang/Object;Ljava/lang/Object;)V";
    const nothing={bytes:Uint8Array.of(0xb1),maxStack:0,maxLocals:2,exceptionTable:[]};
    r.defineClass({name:R,superName:"java/lang/Object",interfaces:[],accessFlags:1,fields:[],cp:[],
        methods:["addLast","getRoot"].map(name=>({name,descriptor:D,accessFlags:9,code:nothing}))},true);
    let active=0;
    r.getStatic=(owner,name)=>{assert.equal(owner+"."+name,"net/minecraft/client/gui/Gui.webModHudOverlayActive");return active;};
    r.putStatic=(owner,name,d,v)=>{active=v;};
    r.invokeStatic(R,"getRoot",D,[null,null]);
    assert.equal(tick,null,"looking something up is no drawing");
    r.invokeStatic(R,"addLast",D,[null,null]);
    tick();
    assert.equal(active,1);
    active=0;
    tick();
    assert.equal(active,1);
});
