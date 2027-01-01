// LWJGL's stb_truetype and stb_rect_pack against the answers of the native library (LWJGL 3.4.3 on JDK 25) for the same bytes.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = (name) => fs.readFileSync(new URL("../../target_teavm_263/wasm-gc/" + name, import.meta.url), "utf8");
function runtime() {
	const ctx = vm.createContext({ console: { log() {}, info() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, performance, setTimeout, clearTimeout, atob, btoa, URL });
	ctx.window = ctx.self = ctx.globalThis = ctx;
	for (const name of ["minecraft-web-jvm-translator.js", "minecraft-web-jvm-bridge.js"]) vm.runInContext(source(name), ctx);
	return ctx.EaglerJvmTranslator.getSharedRuntime();
}

const shorts = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; };
const long = (v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b; };
/** One contour as TrueType stores it: [x, y, on the curve]. */
function glyph(contours) {
	const all = contours.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
	let end = -1, px = 0, py = 0;
	const ends = contours.map((c) => (end += c.length)), dx = [], dy = [];
	for (const [x, y] of all) { dx.push(x - px); dy.push(y - py); px = x; py = y; }
	return Buffer.concat([shorts(contours.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), ...ends, 0),
		Buffer.from(all.map((p) => p[2])), shorts(...dx), shorts(...dy), Buffer.alloc(all.length % 2)]);
}
/** A (lines, with a hole), O (curves that start off the curve), B (O halved and moved, and A) and a space, with a kern table. */
function font() {
	const glyphs = [Buffer.alloc(0), glyph([[[0, 0, 1], [300, 700, 1], [600, 0, 1], [480, 0, 1], [300, 430, 1], [120, 0, 1]], [[200, 200, 1], [400, 200, 1], [300, 320, 1]]]),
		glyph([[[50, 350, 0], [50, 700, 0], [300, 710, 1], [560, 700, 0], [550, 350, 1], [540, -10, 0], [300, -10, 1], [60, -20, 0]]]),
		Buffer.concat([shorts(-1, 0, -10, 650, 710), shorts(0x2b, 2, 90, -35, 0x2000), shorts(0x02, 1), Buffer.from([10, 0xfb])]), Buffer.alloc(0)];
	let at = 0;
	const loca = [0, ...glyphs.map((g) => (at += g.length) / 2)];
	const cmap = Buffer.concat([shorts(0, 1, 3, 1), long(12), shorts(4, 48, 0, 8, 8, 2, 0, 32, 66, 79, 0xffff, 0, 32, 65, 79, 0xffff, 4 - 32, 0, 2 - 79, 1, 0, 6, 0, 0, 1, 3)]);
	const head = Buffer.alloc(54);
	shorts(0, -20, 650, 710).copy(head, 36);
	head.writeUInt16BE(1000, 18);
	const hhea = Buffer.alloc(36);
	shorts(900, -250, 30).copy(hhea, 4);
	hhea.writeUInt16BE(4, 34);
	const tables = [["cmap", cmap], ["glyf", Buffer.concat(glyphs)], ["head", head], ["hhea", hhea], ["hmtx", shorts(500, 0, 600, 0, 610, 50, 660, 10, 5)],
		["kern", shorts(0, 1, 0, 32, 1, 3, 0, 0, 0, 1, 2, -40, 2, 1, -35, 3, 3, 12)], ["loca", shorts(...loca)], ["maxp", shorts(1, 0, 5)]];
	let off = 12 + tables.length * 16;
	const records = tables.map(([tag, b]) => { const r = Buffer.concat([Buffer.from(tag), long(0), long(off), long(b.length)]); off += b.length + 3 & ~3; return r; });
	return Buffer.concat([long(0x10000), shorts(tables.length, 0, 0, 0), ...records, ...tables.map(([, b]) => Buffer.concat([b, Buffer.alloc(-b.length & 3)]))]);
}

const TT = "org/lwjgl/stb/STBTruetype", INFO = "Lorg/lwjgl/stb/STBTTFontinfo;", IB = "Ljava/nio/IntBuffer;", BB = "Ljava/nio/ByteBuffer;";
const hex = (rt, b) => b === null ? null : Buffer.from(rt._buffers.bytesOf(b, b._pos, b._limit - b._pos)).toString("hex");
function open(rt) {
	const info = rt.invokeStatic("org/lwjgl/stb/STBTTFontinfo", "create", `()${INFO}`, []), bytes = font();
	const b = rt._buffers.allocate(0, bytes.length + 3);
	rt._buffers.putBytes(b, 3, bytes);
	b._pos = 3;
	assert.equal(rt.invokeStatic(TT, "stbtt_InitFont", `(${INFO}${BB})Z`, [info, b]), 1);
	return info;
}

