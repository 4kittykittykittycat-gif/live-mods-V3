import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

// authlib's data about skins, as a skin mod uses it. Expected values are those of authlib on JDK 25.
const env=vm.createContext({console:{...console,warn(){},info(){},debug(){}},TextEncoder,TextDecoder,URL,atob,btoa,performance,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,crypto});
env.self=env.window=env;
for(const n of ["translator","bridge"])vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+n+".js",import.meta.url),"utf8"),env);
const rt=env.EaglerJvmTranslator.getSharedRuntime(),A="com/mojang/authlib/",S="Ljava/lang/String;",TX=A+"minecraft/MinecraftProfileTexture";
const text=o=>String(rt.invokeVirtual(o,"toString","()"+S,[]));

test("textures, their types and an empty set",()=>{
    const t=rt.newInstance(TX,"("+S+"Ljava/util/Map;)V",["http://textures.minecraft.net/texture/abc.png",null]);
    assert.equal(String(rt.invokeVirtual(t,"getHash","()"+S,[])),"abc");
    assert.equal(rt.invokeVirtual(t,"getMetadata","("+S+")"+S,["model"]),null);
    assert.equal(text(t),"MinecraftProfileTexture{url=http://textures.minecraft.net/texture/abc.png, metadata=null}");
    assert.equal(text(rt.getStatic(TX+"$Type","CAPE","L"+TX+"$Type;")),"CAPE");
    assert.equal(text(rt.getStatic(TX+"s","EMPTY","L"+TX+"s;")),"MinecraftProfileTextures[skin=null, cape=null, elytra=null, signatureState=SIGNED]");
    assert.throws(()=>rt.invokeVirtual(rt.newInstance(TX,"("+S+"Ljava/util/Map;)V",["(LOCAL)x",null]),"getHash","()"+S,[]),e=>e.__cls==="java/lang/IllegalArgumentException");
});
