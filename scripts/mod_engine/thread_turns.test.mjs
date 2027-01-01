// The linked game's loop is Wasm and never calls the page for mod threads: a timer has to. Without it a thread of a
// mod ran once at its start and then stood still, and scheduled tasks never ran.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const quiet={log(){},info(){},warn(){},error(){},debug(){}};
const context=vm.createContext({console:quiet,TextEncoder,TextDecoder,URL,performance,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,atob,btoa});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8"),context);
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));

test("mod threads and scheduled tasks get turns without the game's help",async()=>{
    const r=context.EaglerJvmTranslator.createRuntime();
    let steps=0,tasks=0,work=true;
    r.stepBackgroundThreads=()=>{if(++steps===1)throw new Error("one bad turn");return 1;};
    r.hasBackgroundWork=()=>work;
    r._runDueTasks=()=>{tasks++;};
    r._keepThreadsGoing();
    r._keepThreadsGoing();
    await wait(150);
    assert.ok(steps>3,"one bad turn must not end the turns: "+steps);
    assert.ok(tasks>=steps);
    work=false;
    const idle=steps;
    await wait(60);
    assert.equal(steps,idle);
    work=true;
    r._bgSteppingFromMain=true;
    await wait(60);
    assert.equal(steps,idle,"not while another step is on");
    clearInterval(r._bgTurns);
});