test("stb_truetype reads metrics, kerning and bitmaps as the native library does", () => {
	const rt = runtime(), info = open(rt), out = [0, 1, 2, 3].map(() => rt._buffers.allocate(3, 1)), read = () => out.map((b) => b._arr[0]);
	const call = (n, d, a) => rt.invokeStatic(TT, n, d, [info, ...a]);
	call("stbtt_GetFontVMetrics", `(${INFO}${IB}${IB}${IB})V`, out.slice(0, 3));
	assert.deepEqual(read().slice(0, 3), [900, -250, 30]);
	call("stbtt_GetCodepointHMetrics", `(${INFO}I${IB}${IB})V`, [79, out[0], null]);
	assert.equal(read()[0], 610);
	const kern = (a, b) => call("stbtt_GetCodepointKernAdvance", `(${INFO}II)I`, [a.charCodeAt(0), b.charCodeAt(0)]);
	assert.deepEqual([kern("A", "O"), kern("O", "A"), kern("B", "B"), kern("A", "A")], [-40, -35, 12, 0]);
	const scale = call("stbtt_ScaleForPixelHeight", `(${INFO}F)F`, [11]);
	const draw = (c) => hex(rt, call("stbtt_GetCodepointBitmap", `(${INFO}FFI${IB}${IB}${IB}${IB})${BB}`, [0, scale, c, ...out]));
	assert.equal(draw(65), "00002d0800000000a46100000018f8cf000000809edd3d0006e7661daa005bc51601f21dc85b00009e86");
	assert.deepEqual(read(), [6, 7, 0, -7]);
	assert.equal(draw(66), "00001c12000000000086750000000009ebdf0300000062bacc50000000cf2703bd00005aff1d15ec2c00ffff00008a99000c0c0000040a00");
	assert.equal(draw(79), "0169ae7a0e004cffffffc70083fffffff90880ffffffff337cfffffffc0f65ffffffcc000bc8fac83e00000008000000");
	assert.equal(draw(32), null);
	const arrays = [0, 0, 0, 0].map(() => rt._newPrimitiveArray(10, 1));
	const field = (c) => hex(rt, call("stbtt_GetCodepointSDF", `(${INFO}FIIBF[I[I[I[I)${BB}`, [call("stbtt_ScaleForPixelHeight", `(${INFO}F)F`, [9]), c, 2, -76, 40, ...arrays])) + " " + arrays.map((a) => a[0]);
	assert.equal(field(65), "0628465c62563d1e00163b5f7e8a7654300b264a6f94ae89643f1a355a7fa4bd99744f2a456a8fb4bca8845f3a557a9ec3afb8936f4a6589aeb6b1c1a37e5a7499bea78db2b38e697497a0957d9da08e695f7478736577786f56 9,10,-2,-8");
	assert.equal(field(79), "2e475963665f50391d49677d8a8d857156365d819fb1b5a98e6d49678fb6d7ddc6a27c556890b8e0fad3ab835b678fb7dffbd3ab835b678fb6def1cda67f576389aec8cab998744e557692a1a29880613f3e5a6f797b7361482922394951534d3f2a0f 9,11,-2,-8");
});

test("stb_rect_pack places boxes where the native library does", () => {
	const rt = runtime(), S = "org/lwjgl/stb/", sizes = [[30, 20], [17, 40], [0, 5], [25, 25], [40, 12], [9, 9], [33, 18], [21, 31], [64, 7], [12, 50]];
	const make = (n, k) => rt.invokeStatic(S + n, "malloc", k === undefined ? `()L${S}${n};` : `(I)L${S}${n}$Buffer;`, k === undefined ? [] : [k]);
	const pack = (w, h, nodes, heuristic) => {
		const rects = make("STBRPRect", sizes.length), ctx = make("STBRPContext"), at = (i) => rt.invokeVirtual(rects, "get", "(I)Lorg/lwjgl/system/Struct;", [i]);
		sizes.forEach(([a, b], i) => rt.invokeVirtual(at(i), "set", `(IIIIIZ)L${S}STBRPRect;`, [i, a, b, 0, 0, 0]));
		rt.invokeStatic(S + "STBRectPack", "stbrp_init_target", `(L${S}STBRPContext;IIL${S}STBRPNode$Buffer;)V`, [ctx, w, h, make("STBRPNode", nodes)]);
		rt.invokeStatic(S + "STBRectPack", "stbrp_setup_heuristic", `(L${S}STBRPContext;I)V`, [ctx, heuristic]);
		const all = rt.invokeStatic(S + "STBRectPack", "stbrp_pack_rects", `(L${S}STBRPContext;L${S}STBRPRect$Buffer;)I`, [ctx, rects]);
		const get = (i, n, t) => rt.invokeVirtual(at(i), n, t, []);
		return [all, ...sizes.map((_, i) => get(i, "was_packed", "()Z") ? get(i, "x", "()I") + "," + get(i, "y", "()I") : "-")].join(" ");
	};
	assert.equal(pack(64, 100, 64, 0), "1 0,56 12,0 0,0 29,31 0,76 40,74 30,56 29,0 0,88 0,0");
	assert.equal(pack(70, 90, 20, 1), "0 22,56 12,0 0,0 29,31 14,76 54,0 - 29,0 - 0,0");
});

