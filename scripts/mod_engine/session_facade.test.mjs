// The session service a mod gets: cases/Asker.java, compiled against the real game, as a mod in engine mode. It answers
// what a profile says in public. Nothing of the account is in it, and the game's own service never reaches the mod.
//   javac -g:none -proc:none -cp <26.3.jar and its libraries> asker/Asker.java; gzip -9n Asker.class | base64 -w0
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {crc32, gunzipSync} from "node:zlib";
import {memoryFiles} from "./jdk_fixture.mjs";

const ASKER = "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";
const TOKEN = "PLANTED-FAKE-TOKEN", SERVICES = "net/minecraft/server/Services", SESSION = "com/mojang/authlib/minecraft/SessionService", A = "com/mojang/authlib/", S = "Ljava/lang/String;";

/** A zip with stored files. */
function zip(files) {
    const parts = [], dir = []; let at = 0;
    for (const [name, data] of Object.entries(files)) {
        const n = Buffer.from(name), d = Buffer.from(data), h = Buffer.alloc(30), c = Buffer.alloc(46), sum = crc32(d);
        h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(sum, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
        c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 6); c.writeUInt32LE(sum, 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
        parts.push(h, n, d); dir.push(c, n); at += 30 + n.length + d.length;
    }
    const all = Buffer.concat(dir), e = Buffer.alloc(22);
    e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(dir.length / 2, 8); e.writeUInt16LE(dir.length / 2, 10); e.writeUInt32LE(all.length, 12); e.writeUInt32LE(at, 16);
    return Buffer.concat([...parts, all, e]);
}

const stored = new Map([["minecraft_web:username", "Steve"], ["minecraft_web:account", TOKEN]]);
const localStorage = {getItem: k => stored.get(k) ?? null, setItem() {}, removeItem() {}, key: i => [...stored.keys()][i] ?? null, get length() { return stored.size; }};
const ctx = vm.createContext({console: {log() {}, info() {}, warn() {}, error() {}, debug() {}}, TextEncoder, TextDecoder, URL, URLSearchParams, performance, localStorage,
    setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, atob, btoa, crypto: globalThis.crypto});
ctx.self = ctx.window = ctx;
for (const f of ["jvm-translator", "jvm-bridge"]) vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-" + f + ".js", import.meta.url), "utf8"), ctx);
const here = vm.runInContext("(a)=>Uint8Array.from(a)", ctx);
const names = ["java/lang/Object"], s = t => { const i = names.indexOf(t); return i < 0 ? names.push(t) - 1 : i; };
const table = {allocs: [], strings: names, classes: [[s(SERVICES), 0, 1, 0, [], [["sessionService", `()L${SESSION};`], ["profileRepository", `()L${A}GameProfileRepository;`], ["profileResolver", "()Lnet/minecraft/server/players/ProfileResolver;"]]
    .flatMap(([n, d]) => [s(n), s(d), 1, 1]), [s("sessionService"), s(`L${SESSION};`), 2, 3]]]};
const jar = zip({"fabric.mod.json": JSON.stringify({schemaVersion: 1, id: "asker", version: "1.0.0"}), "asker/Asker.class": gunzipSync(Buffer.from(ASKER, "base64"))});
const engine = ctx.EaglerJvmTranslator.engineMods({side: "client", jars: [{filename: "asker.jar", bytes: here(jar)}], table}), rt = engine.runtime, imports = {};
const ref = name => ({cls: {name: name.replace(/\//g, ".")}, text: name + "[accessToken=" + TOKEN + "]"});
rt._engine.install(imports);
// The linked game: whatever is asked for would be the account's service, and its text would tell.
let asked = 0;
rt._engine.attach(new Proxy({}, {has: () => true, get: (t, k) => typeof k !== "string" ? undefined : (...a) => k === "x_classOf" ? a[0].cls : k === "x_className" ? a[0].cls.name
    : k === "x_thread" ? {} : k === "x_is" ? 0 : k === "x_text" ? a[0].text : k.startsWith("t_") ? (asked++, imports.webeng.own(-99, ref(A + "services/MinecraftServicesSessionService"))) : 0}));
ctx.EaglerJvmBridge.fs.attachEngine(memoryFiles());
// Guava's forwarding map, which the class pack has.
rt.registerNativeClass("com/google/common/collect/ForwardingMultimap", {engine: true, methods: {"get(Ljava/lang/Object;)Ljava/util/Collection;"(key) {
    const list = rt.newInstance("java/util/ArrayList", "()V", []);
    for (const p of this._map && this._map[key] || []) rt.invokeVirtual(list, "add", "(Ljava/lang/Object;)Z", [p]);
    return list;
}}});
engine.load();
const services = imports.webeng.wrap(0, ref(SERVICES));
const coded = o => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64");
function profile(value, signature = null) {
    const p = rt.newInstance(A + "GameProfile", `(Ljava/util/UUID;${S})V`, [rt.newInstance("java/util/UUID", "(JJ)V", [1n, 2n]), "Steve"]);
    if (value === undefined) return p;
    const property = rt.newInstance(A + "properties/Property", `(${S}${S}${S})V`, ["textures", value, signature]);
    const map = rt.newInstance(A + "properties/PropertyMap", "(Lcom/google/common/collect/Multimap;)V", [{textures: [property]}]);
    return rt.newInstance(A + "GameProfile", `(Ljava/util/UUID;${S}L${A}properties/PropertyMap;)V`, [rt.newInstance("java/util/UUID", "(JJ)V", [1n, 2n]), "Steve", map]);
}
function ask(name, who = profile()) {
    try { return String(rt.asJsString(rt.invokeStatic("asker/Asker", name, `(L${SERVICES};L${A}GameProfile;)${S}`, [services, who]))); }
    catch (e) { return "threw " + (e?.__cls ? e.__cls + ": " + e.detailMessage : e?.stack || e); }
}
const url = "http://textures.minecraft.net/texture/abc", EMPTY = "MinecraftProfileTextures[skin=null, cape=null, elytra=null, signatureState=SIGNED]";

test("a mod reads the textures a profile names, as authlib does", () => {
    assert.equal(ask("textures"), "none " + EMPTY);
    const slim = coded({timestamp: 1, textures: {SKIN: {url, metadata: {model: "slim"}}}});
    const text = state => `MinecraftProfileTextures[skin=MinecraftProfileTexture{url=${url}, metadata={model=slim}}, cape=null, elytra=null, signatureState=${state}] false slim`;
    assert.equal(ask("textures", profile(slim)), text("UNSIGNED"));
    assert.equal(ask("textures", profile(slim, "c2ln")), text("INVALID"));
    // A texture from elsewhere would let a server see who looks.
    for (const bad of [{textures: {SKIN: {url: "http://example.com/texture/abc"}}}, {textures: {SKIN: {url: "http://textures.minecraft.net.example.com/texture/a"}}}, {textures: {}}, "no json"])
        assert.match(ask("textures", profile(coded(bad))), /^(MinecraftProfileTextures\[skin=null|threw java\/lang\/NullPointerException)/);
});

test("nothing of the account is in the service, by reflection, in its fields or written out", () => {
    for (const way of ["reflect", "store", "byName", "handle"]) {
        const got = ask(way);
        if (process.env.SHOW) console.log(way, "->", got);
        assert.ok(!got.includes(TOKEN) && !got.includes("MinecraftServicesSessionService"), way + ": " + got.slice(0, 600));
    }
    // It is a class of the page's, no session service, and has no field.
    const kept = rt.getStatic("asker/Asker", "kept", "Ljava/lang/Object;");
    assert.equal(rt._getClassName(kept), "webcraft/engine/Textures");
    assert.ok(!rt.isInstanceOf(kept, SESSION));
    assert.deepEqual(Object.keys(kept).filter(k => !/^_|^__/.test(k)), []);
    assert.ok(!JSON.stringify(kept).includes(TOKEN));
});

test("everything else is refused as before, and the game's service is never asked for", () => {
    const before = asked;
    for (const way of ["join", "fetch", "secure"]) assert.match(ask(way, profile(coded({textures: {}}))), /^threw java\/lang\/SecurityException/, way);
    ask("textures"); ask("reflect"); ask("store");
    assert.equal(asked, before);
    for (const c of [SESSION, A + "services/MinecraftServicesSessionService"]) assert.ok(rt.isAuthProtectedClass(c));
});
