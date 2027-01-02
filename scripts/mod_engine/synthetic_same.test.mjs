// A transformer that writes a whole class anew (Just Enough Characters) brings javac's bridges and accessors along,
// which the engine has no hook for. Only one that says something else counts as changed.
import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import test from "node:test"; import vm from "node:vm";
const source=readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8");
const part=name=>{const i=source.indexOf("\nfunction "+name+"(");assert.ok(i>=0,name);const e=source.indexOf("\n/**",i+1),f=source.indexOf("\nfunction ",i+1);return source.slice(i,Math.min(e<0?1e9:e,f<0?1e9:f));};
const same=vm.runInNewContext(source.match(/^const INSN_SIZE=.*$/m)[0]+["u2At","insnSize","insnStarts"].filter(n=>source.includes("\nfunction "+n+"(")).map(part).join("")+(source.match(/^const u2At=.*$/m)?.[0]||"")+part("sameSynthetic")+";sameSynthetic");
const ref=(owner,name,descriptor)=>({tag:10,owner,name,descriptor}),cls=name=>({tag:7,name});
// aload_0, aload_1, checkcast Entry, invokevirtual setSelected, return: with the constants at other places.
const method=(c,v,flags=0x1041)=>({accessFlags:flags,code:{bytes:Uint8Array.of(0x2A,0x2B,0xC0,0,c,0xB6,0,v,0xB1),exceptionTable:[]}});
const entry=cls("game/List$Entry"),call=ref("game/List","setSelected","(Lgame/List$Entry;)V");

test("the same bridge with other constant numbers",()=>assert.equal(same([null,entry,call],method(1,2),[null,call,entry],method(2,1)),true));
test("a bridge to another method, or of another class, is changed",()=>{
    assert.equal(same([null,entry,call],method(1,2),[null,entry,ref("mod/Other","setSelected",call.descriptor)],method(1,2)),false);
    assert.equal(same([null,entry,call],method(1,2),[null,cls("game/Other"),call],method(1,2)),false);
});
test("a method somebody wrote is never skipped",()=>assert.equal(same([null,entry,call],method(1,2,1),[null,entry,call],method(1,2,1)),false));
