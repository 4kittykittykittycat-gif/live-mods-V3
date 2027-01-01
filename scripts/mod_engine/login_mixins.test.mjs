// A mixin into a login class that a mod does without stays blocked, but Mixin is not asked for it, so that the mod does
// not count as broken. All others are still asked for. And of a mod's parts for several game versions only one runs.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8")
	.replace("function createEngineMixins(", "globalThis.createEngineMixins=createEngineMixins;globalThis.createEngineLoader=createEngineLoader; function createEngineMixins(");
const ctx = vm.createContext({ console: { log() {}, info() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, URL, performance, setTimeout, clearTimeout, atob, btoa });
ctx.window = ctx.self = ctx.globalThis = ctx;
new vm.Script(source).runInContext(ctx);
const here = (b) => { ctx.b = [...b]; return vm.runInContext("Uint8Array.from(b)", ctx); };

test("Mixin does not see the login mixins that are listed as no loss", () => {
	ctx.__minecraftMixinPack = here([87, 67, 80, 1, 0, 0, 0, 0, 0, 0, 0, 0]); // empty WCP
	const config = { package: "dev.imb11.sounds.mixin", mixins: ["GuiMixin"], client: ["UserMixin", "sub.UserMixin", "Guarded"], server: ["UserMixin"] };
	const files = { "a.json": here(Buffer.from(JSON.stringify(config))) }, host = {};
	const rt = {
		_engine: { options: {}, isTable: () => false, restoreCallers() {}, classBytes: () => Uint8Array.of(1), answer() {} }, nativeClasses: new Map(), _registerServiceProvider() {},
		addMethod(c, name, d, f) { host[name] = f; }, _invalidateCaches() {}, _resolveClassNoInit() {}, _classExists: () => false, newInstance: () => ({}), isAuthProtectedClass: (n) => n.endsWith("/Guarded"),
		getResourceBytes: (p) => files[p] || null, asJsString: String, getStatic: () => null, wrapException: (x) => x, invokeStatic: (o, m, d, a) => m === "packages" || m === "targets" ? [] : m === "transform" ? a[1] : null,
	};
	const mixins = ctx.createEngineMixins(rt, { side: "client", configs: [{ name: "a.json", mod: { id: "sounds", errors: [] }, level: 0 }], say() {} });
	mixins.arm();
	const seen = JSON.parse(Buffer.from(host.resource("a.json")).toString());
	assert.deepEqual([seen.mixins, seen.client, seen.server], [["GuiMixin"], ["sub.UserMixin"], []]);
	// One the guard hides is missed by the mod, so it is told, and once; the others still apply.
	host.resource("a.json");
	assert.deepEqual(Array.from(mixins.dropped, (d) => d.mixin), ["dev.imb11.sounds.mixin.Guarded"]);
});

/** A zip with stored files. */
function zip(entries) {
	const out = [], dir = []; let at = 0;
	for (const [name, data] of Object.entries(entries)) {
		const n = Buffer.from(name), d = Buffer.from(data), l = Buffer.alloc(30), c = Buffer.alloc(46);
		l.writeUInt32LE(0x04034b50); l.writeUInt16LE(20, 4); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
		c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
		out.push(l, n, d); dir.push(c, n); at += 30 + n.length + d.length;
	}
	const list = Buffer.concat(dir), end = Buffer.alloc(22), count = Object.keys(entries).length;
	end.writeUInt32LE(0x06054b50); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
	return Buffer.concat([...out, list, end]);
}
const jar = (id, minecraft, parts = {}, depends = {}) => zip({
	"fabric.mod.json": JSON.stringify({ schemaVersion: 1, id, version: "1.0.0", depends: { minecraft, ...depends }, jars: Object.keys(parts).map((file) => ({ file })) }), ...parts });
const loaded = (bytes) => { const l = ctx.createEngineLoader(null); l.plan([{ filename: "m.jar", bytes: here(bytes) }], { side: "client" }); return [...Array.from(l.mods, (m) => m.id).sort(), ...Array.from(l.aside ? l.aside.values() : [], (m) => "aside " + m.id)]; };

test("only the part for the running version starts", () => {
	const parts = { "a.jar": jar("m-old", ">=26.1 <=26.1.2"), "b.jar": jar("m-now", ["26.2", "26.3"]), "c.jar": jar("m-next", ["26.4"]), "d.jar": jar("m-lib", ">=26.1") };
	assert.deepEqual(loaded(jar("m", ["26.1", "26.2", "26.3", "26.4"], parts)), ["m", "m-lib", "m-now"]);
	// One the mod itself depends on comes along, whatever version it names.
	assert.deepEqual(loaded(jar("m", "26.3", { "a.jar": jar("m-old", ">=26.1 <=26.1.2") }, { "m-old": "*" })), ["m", "m-old"]);
	// A mod for an older version that runs anyway keeps its parts for that version.
	assert.deepEqual(loaded(jar("m", "26.1", { "a.jar": jar("m-old", "26.1") })), ["m", "m-old"]);
});