test("stb_image_resize2 scales pixels to the native library's bytes, colours by their alpha", () => {
	const rt = runtime(), MEM = "org/lwjgl/system/MemoryUtil", RS = "org/lwjgl/stb/STBImageResize";
	const px = Uint8Array.from({ length: 3 * 3 * 4 }, (_x, i) => i % 4 === 3 ? (i % 3 ? 255 : 0) : i * 29);
	const run = (kind, w, h, layout) => {
		const a = rt.invokeStatic(MEM, "memAlloc", `(I)${BB}`, [px.length]), b = rt.invokeStatic(MEM, "memAlloc", `(I)${BB}`, [w * h * 4]);
		rt._buffers.putBytes(a, 0, px);
		rt.invokeStatic(RS, "stbir_resize_uint8_" + kind, `(${BB}III${BB}IIII)${BB}`, [a, 3, 3, 0, b, w, h, 0, layout]);
		return hex(rt, b);
	};
	assert.equal(run("linear", 2, 2, 4), "95b67659a55653ff65824159769491ff");
	assert.equal(run("linear", 2, 2, 5), "48676359a75753ff87a4a059759490ff");
	assert.equal(run("linear", 4, 2, 4), "1936580093c27aa79d8564ffaf1d3fff9bb8da00638037a76e8c6bff809fc1ff");
	assert.equal(run("linear", 3, 3, 4), Buffer.from(px).toString("hex"));
});

test("stb_image_resize2 resizes as the native library does", () => {
	const rt = runtime(), BB = "Ljava/nio/ByteBuffer;", STB = "org/lwjgl/stb/STBImageResize", alloc = (n) => rt.invokeStatic("org/lwjgl/system/MemoryUtil", "memAlloc", "(I)" + BB, [n]);
	const address = (b) => rt.invokeStatic("org/lwjgl/system/MemoryUtil", "memAddress", "(" + BB + ")J", [b]);
	for (const [w, h, ow, oh, layout, srgb, want] of [
		[16, 16, 5, 3, 4, 0, "8f776a6e677a9b69787d898d7f9094727d8c7492886d7d656e95697b8195a27d75808174728177837870867686766a589791877081816f7c8e768c68"],
		[16, 16, 5, 3, 4, 1, "ad94806e8698aa699492998d9d9ea6728daa9392a582936589a7817b9aabb17d8f9595748ca0908394829d769e958658adab9f70999a8c7c9f97a468"],
		[6, 6, 11, 4, 9, 0, "071a3d424e8a46a337991b63253abc75dd8fd245a31932216e4d849885777d28b816d41b99276947568852abbc6dbb86bbabba621300de3ad384d1528a303b552b6c55e456e357dc56a54d63326b278332753e7a3cac3bc9"]]) {
		const n = layout === 9 ? 2 : layout, kind = srgb ? "srgb" : "linear", bytes = new Uint8Array(w * h * n), from = alloc(bytes.length), to = alloc(ow * oh * n);
		for (let i = 0, s = 12345; i < bytes.length; i++) { s = (Math.imul(s, 1103515245) + 12345) | 0; const v = (s >>> 16) & 255; bytes[i] = i % n === n - 1 && v < 90 ? 0 : v; }
		rt._buffers.putBytes(from, 0, bytes);
		rt.invokeStatic(STB, "nstbir_resize_uint8_" + kind, "(JIIIJIIII)J", [address(from), w, h, 0, address(to), ow, oh, 0, layout]);
		const got = rt._buffers.bytesOf(to, 0, ow * oh * n), expected = Buffer.from(want, "hex");
		for (let i = 0; i < expected.length; i++) assert.ok(Math.abs(got[i] - expected[i]) <= srgb, `${w}x${h} to ${ow}x${oh} ${kind}, byte ${i}: ${got[i]}, not ${expected[i]}`);
	}
});
