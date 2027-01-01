// Which mods the server loads: one that only looks made for the client is left out, but not what others there need.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
const ctx = vm.createContext({ console: { log() {}, info() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, URL, performance, setTimeout, clearTimeout, atob, btoa });
ctx.window = ctx.self = ctx.globalThis = ctx;
new vm.Script(source).runInContext(ctx);
const T = ctx.EaglerJvmTranslator;

/** An archive with stored entries: {name: string or bytes}. */
function zip(files) {
	const parts = [], index = [];
	let at = 0;
	for (const [name, value] of Object.entries(files)) {
		const n = Buffer.from(name), data = Buffer.from(value);
		const local = Buffer.alloc(30), entry = Buffer.alloc(46);
		local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
		entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24);
		entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42);
		parts.push(local, n, data); index.push(entry, n);
		at += 30 + n.length + data.length;
	}
	const dir = Buffer.concat(index), end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(index.length / 2, 8); end.writeUInt16LE(index.length / 2, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
	return new Uint8Array(Buffer.concat([...parts, dir, end]));
}
/** As much of a class file as the planner reads: a constant pool with these names. */
function classWith(...names) {
	const head = Buffer.from([0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 65, 0, names.length + 1]);
	return Buffer.concat([head, ...names.map(n => Buffer.concat([Buffer.from([1, 0, n.length]), Buffer.from(n)])), Buffer.alloc(14)]);
}
const SCREEN = { "a/Screen.class": classWith("net/minecraft/client/gui/screens/Screen") };
const mod = (id, more = {}, files = {}) => zip({ "fabric.mod.json": JSON.stringify({ schemaVersion: 1, id, version: "1.0.0", environment: "*", ...more }), ...files });
const jar = (name, bytes) => ({ filename: name + ".jar", bytes });
const carry = (...names) => ({ jars: names.map(n => ({ file: `META-INF/jars/${n}.jar` })) });
const status = (jars, side) => Object.fromEntries(T.planEngineMods(jars, { side }).map(r => [r.id, r.status]));

test("a mod that only draws screens stays out of the server, and the server engine off", () => {
	const jars = [jar("screens", mod("screens", {}, SCREEN))];
	assert.deepEqual(status(jars, "client"), { screens: "active" });
	assert.deepEqual(status(jars, "server"), { screens: "elsewhere" });
	assert.equal(T.engineJarsNeedServer(jars), false);
});

test("a jar around a set of modules loads on the server when the modules have something to do there", () => {
	// WorldWeaver: the outer mod is a menu and an icon, world generation is in the jars inside.
	const world = mod("weaver-world", { entrypoints: { main: ["a.World"] } }, { "data/weaver/worldgen/biome/a.json": "{}" });
	const mixed = mod("weaver-core", { mixins: ["core.json"] }, { "core.json": '{"package":"a","mixins":["AMixin"]}' });
	for (const inner of [world, mixed]) {
		const jars = [jar("weaver", mod("weaver", carry("inner"), { ...SCREEN, "META-INF/jars/inner.jar": inner }))];
		assert.deepEqual(status(jars, "server"), { weaver: "active" });
		assert.equal(T.engineJarsNeedServer(jars), true);
	}
	// Modules made for the client, and parts of Fabric API, do not count.
	const client = mod("weaver-ui", { environment: "client", mixins: ["ui.json"] }, { "ui.json": '{"package":"a","mixins":["AMixin"]}' });
	const api = mod("fabric-networking-api-v1", { mixins: ["net.json"] }, { "net.json": '{"package":"a","mixins":["AMixin"]}' });
	const jars = [jar("weaver", mod("weaver", carry("ui", "api"), { ...SCREEN, "META-INF/jars/ui.jar": client, "META-INF/jars/api.jar": api }))];
	assert.deepEqual(status(jars, "server"), { weaver: "elsewhere" });
	assert.equal(T.engineJarsNeedServer(jars), false);
});

test("a library the server's mods depend on is there for them, whatever it looks like", () => {
	const content = { "data/blocks/recipe/a.json": "{}" };
	const lib = mod("looks", {}, SCREEN);
	const blocks = mod("blocks", { depends: { looks: "1.x" } }, content);
	assert.deepEqual(status([jar("blocks", blocks), jar("looks", lib)], "server"), { blocks: "active", looks: "active" });
	// Inside another jar that would stay out, and under a name it only provides: BCLib finds WunderLib in WorldWeaver.
	const box = mod("box", carry("looks"), { ...SCREEN, "META-INF/jars/looks.jar": mod("looks", { provides: ["sight"] }, SCREEN) });
	assert.deepEqual(status([jar("box", box), jar("blocks", blocks)], "server"), { box: "active", blocks: "active" });
	const bySight = mod("blocks", { depends: { sight: "*" } }, content);
	assert.deepEqual(status([jar("box", box), jar("blocks", bySight)], "server"), { box: "active", blocks: "active" });
	// Not a word about it: still out. Not there at all: still missing.
	assert.deepEqual(status([jar("blocks", mod("blocks", {}, content)), jar("looks", lib)], "server"), { blocks: "active", looks: "elsewhere" });
	const [lone] = T.planEngineMods([jar("blocks", blocks)], { side: "server" });
	assert.equal(lone.status, "inactive");
	assert.match(lone.reason, /Needs looks, which is not installed/);
	// What is declared for the client alone stays there, as with Fabric Loader.
	assert.deepEqual(status([jar("blocks", blocks), jar("looks", mod("looks", { environment: "client" }, SCREEN))], "server"), { blocks: "active", looks: "elsewhere" });
});

test("what a loaded mod carries loads with it, without turning the server engine on by itself", () => {
	// Balm is a library; the key mapping library inside is for its client half.
	const keys = mod("keys", { mixins: ["keys.json"] }, { ...SCREEN, "keys.json": '{"package":"a","plugin":"a.Plugin","client":["AMixin"]}' });
	const balm = jar("balm", mod("balm", carry("keys"), { "data/balm/tags/a.json": "{}", "META-INF/jars/keys.jar": keys }));
	assert.equal(T.engineJarsNeedServer([balm]), false);
	// The mod inside counts as present for others on the server.
	const user = jar("user", mod("user", { depends: { keys: "*" } }, { "data/user/a.json": "{}" }));
	assert.deepEqual(status([balm, user], "server"), { balm: "active", user: "active" });
	assert.equal(T.engineJarsNeedServer([balm, user]), true);
});
