// The bridge for buttons of older mods gives a button that draws nothing itself a plain background. A button whose own
// superclass draws must keep that: Simple Voice Chat's toggle buttons were blank.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8");
const context=vm.createContext({console,TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,setInterval,clearInterval,atob,btoa,URL});
context.window=context.self=context;
vm.runInContext(source,context);

const BUTTON="net/minecraft/client/gui/components/AbstractButton",D="(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IIF)V";
const table={allocs:[],strings:["java/lang/Object",BUTTON,"extractContents",D],classes:[[0,-1,1,0,[],[],[]],[1,0,0x401,0,[],[2,3,0x401,1],[]]]};
const r=context.EaglerJvmTranslator.createRuntime({engine:{table,keepStandIns:true,classBytes:()=>null,ported:{}}});
r._engine.attach({x_thread:()=>({}),t_LIIF_V_0(){}});
const define=(name,superName,methods=[])=>r.defineClass({name,superName,interfaces:[],accessFlags:1,fields:[],cp:[],
    methods:methods.map(m=>({name:m,descriptor:D,accessFlags:1,code:null}))},true);
const drawnBy=name=>r._lookupMethodHierarchy(r._resolveClassNoInit(name),"extractContents",D,true).owner.name;

test("only a button without any drawing gets the bridge",()=>{
    define("mod/Icon",BUTTON,["extractContents"]);
    define("mod/Toggle","mod/Icon");
    define("mod/Mute","mod/Toggle");
    define("mod/Old",BUTTON,["renderWidget"]);
    define("mod/OldOnNew","mod/Icon",["renderWidget"]);
    define("mod/Empty",BUTTON);
    assert.equal(drawnBy("mod/Toggle"),"mod/Icon");
    assert.equal(drawnBy("mod/Mute"),"mod/Icon");
    for(const own of ["mod/Old","mod/OldOnNew","mod/Empty"])assert.equal(drawnBy(own),own);
});
