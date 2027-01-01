import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {readCommands} from "./commands.mjs";

// The game's event loop is of a class without entries, so mods reach it through the interfaces of the Netty it ships.
// A stand-in for one of those has no methods: sendPacket() then sent nothing and no world was ever entered.
test("stand-ins for Netty leave the interfaces the game ships alone", () => {
    const src = readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-bridge.js", import.meta.url), "utf8");
    const at = src.indexOf("function installNettyUdp("), end = src.indexOf("\n}\n", at) + 2;
    const install = ships => {
        const nativeClasses = new Map(), rt = {nativeClasses, invokeVirtual() {}, makeException: (c, m) => Error(m), registerNativeClass: (n, s) => nativeClasses.set(n, s)};
        if (ships) rt._engine = {hasFile: ships};
        vm.runInNewContext("var root=globalThis;" + src.slice(at, end) + "installNettyUdp(ctx)", {ctx: {rt}});
        return nativeClasses;
    };
    const names = ["EventExecutor", "EventExecutorGroup", "Future"].map(n => "io/netty/util/concurrent/" + n);
    const here = install(n => names.includes(n)), alone = install();
    for (const n of names) { assert.ok(!here.has(n), n); assert.ok(alone.has(n), n); }
    assert.ok(here.has("io/netty/channel/nio/NioEventLoopGroup"));
});

test("a command list takes known steps only", () => {
    const steps = ["/say a", {if: "entity @s"}, {wait: 5}, {shot: "a-1"}, {reopen: true}];
    assert.equal(readCommands(steps), steps);
    for (const bad of [[], ["say a"], [{}], [{wait: "1"}], [{shot: "../a"}], [{if: "a", wait: 1}], [{other: 1}]]) assert.throws(() => readCommands(bad));
});
