// An object of the engine whose class is not in the call table answers what only the port's version of an interface
// declares: Netty's EventLoop.inEventLoop sits higher up in Mojang's class files, and joining any server asks for it.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
test("the port's own interface methods are found along its interfaces", () => {
	const at = source.indexOf("function portAsks("), body = source.slice(at, source.indexOf("\nconst lacking", at));
	const ST = ["io/netty/channel/EventLoop", "io/netty/channel/EventLoopGroup", "inEventLoop", "()Z", "execute", "(Ljava/lang/Runnable;)V", "hidden"];
	const CL = [[0, 1, 1537, 0, [1], [2, 3, 1025, 1, 6, 3, 1025, 0]], [1, 1, 1537, 0, [0], [4, 5, 1025, 1]]], mBase = [0, 2, 3], classNo = new Map([[ST[0], 0], [ST[1], 1]]);
	const keysOf = (ci) => { const m = new Map(), ms = CL[ci][5]; for (let i = 0, id = mBase[ci]; i < ms.length; i += 4, id++) m.set(ST[ms[i]] + ST[ms[i + 1]], id); return m; };
	const portAsks = new Function("classNo", "keysOf", "CL", "ST", "mBase", "stub", "classDef", "ACC_PUBLIC", body + ";return portAsks;")(classNo, keysOf, CL, ST, mBase, (id) => "stub" + id, (ci) => ST[CL[ci][0]], 1);
	assert.equal(portAsks(ST[0], "inEventLoop()Z").fn, "stub0");
	assert.deepEqual([portAsks(ST[0], "execute(Ljava/lang/Runnable;)V").fn, portAsks(ST[0], "execute(Ljava/lang/Runnable;)V").owner], ["stub2", ST[1]]);
	assert.equal(portAsks(ST[0], "hidden()Z"), null); // listed without a way to call it: kept from mods on purpose
	assert.equal(portAsks(ST[0], "missing()V"), null);
});
// A reload barrier that is a lambda of the game has no class here but Object, whose wait() took the place of its wait(Object).
test("an interface's overload of an Object method is not answered by Object", () => {
	const at = source.indexOf("const OBJECT_OVERLOADS="), body = source.slice(at, source.indexOf("\n// Generate once", at));
	const lookup = new Function(body + ";return lookupVirtualTarget;")(), object = {fn: "Object's"}, game = {fn: "the game's"};
	const rt = {_engine: {portAsks: (o, k) => o === "Barrier" && k === "wait(Ljava/lang/Object;)LF;" ? game : null}, _lookupMethodHierarchy: () => object};
	const ask = (cls, name, desc, iface = true) => lookup(rt, cls, "Barrier", name, desc, name, iface, null, null);
	assert.equal(ask({_engSample: {}}, "wait", "(Ljava/lang/Object;)LF;"), game);
	assert.equal(ask({_engSample: {}}, "wait", "(J)V"), object);
	assert.equal(ask({_engSample: {}}, "equals", "(Ljava/lang/Object;)Z"), object);
	assert.equal(ask({}, "wait", "(Ljava/lang/Object;)LF;"), object);
});
