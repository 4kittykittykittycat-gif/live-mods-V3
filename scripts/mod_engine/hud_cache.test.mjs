// The port shows its last picture of the HUD again while nothing of the game's own on it changes: a mod's icon came late
// and stayed. A mod that draws there turns that off, also after the game has set it back.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

let tick=null;
const context=vm.createContext({console,TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,setInterval(f,ms){if(ms===1000)tick=f;return 1;},clearInterval(){},atob,btoa,URL});
context.window=context.self=context;
const source=readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8");
vm.runInContext(source,context);

test("once a mod draws on the HUD it stays live",()=>{
    const r=context.EaglerJvmTranslator.createRuntime();
    let active=0;
    r.getStatic=(owner,name)=>{assert.equal(owner+"."+name,"net/minecraft/client/gui/Gui.webModHudOverlayActive");return active;};
    r.putStatic=(owner,name,d,v)=>{active=v;};
    r._modsDrawHud();
    tick();
    assert.equal(active,1);
    active=0; // the game looked at the page's mods again
    tick();
    assert.equal(active,1);
});

test("waking Fabric's HUD hooks says so",()=>{
    assert.match(source,/const wake=function\(g\)\{if\(g==="hud_elements"\)rt\._modsDrawHud\(\);engine\.wakeDormant\(g\);\};/);
});
