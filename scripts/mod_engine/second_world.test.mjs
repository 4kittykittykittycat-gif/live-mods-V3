// The worker is a dedicated server to mods, but it opens many worlds. What a mod does once for a dedicated server
// (AttributeFix) fails for the second; then its listener runs as on a client, whose server is not dedicated.
import assert from "node:assert/strict"; import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";
import {readFileSync} from "node:fs"; import vm from "node:vm";
const {rt}=jdk();
const source=readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8");
const startListener=vm.runInNewContext('const _JL="java/lang/";'+source.match(/^function startListener\([\s\S]*?\nran=true;\}\};\}/m)[0]+";startListener");
const T="Started",N="onServerStarted",D="(Ljava/lang/Object;)V";
const listen=fn=>startListener(rt,{__cls:T,__interfaces:[T],__jsCallable:fn,__samMethodMap:{[N+D]:fn,[N]:fn}},T,N,D).__jsCallable;
const dedicated=()=>rt._asIntegrated!==true, fail=()=>{throw rt.makeException("java/lang/IllegalStateException","already");};

test("once for a dedicated server",()=>{
    let done=0;const world=listen(()=>{if(dedicated()){if(done)fail();done++;}});
    world({});world({});world({});
    assert.equal(done,1);
    assert.equal(dedicated(),true);
});
test("a failure of the first world, or of both ways, stays one",()=>{
    assert.throws(()=>listen(fail)({}),e=>e.detailMessage==="already");
    let n=0;const world=listen(()=>{if(n++)fail();});
    world({});
    assert.throws(()=>world({}),e=>e.detailMessage==="already");
    assert.equal(dedicated(),true);
});
