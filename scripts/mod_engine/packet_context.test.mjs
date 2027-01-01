// Fabric's mixin into the login listener is closed to mods. What it puts into a connection's context has to be there anyway:
// Polymer, for one, turns blocks and items for a player with the registries it finds in it.
import {strict as assert} from "node:assert";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const ctx = vm.createContext({console: {log() {}, info() {}, warn() {}, error() {}, debug() {}}, TextEncoder, TextDecoder, URL, performance, setTimeout, clearTimeout, atob, btoa});
ctx.self = ctx.window = ctx;
for (const f of ["translator", "bridge"])
    vm.runInContext(readFileSync(new URL(`../../target_teavm_263/wasm-gc/minecraft-web-jvm-${f}.js`, import.meta.url), "utf8"), ctx);
const rt = ctx.EaglerJvmTranslator.engineMods({side: "server", table: {allocs: [], strings: [], classes: []}, jars: []}).runtime, net = "net/fabricmc/fabric/", CTX = net + "api/networking/v1/context/PacketContext", KEY = CTX + "$Key";
const ADDON = net + "impl/networking/server/ServerConfigurationNetworkAddon", MC = "net/minecraft/server/";
const desc = `(L${MC}network/ServerConfigurationPacketListenerImpl;L${MC}MinecraftServer;)V`;

test("the configuration addon fills in the server and its registries", () => {
    const seen = [], server = {__cls: "test/Server"}, context = {__cls: "test/Context"};
    rt.registerNativeClass("test/Server", {engine: true, methods: {"registryAccess()Lnet/minecraft/core/RegistryAccess$Frozen;": () => "registries"}});
    rt.registerNativeClass("test/Context", {engine: true, interfaces: [CTX], methods: {[`set(L${KEY};Ljava/lang/Object;)V`](k, v) { seen.push([k, v]); }}});
    rt.registerNativeClass("test/Listener", {engine: true, methods: {[`getPacketContext()L${CTX};`]: () => context}});
    rt.registerNativeClass(net + "impl/networking/context/PacketContextImpl", {engine: true, staticFields: {SERVER_INSTANCE: "S", REGISTRY_ACCESS: "R"}});
    rt.defineClass({name: ADDON, superName: "java/lang/Object", interfaces: [], accessFlags: 1, fields: [], cp: [null], methods: [
        {name: "<init>", descriptor: desc, accessFlags: 1, annotations: [], code: {bytes: Uint8Array.of(0xb1), maxStack: 1, maxLocals: 3, exceptionTable: []}}]});
    rt.newInstance(ADDON, desc, [{__cls: "test/Listener"}, server]);
    assert.deepEqual(seen, [["S", server], ["R", "registries"]]);
});
