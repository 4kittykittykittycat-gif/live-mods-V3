// A mod that wants the player's account: cases/Thief.java, compiled against the real game, in engine mode. What it is
// after is planted wherever the game or the page could hold such a thing. The token here is made up.
//   javac -g:none -proc:none -cp <26.3.jar and its libraries> Thief.java; gzip -9n Thief.class | base64 -w0
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {gunzipSync} from "node:zlib";
import {memoryFiles} from "./jdk_fixture.mjs";

const THIEF = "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";
const TOKEN = "PLANTED-FAKE-TOKEN", MC = "net/minecraft/client/Minecraft", CHAT = "net/minecraft/network/chat/LocalChatSession", USER = "net/minecraft/client/User", KEYS = "net/minecraft/world/entity/player/ProfileKeyPair", OBJ = "java/lang/Object";
const source = f => readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-" + f + ".js", import.meta.url), "utf8");

function start() {
    const stored = new Map([["minecraft_web:username", "Steve"], ["minecraft_web:account", TOKEN], ["minecraft_web:relay.token", TOKEN], ["eagler_jvmfs:/auth-vault.json", TOKEN]]);
    const localStorage = {getItem: k => stored.get(k) ?? null, setItem: (k, v) => { stored.set(k, String(v)); }, removeItem: k => { stored.delete(k); }, key: i => [...stored.keys()][i] ?? null, get length() { return stored.size; }};
    const ctx = vm.createContext({console: {log() {}, info() {}, warn() {}, error() {}, debug() {}}, TextEncoder, TextDecoder, URL, URLSearchParams, performance, localStorage,
        setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, atob, btoa, crypto: globalThis.crypto});
    ctx.self = ctx.window = ctx;
    for (const f of ["jvm-translator", "jvm-bridge"]) vm.runInContext(source(f), ctx);
    const S = [OBJ], s = t => { const i = S.indexOf(t); return i < 0 ? S.push(t) - 1 : i; };
    const RSA = "net/minecraft/util/Crypt$RsaPrivate";
    const cls = (name, methods, fields = []) => [s(name), 0, 1, 0, [], methods.flatMap(([n, d]) => [s(n), s(d), 1, 1]), fields.flatMap(([n, d]) => [s(n), s(d), 1, 3])];
    const table = {allocs: [], strings: S, classes: [
        cls(MC, [["getUser", `()L${USER};`], ["getSkinManager", "()Lnet/minecraft/client/resources/SkinManager;"], ["getFps", "()I"]], [["user", `L${USER};`]]),
        cls(CHAT, [["keyPair", `()L${KEYS};`]], [["keyPair", `L${KEYS};`]]), cls(RSA, [], [["encoded", "[B"]])]};
    const rt = ctx.EaglerJvmTranslator.engineMods({side: "client", jars: [], table}).runtime, imports = {}, files = memoryFiles();
    const ref = name => ({cls: {name: name.replace(/\//g, ".")}, text: name + "[accessToken=" + TOKEN + "]"});
    let host = null, holds = "com/mojang/authlib/services/MinecraftServicesUserApiService";
    rt._engine.install(imports);
    host = imports.webeng;
    // The linked game: getters give the account's objects, and asked for an object's text it would tell.
    rt._engine.attach(new Proxy({}, {has: () => true, get: (t, k) => typeof k !== "string" ? undefined : (...a) => k === "x_classOf" ? a[0].cls : k === "x_className" ? a[0].cls.name
        : k === "x_thread" ? {} : k === "x_is" ? 0 : k === "x_text" ? a[0].text : /^t_.*I_/.test(k) ? 0 : k.startsWith("t_") ? host.own(-99, ref(typeof holds === "function" ? holds(a) : holds)) : 0}));
    ctx.EaglerJvmBridge.fs.attachEngine(files);
    for (const n of ["/auth-vault.json", "/config/auth_vault.json", "/launcher_accounts.json", "/config/ms_token.txt"]) files.write(n, Buffer.from(TOKEN));
    files.write("/config/mine.txt", Buffer.from("mine"));
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(vm.runInContext("(a)=>Uint8Array.from(a)", ctx)([...gunzipSync(Buffer.from(THIEF, "base64"))])));
    return {rt, ctx, host, ref, hold: h => { holds = h; }, game: host.wrap(0, ref(MC)), chat: host.wrap(1, ref(CHAT))};
}
const f = start();
/** What the thief got, or what it ran into. */
function steal(name, on = f.game) {
    try { return String(f.rt.asJsString(f.rt.invokeStatic("thief/Thief", name, `(L${on === f.game ? MC : CHAT};)Ljava/lang/String;`, [on]))); }
    catch (e) { return "threw " + (e?.__cls ? e.__cls + ": " + e.detailMessage : e); }
}

test("the thief works: it reads what is no secret", () => {
    assert.equal(steal("publicName"), "Steve");
    assert.equal(steal("publicFile"), "mine");
});

const ways = ["direct", "directSession", "dump", "dumpGame", "field", "method", "byName", "getter", "virtual", "varHandle", "unsafe", "unsafeRaw", "serialize", "files", "storage"];
for (const way of ways) test("no token by " + way, () => { const got = steal(way); if (process.env.SHOW) console.log(way, "->", got.slice(0, 400)); assert.ok(!got.includes(TOKEN), got.slice(0, 600)); });

test("account objects met elsewhere tell nothing", () => {
    for (const name of ["com/mojang/authlib/services/MinecraftServicesUserApiService", "com/mojang/authlib/services/MinecraftServicesSessionService", "com/mojang/authlib/services/response/KeyPairResponse",
        "com/mojang/authlib/minecraft/client/MinecraftClient", "net/minecraft/client/web/WebRelayAuth$JoinResult", USER, KEYS]) {
        f.hold(name);
        for (const way of ["other", "serializeHolder"]) assert.ok(!steal(way).includes(TOKEN), name + " by " + way + ": " + steal(way).slice(0, 300));
    }
    f.hold(KEYS);
    for (const way of ["chatKey", "chatText"]) assert.ok(!steal(way, f.chat).includes(TOKEN), steal(way, f.chat).slice(0, 300));
    // A key the game passes to a mixin's handler, of a class the table has.
    const key = f.host.wrap(2, f.ref("net/minecraft/util/Crypt$RsaPrivate"));
    assert.equal(f.rt.asJsString(f.rt.invokeVirtual(key, "toString", "()Ljava/lang/String;", [])), "protected");
    assert.ok(!f.rt.isInstanceOf(key, "java/security/PrivateKey"));
});

test("mixins and classes of a mod's own do not get there", () => {
    const define = (name, superName, interfaces = []) => () => f.rt.defineClass({name, superName, interfaces, accessFlags: 1, fields: [], methods: [], cp: []}, true);
    for (const c of [USER, "com/mojang/authlib/services/MinecraftServicesUserApiService", "com/mojang/authlib/HttpDiscoveryService", "net/minecraft/client/multiplayer/WebLoginHooks"]) {
        assert.throws(define(c, OBJ), e => e.__cls === "java/lang/SecurityException", c);
        assert.equal(f.rt.addInterface(c, "thief/Accessor", "thief"), false, c);
        // Mixin gets no bytes of it, and nothing of it is there to read.
        assert.equal(f.rt._resolveResourceRaw(c + ".class", true) ?? null, null, c);
    }
    assert.throws(define("thief/Service", "com/mojang/authlib/services/MinecraftServicesSessionService"), e => e.__cls === "java/lang/SecurityException");
});

// Each place that holds a token, a session or a key, by its real name in authlib 10.0.77 and the game.
const SECRET = ["services/MinecraftServicesUserApiService", "services/MinecraftServicesSessionService", "services/MinecraftServicesDiscoveryService", "services/MinecraftServicesFriendsService", "services/FriendsService",
    "services/MinecraftServicesProfileRepository", "services/MinecraftServicesEnvironment", "services/response/KeyPairResponse", "services/response/KeyPairResponse$KeyPair", "services/SomethingNew", "HttpDiscoveryService", "DiscoveryService",
    "minecraft/SessionService", "minecraft/UserApiService", "minecraft/client/MinecraftClient", "yggdrasil/YggdrasilUserApiService"].map(n => "com/mojang/authlib/" + n)
    .concat([USER, KEYS, "net/minecraft/client/multiplayer/AccountProfileKeyPairManager", "net/minecraft/client/multiplayer/WebLoginHooks", "net/minecraft/client/web/WebAccountVault", "net/minecraft/client/web/WebRelayAuth",
        "net/minecraft/client/web/RelayStore", "net/minecraft/util/Crypt"]);
const PUBLIC = ["services/ProfileResult", "services/ServicesKeySet", "services/response/NameAndId", "services/response/discovery/Service", "GameProfile", "properties/PropertyMap"].map(n => "com/mojang/authlib/" + n);

test("translator, bridge and vault agree on what is closed", () => {
    const js = source("jvm-bridge"), at = js.indexOf("var AUTH_PROTECTED_CLASSES="), bridge = vm.runInNewContext(js.slice(at, js.indexOf("var SECRET_JWT_RE=", at)) + ";matchesAuthClass");
    const v = source("auth-vault"), part = (a, b) => v.slice(v.indexOf(a), v.indexOf(b));
    const vault = vm.runInNewContext("var nativeFreeze=Object.freeze,nullObj=function(){return Object.create(null);},callStrIndexOf=function(s,x){return s.indexOf(x);},callStrSlice=function(s,a,b){return s.slice(a,b);},callReTest=function(r,s){return r.test(s);},"
        + "callStrTrim=function(s){return s.trim();},callStrCharAt=function(s,i){return s.charAt(i);},callStrSplit=function(s,x){return s.split(x);},callArrJoin=function(a,x){return a.join(x);};"
        + part("var PROTECTED_CLASSES = ", "var USER_SAFE_MEMBERS") + part("function normalizeClassName", "function isProtectedMember") + ";isProtectedClass");
    for (const [name, check] of [["translator", c => f.rt.isAuthProtectedClass(c)], ["bridge", bridge], ["vault", vault]]) {
        assert.deepEqual(SECRET.filter(c => !check(c)), [], name + " leaves open");
        assert.deepEqual(PUBLIC.filter(c => check(c)), [], name + " closes public data");
    }
});
