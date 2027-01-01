// Things that kept mods from starting or joining a world, each found in the linked game.
import test from "node:test"; import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import vm from "node:vm";
const read = (name) => readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-" + name + ".js", import.meta.url), "utf8");
const source = read("translator");
const cut = (from, to) => { const at = source.indexOf(from); assert.ok(at > 0, from); return source.slice(at, source.indexOf(to, at)); };
const quiet = {log() {}, warn() {}, error() {}, info() {}, debug() {}};
const c = vm.createContext({console: quiet, TextEncoder, TextDecoder, URL, atob, btoa, performance, setTimeout, clearTimeout}); c.self = c.window = c;
vm.runInContext(source, c); vm.runInContext(read("bridge"), c);
const rt = c.EaglerJvmTranslator.getSharedRuntime();

test("Object answers only with its own parameters: an interface may have a wait of its own", () => {
	const object = rt._resolveClassNoInit("java/lang/Object"), ask = (name, desc) => rt._getCompiledOrNativeMethod(object, name, desc, null, null, false);
	// PreparableReloadListener.PreparationBarrier: every mod with a model loading plugin waits for it while joining
	assert.equal(ask("wait", "(Ljava/lang/Object;)Ljava/util/concurrent/CompletableFuture;"), null);
	assert.equal(ask("notify", "(I)V"), null); assert.equal(ask("equals", "(Lx/Y;)Z"), null); assert.equal(ask("toString", "(I)Ljava/lang/String;"), null);
	for (const [name, desc] of [["wait", "()V"], ["wait", "(J)V"], ["wait", "(JI)V"], ["notifyAll", "()V"], ["equals", "(Ljava/lang/Object;)Z"], ["hashCode", "()I"], ["toString", "()Ljava/lang/String;"], ["getClass", "()Ljava/lang/Class;"]])
		assert.equal(typeof ask(name, desc)?.fn, "function", name + desc);
});

test("a class under one of the port's own superclasses has the interfaces the table lists", () => {
	const ST = ["a/Web", "java/lang/Object", "a/Resources", "a/Plain"], CL = [[0, 1, 0, 0, [2]], [3, 1, 0, 0, [2]], [1, -1, 0, 0, []]];
	const sharedItfs = new Function("CL", "ST", cut("function sharedItfs(", "/** What a class name stands for") + ";return sharedItfs;")(CL, ST);
	const web = {superName: "port/Hidden", interfaces: []}; sharedItfs(0, web); sharedItfs(0, web); assert.deepEqual(web.interfaces, ["a/Resources"]);
	const plain = {superName: "java/lang/Object", interfaces: []}; sharedItfs(1, plain); assert.deepEqual(plain.interfaces, []);
});

test("client classes of mods load in the server of a player's own game, server classes not in the client", () => {
	const load = (side, env) => {
		const body = cut("function tweakClass(", "// ---- What is in each mod's file");
		const rt = {makeException: (name, text) => new Error(text)};
		const marked = {name: "m/Marked", annotations: [{type: "Lnet/fabricmc/api/Environment;", values: {value: {constName: env}}}], interfaces: [], fields: [], methods: [{name: "other", annotations: [{type: "Lnet/fabricmc/api/Environment;", values: {value: {constName: env}}}]}]};
		new Function("tweaks", "classOwner", "side", "rt", "_JL", "_IA", body + ";return tweakClass;")(new Map(), new Map([["m/Marked", 1]]), side, rt, "java/lang/", Array.isArray)(marked);
		return marked;
	};
	assert.equal(load("server", "CLIENT").methods.length, 0); // marked members still go
	assert.throws(() => load("client", "SERVER"), /Cannot load class m\.Marked in environment type CLIENT/);
	assert.equal(load("client", "CLIENT").methods.length, 1);
});

test("a data file the game takes as it is does not fail over what it once meant", () => {
	const body = cut("const regLoadKindOfKey=", "if(!prHasMixin){");
	const run = (rewrites, accepts) => {
		let pre, post; const loads = [], either = (ok) => ({ok});
		const r = {asJsString: String, invokeVirtual: (o, name) => name === "registry" ? "minecraft:advancement" : name === "identifier" ? {ns: "mod"} : name === "getNamespace" ? o.ns : name === "toString" ? String(o) : name === "right" ? o : name === "isPresent" ? !o.ok : null};
		const load = (args) => { pre(r, args); const raw = r._regLoadKind === null; loads.push(raw ? "as is" : "rewritten"); if (!raw && rewrites) r._regLoadRewritten = true; const res = either(accepts(raw)); const other = post(r, args, res); return other === undefined ? res : other; };
		r.invokeStatic = (cls, name, desc, args) => load(args);
		const rt = {_modLoader: {}, _compatNormDataObj() {}, _engine: {preWatch: (a, b, f) => pre = f, postWatch: (a, b, f) => post = f}};
		new Function("rt", "_EA", "prCls", "prKey", body + "}")(rt, [], "L", "loadFromResource(X)Y");
		return [load([null, null, {}, null]).ok, loads, r._regLoadAsIs];
	};
	assert.deepEqual(run(true, (raw) => raw), [true, ["rewritten", "as is"], undefined]);
	assert.deepEqual(run(true, () => true), [true, ["rewritten"], undefined]);
	assert.deepEqual(run(false, () => false), [false, ["rewritten"], undefined]);
	assert.deepEqual(run(true, () => false), [false, ["rewritten", "as is"], undefined]);
});

test("the worker's server, a dedicated one to mods, has the server.properties of one", () => {
	const W = {methods: {}}, answers = []; let made = 0;
	const rt = {_engine: {answer: (c, k, f) => answers.push(f())}, _resolveClassNoInit: () => W, newInstance: (name, desc, args) => name === "java/util/Properties" ? "empty" : {name, desc, from: args[0], no: ++made}};
	new Function("_MC", "_EA", cut("function serverAlone(", "/** What mods put into the start of the official server") + ";return serverAlone;")("net/minecraft/", [])(rt);
	const PR = "net/minecraft/server/dedicated/DedicatedServerProperties", get = W.methods["getProperties()L" + PR + ";"];
	assert.deepEqual(answers, [1, 1]);
	assert.deepEqual(get(rt, [{}]), {name: PR, desc: "(Ljava/util/Properties;)V", from: "empty", no: 1}); assert.equal(get(rt, [{}]), get.__direct(rt, {}));
});
