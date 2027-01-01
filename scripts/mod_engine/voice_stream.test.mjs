// Voice on a page with long frames: the microphone's sound waits up to a second for the mod, and a stream that ran dry
// because the page was late starts with more time in hand.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

let clock=1;
const started=[];
const node=()=>({connect(){},disconnect(){},start(at){started.push(at);},stop(){},gain:{value:1,setTargetAtTime(){}},pan:{value:0,setTargetAtTime(){}},playbackRate:{value:1}});
class AudioContext{
    state="running";destination={};
    get currentTime(){return clock;}
    createGain(){return node();}createStereoPanner(){return node();}createBufferSource(){return node();}
    createBuffer(){return{copyToChannel(){}};}
    resume(){return Promise.resolve();}
}
const context=vm.createContext({console,AudioContext});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-openal.js",import.meta.url),"utf8"),context);
const voice=context.WebcraftVoiceAudio;

test("a microphone keeps the newest second, also when a mod asks for a small buffer",()=>{
    const id=voice.openCapture("",48000,0x10011,960);
    voice.startCapture(id);
    for(let i=0;i<60;i++)voice._feed(id,new Float32Array(960).fill(i));
    assert.equal(voice.available(id),48000);
    const first=voice.take(id,960);
    assert.equal(first.length,1920); // stereo
    assert.equal(first[0],10);
    voice.closeCapture(id);
});

test("a stream that ran dry gets time in hand, and gives it back after pauses",()=>{
    const al=voice.createContext(),s=al.genSource();
    /** Plays 100 ms, waits until it is over and for the gap; how long after play() was the sound to begin? */
    let played=0;
    const talk=(gap)=>{
        if(played++)al.deleteBuffers(al.unqueue(s,1));
        const b=al.genBuffer();
        al.bufferData(b,0x1101,new Int16Array(4800),48000);
        al.queue(s,[b]);
        const at=clock;
        al.play(s);
        const lead=started.at(-1)-at;
        clock+=lead+0.1+gap;
        return lead;
    };
    const first=talk(0.1),late=[talk(0.1),talk(0.1),talk(0.1),talk(0.1),talk(0.1),talk(0.1),talk(0.1)];
    assert.ok(first<0.1,"no long wait at first: "+first);
    assert.ok(late[0]>first+0.04&&late[1]>late[0]+0.04,String(late));
    assert.ok(late.at(-1)<=0.33,"bounded: "+late.at(-1));
    talk(5);
    assert.ok(talk(5)<late.at(-1),"a pause is no sign of a slow page");
});
