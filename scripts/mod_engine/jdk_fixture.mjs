// A runtime of the mod engine for tests of the JDK's stand-ins: no game, no mods, files in memory. Calls are written
// as in a class file, "getPort()I", and answers compared with what JDK 25 gave for the same call.
import {readFileSync} from "node:fs";
import vm from "node:vm";

const dir = new URL("../../target_teavm_263/wasm-gc/", import.meta.url);
const scripts = ["minecraft-web-jvm-translator.js", "minecraft-web-jvm-bridge.js"].map(f => new vm.Script(readFileSync(new URL(f, dir), "utf8"), {filename: f}));

/** The file operations of the engine (FileExports.java), in memory. */
export function memoryFiles() {
    const files = new Map(), dirs = new Map([["/", Date.now()]]);
    const clean = p => "/" + String(p).split("/").filter(s => s && s !== ".").join("/"), parent = k => k.slice(0, Math.max(1, k.lastIndexOf("/")));
    const make = k => dirs.has(k) || !files.has(k) && make(parent(k)) && !!dirs.set(k, Date.now());
    const names = k => [...files.keys(), ...dirs.keys()].filter(n => n !== k && parent(n) === k).map(n => n.slice(n.lastIndexOf("/") + 1));
    return {files, dirs,
        kind: p => files.has(clean(p)) ? 1 : dirs.has(clean(p)) ? 2 : 0,
        read: p => { const f = files.get(clean(p)); return f ? f.bytes.slice() : null; },
        write(p, bytes, append) {
            const k = clean(p), had = files.get(k);
            if (dirs.has(k) || !make(parent(k))) return 0;
            files.set(k, {bytes: Uint8Array.from(append && had ? [...had.bytes, ...bytes] : bytes), time: Date.now()});
            return 1;
        },
        list: p => dirs.has(clean(p)) ? names(clean(p)) : null,
        mkdirs: p => make(clean(p)) ? 1 : 0,
        remove(p) { const k = clean(p); return files.delete(k) || k !== "/" && dirs.has(k) && !names(k).length && dirs.delete(k) ? 1 : 0; },
        move(a, b) { const f = files.get(clean(a)); if (!f) return 0; files.delete(clean(a)); make(parent(clean(b))); files.set(clean(b), f); return 1; },
        size: p => files.get(clean(p))?.bytes.length ?? -1,
        modified: p => files.get(clean(p))?.time ?? dirs.get(clean(p)) ?? 0,
        owned: () => true, fail(p) { throw Error("not owned " + p); }};
}

export function jdk() {
    const logs = [], line = (...a) => logs.push(a.map(String).join(" "));
    const ctx = vm.createContext({console: {log: line, info: line, warn: line, error: line, debug() {}}, TextEncoder, TextDecoder, URL, URLSearchParams,
        performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, atob, btoa, Uint8Array, crypto: globalThis.crypto});
    ctx.self = ctx.window = ctx;
    ctx.__minecraftEngineMode = {table: {classes: [], allocs: [], strings: []}, ported: {}};
    for (const s of scripts) s.runInContext(ctx);
    const rt = ctx.EaglerJvmTranslator.getSharedRuntime(), files = memoryFiles();
    ctx.EaglerJvmBridge.fs.attachEngine(files);
    const split = s => [s.slice(0, s.indexOf("(")), s.slice(s.indexOf("("))];
    const array = (type, ...list) => { const a = rt._newObjectArray(type, list.length); list.forEach((v, i) => a[i] = v); return a; };
    const api = {rt, ctx, files, logs, array,
        /** make("java/net/URL(Ljava/lang/String;)V", "http://a/") */
        make(ctor, ...args) { const [c, d] = split(ctor); return rt.newInstance(c, d, args); },
        call(o, method, ...args) { const [n, d] = split(method); return rt.invokeVirtual(o, n, d, args); },
        /** stat("java/net/URL", "of(...)...", ...) */
        stat(c, method, ...args) { const [n, d] = split(method); return rt.invokeStatic(c, n, d, args); },
        get: (c, name, type = "L" + c + ";") => rt.getStatic(c, name, type),
        text: o => o === null ? null : rt.asJsString(rt.invokeVirtual(o, "toString", "()Ljava/lang/String;", [])),
        bytes: (...list) => { const a = rt._newPrimitiveArray(8, list.length); list.forEach((v, i) => a[i] = v); return a; },
        /** What the call throws, as "class: message". */
        thrown(f) { try { f(); } catch (e) { return e?.__cls ? e.__cls + ": " + e.detailMessage : String(e); } return "nothing"; },
        buffer: s => rt.invokeStatic("java/nio/ByteBuffer", "wrap", "([B)Ljava/nio/ByteBuffer;", [api.bytes(...Buffer.from(s))]),
        read(b) { rt.invokeVirtual(b, "flip", "()Ljava/nio/ByteBuffer;", []); let s = ""; while (rt.invokeVirtual(b, "hasRemaining", "()Z", [])) s += String.fromCharCode(rt.invokeVirtual(b, "get", "()B", []) & 255); return s; }};
    return api;
}
