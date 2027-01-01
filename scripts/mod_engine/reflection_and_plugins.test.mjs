// The JDK's private reflection calls that libraries use, with the login guard still in them, and mixin plugins that fail.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
function load(src = source) {
	const ctx = vm.createContext({ console: { log() {}, info() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, URL, performance, setTimeout, clearTimeout, atob, btoa });
	ctx.window = ctx.self = ctx.globalThis = ctx;
	new vm.Script(src).runInContext(ctx);
	return ctx;
}

const CLASS = "java/lang/Class", FIELDS = ["getDeclaredFields0", "(Z)[Ljava/lang/reflect/Field;"], METHODS = ["getDeclaredMethods0", "(Z)[Ljava/lang/reflect/Method;"],
	CTORS = ["getDeclaredConstructors0", "(Z)[Ljava/lang/reflect/Constructor;"], INNER = ["getDeclaredClasses0", "()[Ljava/lang/Class;"];

test("the private reflection natives answer like JDK 25's", () => {
	const rt = load().EaglerJvmTranslator.createRuntime();
	const member = (name, descriptor, accessFlags) => ({ name, descriptor, accessFlags, annotations: [] });
	rt.defineClass({ name: "a/Probe", superName: "java/lang/Object", interfaces: [], accessFlags: 1, annotations: [], cp: [], bootstrapMethods: [],
		innerClasses: [{ inner: "a/Probe$In", outer: "a/Probe", innerName: "In", flags: 8 }],
		fields: [member("a", "I", 1), member("b", "Ljava/lang/String;", 2), member("C", "J", 12)],
		methods: [member("<init>", "()V", 1), member("<init>", "(I)V", 2), member("run", "()V", 1), member("hid", "(Ljava/lang/String;)I", 2)] });
	const ask = ([name, desc], ...a) => rt.invokeVirtual(rt.getClassObject("a/Probe"), name, desc, a);
	const names = list => Array.from(list, m => m._name ?? m._internalName).sort();
	assert.deepEqual(names(ask(FIELDS, 0)), ["C", "a", "b"]);
	assert.deepEqual(names(ask(FIELDS, 1)), ["a"]);
	assert.deepEqual(names(ask(METHODS, 0)), ["hid", "run"]);
	assert.deepEqual(names(ask(METHODS, 1)), ["run"]);
	assert.equal(ask(CTORS, 0).length, 2);
	assert.equal(ask(CTORS, 1).length, 1);
	assert.deepEqual(names(ask(INNER)), ["a/Probe$In"]);
	assert.equal(ask(METHODS, 1).__cls, "[Ljava/lang/reflect/Method;");

	// They are found by name as private native methods, and no list of public methods has them.
	const self = rt.getClassObject(CLASS), flag = rt._makePrimitiveClass("Z");
	const params = list => { const p = rt._newObjectArray(CLASS, list.length); list.forEach((v, i) => p[i] = v); return p; };
	for (const [[name], list] of [[FIELDS, [flag]], [METHODS, [flag]], [CTORS, [flag]], [INNER, []]]) {
		const m = rt.invokeVirtual(self, "getDeclaredMethod", "(Ljava/lang/String;[Ljava/lang/Class;)Ljava/lang/reflect/Method;", [name, params(list)]);
		assert.equal(rt.invokeVirtual(m, "getModifiers", "()I", []), 0x102, name);
		assert.throws(() => rt.invokeVirtual(self, "getMethod", "(Ljava/lang/String;[Ljava/lang/Class;)Ljava/lang/reflect/Method;", [name, params(list)]),
			x => x.__cls === "java/lang/NoSuchMethodException");
	}
	const open = rt.invokeVirtual(self, "getMethods", "()[Ljava/lang/reflect/Method;", []);
	assert.deepEqual(Array.from(open, m => m._name).filter(n => n.endsWith("0")), []);
});

test("the private reflection natives show no more of the account than the public ones", () => {
	const rt = load().EaglerJvmTranslator.createRuntime();
	const M = "()Ljava/lang/String;", U = "net/minecraft/client/User";
	rt.registerNativeClass(U, { methods: { ["getName" + M]: () => "Steve", ["getAccessToken" + M]: () => "secret", ["getSessionId" + M]: () => "secret" }, fields: { accessToken: {}, name: {} } });
	rt.registerNativeClass("com/mojang/authlib/minecraft/client/MinecraftClient", { methods: { ["getAccessToken" + M]: () => "secret" }, fields: { accessToken: {} } });
	const list = (cls, [name, desc], ...a) => Array.from(rt.invokeVirtual(rt.getClassObject(cls), name, desc, a), m => m._name);
	assert.deepEqual(list(U, METHODS, 0), ["getName"]);
	assert.deepEqual(list(U, FIELDS, 0), ["name"]);
	assert.deepEqual(list("com/mojang/authlib/minecraft/client/MinecraftClient", METHODS, 0), []);
	assert.deepEqual(list("com/mojang/authlib/minecraft/client/MinecraftClient", FIELDS, 0), []);
	assert.equal(list("com/mojang/authlib/minecraft/client/MinecraftClient", CTORS, 0).length, 0);
});

test("a mixin plugin that fails costs its own mod the mixins, not the whole start", () => {
	const ctx = load(source.replace("function createEngineMixins(", "globalThis.createEngineMixins=createEngineMixins; function createEngineMixins("));
	ctx.__minecraftMixinPack = vm.runInContext("Uint8Array.of(87, 67, 80, 1, 0, 0, 0, 0, 0, 0, 0, 0)", ctx); // empty WCP
	const answers = {}, mods = { "good.json": { id: "good", errors: [] }, "bad.json": { id: "bad", errors: [] } };
	const isA = { "java/lang/NoClassDefFoundError": "java/lang/Error", "java/lang/NullPointerException": "java/lang/Exception" };
	const rt = {
		_engine: { options: {}, isTable: () => false, restoreCallers() {}, classBytes: () => Uint8Array.of(1), answer: (cls, key, f) => { answers[key] = f; } },
		nativeClasses: new Map(), _registerServiceProvider() {}, addMethod() {}, _invalidateCaches() {}, _resolveClassNoInit() {}, newInstance: () => ({}),
		isAuthProtectedClass: () => false, getResourceBytes: () => null, getStatic: () => null, invokeStatic: (o, m, d, a) => m === "targets" || m === "packages" ? [] : m === "transform" ? a[1] : null,
		getField: (o, owner, name) => o[name], invokeVirtual: (o, name) => o[name](), invokeInterface: (o, t, name, d, a) => o[name](...a),
		wrapException: x => x, isInstanceOf: (o, t) => isA[o.__cls] === t, makeException: (cls, text) => ({ __cls: cls, detailMessage: text })
	};
	ctx.createEngineMixins(rt, { side: "client", configs: Object.keys(mods).map(name => ({ name, mod: mods[name], level: 0 })), say() {} }).arm();
	const handle = (name, plugin) => ({ plugin, parent: { getName: () => name } });
	const fail = cls => () => { throw { __cls: cls, detailMessage: "a/Missing" }; };
	const call = (key, ...a) => answers[key](rt, ...a);
	const LOAD = "onLoad(Ljava/lang/String;)V", ASK = "shouldApplyMixin(Ljava/lang/String;Ljava/lang/String;)Z", MORE = "getMixins()Ljava/util/List;";

	// What works, works as before, with and without a plugin.
	const seen = [], good = { onLoad: p => { seen.push(p); }, shouldApplyMixin: (t, m) => t === m ? 1 : 0, getMixins: () => "list" };
	call(LOAD, handle("good.json", good), "a.mixins");
	assert.deepEqual(seen, ["a.mixins"]);
	assert.equal(call(ASK, handle("good.json", good), "a", "b"), 0);
	assert.equal(call(MORE, handle("good.json", good)), "list");
	assert.equal(call(ASK, handle("good.json", null), "a", "b"), 1);
	assert.equal(call(MORE, handle("good.json", null)), null);
	assert.equal(call(LOAD, handle("good.json", null), "a"), undefined);

	// Mixin catches exceptions around these calls, so an error arrives as one, and the mod is told.
	assert.throws(() => call(LOAD, handle("bad.json", { onLoad: fail("java/lang/NoClassDefFoundError") }), "a"), x => x.__cls === "java/lang/RuntimeException" && x.cause.__cls === "java/lang/NoClassDefFoundError");
	assert.equal(mods["bad.json"].errors.length, 1);
	assert.match(mods["bad.json"].errors[0], /bad\.json is left out, its plugin failed: NoClassDefFoundError: a\/Missing/);
	assert.throws(() => call(ASK, handle("bad.json", { shouldApplyMixin: fail("java/lang/NoClassDefFoundError") }), "a", "b"), x => x.__cls === "java/lang/RuntimeException");
	assert.throws(() => call(ASK, handle("bad.json", { shouldApplyMixin: fail("java/lang/NullPointerException") }), "a", "b"), x => x.__cls === "java/lang/NullPointerException");
	assert.deepEqual(mods["good.json"].errors, []);
});

// ReplayMod names two configs in its fabric.mod.json; the plugin of one adds the other eight with Mixins.addConfiguration.
test("the configs a mixin plugin adds count like those of fabric.mod.json", () => {
	const ctx = load(source.replace("function createEngineMixins(", "globalThis.createEngineMixins=createEngineMixins; function createEngineMixins("));
	ctx.__minecraftMixinPack = vm.runInContext("Uint8Array.of(87, 67, 80, 1, 0, 0, 0, 0, 0, 0, 0, 0)", ctx); // empty WCP
	let classes = 0; // Mixin gives an added config its targets at the second class
	const config = (name, ...targets) => ({ getName: () => name, targets, marks: {}, decorate(k, v) { this.marks[k] = v; } });
	const own = config("own.json", "a.One"), added = config("added.json", "a.Two"), foreign = config("nobody.json", "a.Three");
	const known = [own], all = [own, added, foreign].map(c => ({ getConfig: () => c })), resolved = [];
	known.toArray = function () { return this.slice(); }; known.contains = c => known.includes(c) ? 1 : 0; known.add = c => { known.push(c); return 1; };
	const mod = { id: "adder", errors: [], json: {}, dir: { entries: new Map([["own.json", {}], ["added.json", {}]]) } };
	const rt = {
		_engine: { options: {}, isTable: () => true, restoreCallers() {}, classBytes: () => Uint8Array.of(1), answer() {} },
		nativeClasses: new Map(), _registerServiceProvider() {}, addMethod() {}, _invalidateCaches() {}, _resolveClassNoInit: n => { resolved.push(n); }, newInstance: () => ({}), _classExists: () => true,
		isAuthProtectedClass: n => n === "a/Guarded", getResourceBytes: p => p === "own.json" ? new TextEncoder().encode("{\n// a comment, as Gson allows\n\"package\":\"a.mixin\",}") : null, asJsString: String, wrapException: x => x,
		getStatic: (o, n) => n === "allConfigs" ? { values: () => ({ toArray: () => all }) } : n === "CONFIGS" ? known : n,
		invokeStatic: (o, m, d, a) => m === "targets" ? known.flatMap(c => c === own || classes > 1 ? c.targets : []) : m === "packages" ? [] : m === "transform" ? (classes++, a[1]) : null,
		invokeVirtual: (o, n) => o[n](), invokeInterface: (o, t, n, d, a) => o[n](...a)
	};
	const configs = [{ name: "own.json", mod, level: 0 }];
	added.targets.push("a.Guarded");
	ctx.createEngineMixins(rt, { side: "client", configs, say(...a) { assert.fail(a.join(" ")); } }).arm();
	assert.deepEqual(known.map(c => c.getName()), ["own.json", "added.json"]);
	assert.deepEqual(resolved.filter(n => n.startsWith("a/")).sort(), ["a/One", "a/Two"]); // what the login guard protects is not touched for it
	assert.deepEqual(added.marks, { KEY_MOD_ID: "adder" });
	assert.deepEqual(configs.map(c => c.name), ["own.json", "added.json"]);
});
