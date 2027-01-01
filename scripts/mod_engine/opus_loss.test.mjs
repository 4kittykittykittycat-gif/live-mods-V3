// A lost packet must cost one decoder a guess, not every voice its codec: the module's own way to conceal a loss wrote
// over its memory, and encoders and decoders failed from then on.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const context=vm.createContext({console,WebAssembly,TextDecoder,atob,setTimeout,clearTimeout,document:{currentScript:null},location:{href:""}});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-opus.js",import.meta.url),"utf8"),context);
const opus=context.WebcraftOpus;
for(let i=0;i<500&&!opus.ready&&!opus.error;i++)await new Promise(ok=>setTimeout(ok,10));

const tone=hz=>{let t=0;return()=>Int16Array.from({length:960},()=>9000*Math.sin(2*Math.PI*hz*t++/48000));};
const hz=pcm=>{let n=0;for(let i=1;i<pcm.length;i++)if(pcm[i-1]<0!==pcm[i]<0)n++;return n*24000/pcm.length;};

test("losses, resets and other codecs do not disturb each other",()=>{
    assert.ok(opus.ready,opus.error);
    const said=tone(660),mine=tone(440),from=opus.create(48000,1,2048),out=opus.create(48000,1,2048),back=opus.create(48000,1,2048);
    let to=opus.create(48000,1,2048),wrong=0;
    for(let i=0;i<1200;i++){
        const packet=from.encode(said());
        if(i%40===39){to.close();to=opus.create(48000,1,2048);}
        const heard=to.decode(i%7===6?null:packet);
        assert.equal(heard.length,960);
        const own=back.decode(out.encode(mine()));
        if(i>200&&(i%40>5)&&Math.abs(hz(heard)-660)>60)wrong++;
        if(i>200)assert.ok(Math.abs(hz(own)-440)<30,"frame "+i+": "+hz(own));
    }
    assert.ok(wrong<30,"frames with a wrong tone: "+wrong);
});

test("nothing to guess from gives silence",()=>{
    const d=opus.create(48000,2,2048),pcm=d.decode(null);
    assert.equal(pcm.length,1920);
    assert.ok(pcm.every(x=>x===0));
});
