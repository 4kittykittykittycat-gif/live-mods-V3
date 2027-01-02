// The game waits in managedBlock while JavaScript is below it on the stack: each look gives the threads of mods a turn.
// C2ME saves chunks on threads of its own, and the server's last loop, always behind its clock, never had to wait: those
// threads stood still and leaving the world never ended.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
const body = source.slice(source.indexOf("function engineBlocks(rt,engine){"), source.indexOf("function engineSoundPhysics("));

function setup(ready) {
    let now = 1000, hook, wait, save, purge, busy = 3;
    const steps = [], turns = [], queue = [];
    const rt = {
        _bgActiveFiber: null, _bgSteppingFromMain: false, _bgLastWallMs: now,
        invokeStatic: () => "the queue",
        invokeInterface: (to, cls, name, desc, args) => name === "execute" ? void queue.push(args[0].__jsCallable) : ready(),
        hasBackgroundWork: () => true,
        stepBackgroundThreads(ms) { steps.push(ms); now += ms; rt._bgLastWallMs = now; return busy-- > 0 ? 9 : 0; },
        _takeTurns() { const n = turns.length; turns.length = 0; return n; },
    };
    Function("_JUF", "_EA", "bgNowMs", "_JUC", "_JL", body + "return engineBlocks;")("java/util/function/", [], () => now, "java/util/concurrent/", "java/lang/")
        (rt, {watchCall(cls, key, cb) { if (key.startsWith("managedBlock") && !key.includes("Z)")) hook = cb; else if (key === "waitUntilNextTick()V") wait = cb; else if (key.startsWith("saveAllChunks")) save = cb; else if (key.startsWith("purge")) purge = cb; }});
    const args = [{}, {}];
    hook(rt, args);
    return {queue, purge: () => purge(rt, []), busy: n => { busy = n; }, save: () => save(rt, []), wait: () => wait({invokeVirtual: () => 0}, [{}]), look: () => args[1].__jsCallable(), steps, turns, pass: ms => { now += ms; }};
}

test("a wait that is over at once still gives the other threads their turn when they had none for long", () => {
    const g = setup(() => 1);
    assert.equal(g.look(), 1);
    assert.deepEqual(g.steps, []);
    for (let i = 0; i < 4; i++) { g.pass(46); g.turns.push(1); assert.equal(g.look(), 1); }
    assert.deepEqual(g.steps, [50, 50]);
    assert.equal(g.turns.length, 0);
});

test("a wait gives them a turn at each look", () => {
    let n = 0;
    const g = setup(() => ++n > 5 ? 1 : 0);
    while (!g.look()) g.pass(1);
    assert.ok(g.steps.length >= 2 && g.steps.every(ms => ms === 5));
});

test("the server's wait for its next tick gives them a turn when none came for long", () => {
    const g = setup(() => 1);
    g.pass(20); g.wait(); g.pass(20); g.wait();
    assert.deepEqual(g.steps, []);
    g.pass(20); g.wait(); g.wait();
    assert.deepEqual(g.steps, [50]);
});

test("while the engine waits for the last save, its queue gives them turns until they have nothing to do", () => {
    const g = setup(() => 1);
    g.save(); g.save();
    assert.equal(g.queue.length, 1);
    for (let i = 0; i < 99 && g.queue.length; i++) { g.pass(20); g.queue.shift()(); }
    assert.equal(g.queue.length, 0);
    assert.ok(g.steps.length > 12 && g.steps.length < 20, String(g.steps.length));
    g.save();
    assert.equal(g.queue.length, 1);
});

test("a server that has stopped has no thread: the next world's is not its", () => {
    const from = source.indexOf("function engineServers(rt,engine){"); let after;
    Function("_EA", source.slice(from, source.indexOf("function engineBlocks(rt,engine){", from)) + "return engineServers;")([])(null, {postWatch(cls, key, cb) { after = cb; }});
    const rt = {isInstanceOf: (o, c) => o.cls === c, invokeVirtual: (o, name) => name === "isShutdown" ? o.ended : null}, server = ended => ({cls: "net/minecraft/server/MinecraftServer", ended});
    assert.equal(after(rt, [server(1)], 1), 0);
    assert.equal(after(rt, [server(0)], 1), undefined);
    assert.equal(after(rt, [server(1)], 0), undefined);
    assert.equal(after(rt, [{cls: "net/minecraft/client/Minecraft"}], 1), undefined);
});

test("before a tick takes tickets the threads that load chunks get on, once a tick", () => {
    const g = setup(() => 1);
    g.busy(99); g.purge(); g.purge();
    assert.deepEqual(g.steps, [5, 5, 5]);
    g.pass(20); g.busy(1); g.purge();
    assert.equal(g.steps.length, 5);
});
