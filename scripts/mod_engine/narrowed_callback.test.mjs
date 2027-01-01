import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

// A callback whose unused target parameters are dropped must lose their per-parameter attributes too: Mixin walks them by
// index and fails with "Index 1 out of bounds for length 1" (Euphoria Patches, @Coerce Object info, ..., CallbackInfo ci).
test("narrowing a callback keeps only its last parameter's annotations and name", () => {
    const src = readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
    const at = src.indexOf("function stripMethodAnnotationsBinary(");
    assert.ok(at > 0);
    const end = src.indexOf("\nfunction ", at);
    const ctx = vm.createContext({
        decodeUtf8Bytes: (b) => new TextDecoder().decode(b),
        encodeUtf8Bytes: (t) => new TextEncoder().encode(t),
    });
    vm.runInContext(src.slice(at, end) + "\nglobalThis.__strip=stripMethodAnnotationsBinary;", ctx);

    const cp = [];
    const utf = (s) => { const b = new TextEncoder().encode(s); cp.push([1, b.length >> 8, b.length & 255, ...b]); return cp.length; };
    const u2 = (n) => [n >> 8 & 255, n & 255], attr = (name, body) => [...u2(utf(name)), 0, 0, ...u2(body.length), ...body];
    const A = utf("A"); cp.push([7, ...u2(A)]); const self = cp.length;
    const name = utf("f"), old = "(Ljava/lang/Object;ILA;)V", desc = utf(old), coerce = utf("LCoerce;"), key = utf("value"), text = utf("x");
    const ann = [...u2(coerce), ...u2(1), ...u2(key), 115, ...u2(text)];
    const names = ["a", "b", "ci"].map(utf);
    const attrs = [
        attr("RuntimeInvisibleParameterAnnotations", [3, ...u2(1), ...ann, ...u2(0), ...u2(2), ...ann, ...ann]),
        attr("MethodParameters", [3, ...names.flatMap((n) => [...u2(n), 0, 0])]),
    ];
    const head = (c) => [0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 61, ...u2(c.length + 1), ...c.flat()];
    const tail = [...u2(0x421), ...u2(self), ...u2(0), ...u2(0), ...u2(0), ...u2(1), ...u2(0x401), ...u2(name), ...u2(desc), ...u2(2), ...attrs.flat(), ...u2(0)];
    ctx.raw = new Uint8Array([...head(cp), ...tail]);
    ctx.key = "f" + old;
    const out = vm.runInContext('__strip(new Uint8Array(raw),new Map(),new Map([[key,"(LA;)V"]]))', ctx);

    const added = [1, 0, 6, ...new TextEncoder().encode("(LA;)V")];
    const indexOf = (s) => cp.findIndex((e) => e[0] === 1 && new TextDecoder().decode(new Uint8Array(e.slice(3))) === s) + 1;
    const want = [...head([...cp, added]), ...u2(0x421), ...u2(self), ...u2(0), ...u2(0), ...u2(0), ...u2(1), ...u2(0x401), ...u2(name), ...u2(cp.length + 1), ...u2(2),
        ...u2(indexOf("RuntimeInvisibleParameterAnnotations")), 0, 0, ...u2(3 + 2 * ann.length), 1, ...u2(2), ...ann, ...ann,
        ...u2(indexOf("MethodParameters")), 0, 0, 0, 5, 1, ...u2(names[2]), 0, 0, ...u2(0)];
    assert.deepEqual([...out], want);
});
