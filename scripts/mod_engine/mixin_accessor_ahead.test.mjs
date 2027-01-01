// The accessors of all mods are prepared before the mods start. One that Mixin applied to nothing (its target is another
// mod, or the mod's plugin turned it down) is no failure as long as no code asks for it, as on a JVM.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8")
	.replace("function createEngineMixins(", "globalThis.createEngineMixins=createEngineMixins; function createEngineMixins(");
const ILLEGAL = "org/spongepowered/asm/mixin/transformer/throwables/IllegalClassLoadError";

/** interface <name> with @Mixin(targets = <target>) and a static @Invoker, as javac writes it. */
function accessor(name, target) {
	const pool = [], u2 = (n) => [n >> 8 & 255, n & 255], u4 = (n) => [...u2(n >>> 16), ...u2(n)];
	const add = (...b) => pool.push(b), utf = (s) => add(1, ...u2(Buffer.byteLength(s)), ...Buffer.from(s)), cls = (s) => add(7, ...u2(utf(s)));
	const me = cls(name), sup = cls("java/lang/Object"), vis = utf("RuntimeVisibleAnnotations"), inv = utf("RuntimeInvisibleAnnotations"), code = utf("Code");
	const mixin = utf("Lorg/spongepowered/asm/mixin/Mixin;"), targets = utf("targets"), t = utf(target), invoker = utf("Lorg/spongepowered/asm/mixin/gen/Invoker;"), m = utf("call"), d = utf("()V");
	const attr = (n, body) => [...u2(n), ...u4(body.length), ...body];
	return Uint8Array.from([0xCA, 0xFE, 0xBA, 0xBE, ...u4(61), ...u2(pool.length + 1), ...pool.flat(), ...u2(0x601), ...u2(me), ...u2(sup), ...u2(0), ...u2(0),
		...u2(1), ...u2(9), ...u2(m), ...u2(d), ...u2(2), ...attr(code, [...u2(0), ...u2(0), ...u4(1), 0xB1, ...u2(0), ...u2(0)]), ...attr(vis, [...u2(1), ...u2(invoker), ...u2(0)]),
		...u2(1), ...attr(inv, [...u2(1), ...u2(mixin), ...u2(1), ...u2(targets), 0x5B, ...u2(1), 0x73, ...u2(t)])]);
}

test("an accessor without a target is a failure only for code that asks for it", () => {
	const ctx = vm.createContext({ console: { log() {}, info() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, URL, performance, setTimeout, clearTimeout, atob, btoa });
	ctx.window = ctx.self = ctx.globalThis = ctx;
	new vm.Script(source).runInContext(ctx);
	const here = (b) => { ctx.b = [...b]; return vm.runInContext("Uint8Array.from(b)", ctx); };
	ctx.__minecraftMixinPack = here([87, 67, 80, 1, 0, 0, 0, 0, 0, 0, 0, 0]); // empty WCP
	const files = {
		"a.json": here(Buffer.from(JSON.stringify({ package: "a.mixin", mixins: ["Used", "Absent", "Broken"] }))),
		"a/mixin/Used.class": here(accessor("a/mixin/Used", "a.Here")), "a/mixin/Absent.class": here(accessor("a/mixin/Absent", "b.OtherMod")),
		"a/mixin/Broken.class": here(accessor("a/mixin/Broken", "a.Here")),
	};
	const asked = [], said = [];
	const rt = {
		_engine: { options: {}, isTable: () => false, restoreCallers() {}, classBytes: () => Uint8Array.of(1), answer() {} },
		nativeClasses: new Map(), _registerServiceProvider() {}, addMethod() {}, _invalidateCaches() {}, _resolveClassNoInit() {}, _classExists: () => false, newInstance: () => ({}),
		isAuthProtectedClass: () => false, getResourceBytes: (p) => files[p] || null, asJsString: String, getStatic: () => null, wrapException: (x) => x,
		invokeStatic: (o, m, d, a) => {
			if (m === "packages") return ["a.mixin."];
			if (m === "targets") return ["a.Here"];
			if (m !== "transform") return null;
			if (a[0].startsWith("a.")) asked.push(a[0]);
			if (a[0] === "a.mixin.Absent") throw { __cls: ILLEGAL, detailMessage: "Illegal classload request" };
			if (a[0] === "a.mixin.Broken") throw { __cls: "org/spongepowered/asm/mixin/gen/throwables/InvalidAccessorException", detailMessage: "No candidates" };
			return a[1];
		},
	};
	const mixins = ctx.createEngineMixins(rt, { side: "client", configs: [{ name: "a.json", mod: { id: "a", errors: [] }, level: 0 }], say: (s) => said.push(s) });
	mixins.arm();
	assert.deepEqual(asked, ["a.mixin.Used", "a.mixin.Absent", "a.mixin.Broken"]);
	assert.deepEqual(Array.from(mixins.dropped, (d) => d.target), ["a.mixin.Broken"], "a real failure still counts");
	assert.equal(said.length, 1);

	// Now a mod's code names it: Mixin is asked again and the answer is a failure.
	const raw = files["a/mixin/Absent.class"];
	assert.equal(rt._engine.options.transform("a/mixin/Absent", raw), raw);
	assert.deepEqual(Array.from(mixins.dropped, (d) => d.target), ["a.mixin.Broken", "a.mixin.Absent"]);
	assert.match(mixins.dropped[1].reason, /^IllegalClassLoadError: /);
});
