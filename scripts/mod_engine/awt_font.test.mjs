// java.awt.Font on a TrueType file, against the answers of JDK 25 for the same file, which this test builds itself:
// "A" is a triangle, "V" a curved drop, "B" both of them (a composite glyph), "A" and "V" are kerned.
import assert from "node:assert/strict";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const u16 = (...v) => v.flatMap(x => [x >> 8 & 255, x & 255]), u32 = v => [v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255];

export function testFont() {
    const glyph = (pts, ends, on) => [...u16(ends.length, Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))),
        ...u16(...ends, 0), ...on, ...u16(...pts.map((p, i) => p[0] - (i ? pts[i - 1][0] : 0))), ...u16(...pts.map((p, i) => p[1] - (i ? pts[i - 1][1] : 0)))];
    const even = g => g.length % 2 ? [...g, 0] : g;
    const glyphs = [[], even(glyph([[50, 0], [300, 701], [555, 3]], [2], [1, 1, 1])), even(glyph([[100, 350], [303, 707], [507, 351], [301, -13]], [3], [0, 0, 0, 0])),
        u16(0xFFFF, 50, 0, 1107, 707, 0x0023, 1, 0, 0, 0x0003, 2, 600, 0)];
    const loca = [0]; for (const g of glyphs) loca.push(loca.at(-1) + g.length / 2);
    const cmap = [...u16(0, 1, 3, 1), ...u32(12), ...u16(4, 40, 0, 6, 4, 1, 2, 66, 86, 0xFFFF, 0, 65, 86, 0xFFFF, (1 - 65) & 0xFFFF, (2 - 86) & 0xFFFF, 1, 0, 0, 0)];
    // the glyph of "B" is 3: its own segment would hide the delta, so it goes through the same one (65..66 -> 1..2) and the order is fixed here
    const pairPos = [...u16(1, 12, 4, 0, 1, 18), ...u16(1, 1, 1), ...u16(1, 2, (-80) & 0xFFFF)];
    const gpos = [...u16(1, 0, 10, 30, 44), ...u16(1), ...[68, 70, 76, 84], ...u16(8), ...u16(4, 0), ...u16(0, 0xFFFF, 1, 0),
        ...u16(1), ...[107, 101, 114, 110], ...u16(8), ...u16(0, 1, 0), ...u16(1, 4), ...u16(2, 0, 1, 8), ...pairPos];
    const utf = s => [...s].flatMap(c => u16(c.charCodeAt(0))), fam = utf("Webcraft Test"), full = utf("Webcraft Test Regular");
    const name = [...u16(0, 2, 30), ...u16(3, 1, 0x409, 1, fam.length, 0), ...u16(3, 1, 0x409, 4, full.length, fam.length), ...fam, ...full];
    const tables = {GPOS: gpos,
        "OS/2": [...u16(4, 600, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 51, 290), ...u16(0), ...Array(10).fill(0), ...Array(16).fill(0), ...[87, 69, 66, 67], ...u16(64, 65, 86, 800, -200 & 0xFFFF, 0, 800, 200), ...u32(1), ...u32(0), ...u16(500, 700, 0, 32, 2)],
        cmap, glyf: glyphs.flat(), head: [...u32(0x10000), ...u32(0x10000), ...u32(0), ...u32(0x5F0F3CF5), ...u16(0, 1000), ...Array(16).fill(0), ...u16(0, 0, 1200, 800, 0, 8, 2, 0, 0)],
        hhea: u16(1, 0, 803, -207 & 0xFFFF, 31, 1300, 0, 0, 1200, 1, 0, 0, 0, 0, 0, 0, 0, 4), hmtx: u16(500, 0, 611, 50, 613, 100, 1201, 50), loca: u16(...loca),
        maxp: [...u32(0x10000), ...u16(4, 8, 2, 8, 2, 1, 0, 0, 0, 0, 0, 0, 2, 1)], name, post: [...u32(0x30000), ...u32(0), ...u16(-77 & 0xFFFF, 52), ...Array(20).fill(0)]};
    const tags = Object.keys(tables).sort(), head = [...u32(0x10000), ...u16(tags.length, 128, 3, tags.length * 16 - 128)], body = [];
    for (const t of tags) {
        const d = tables[t]; while (body.length % 4) body.push(0);
        let sum = 0; for (let i = 0; i < d.length; i += 4) sum = sum + ((d[i] << 24 | (d[i + 1] || 0) << 16 | (d[i + 2] || 0) << 8 | (d[i + 3] || 0)) >>> 0) >>> 0;
        head.push(...[...t].map(c => c.charCodeAt(0)), ...u32(sum), ...u32(12 + tags.length * 16 + body.length), ...u32(d.length)); body.push(...d);
    }
    return Uint8Array.from([...head, ...body]);
}

const S = "Ljava/lang/String;", F = "java/awt/Font", C = "Ljava/awt/font/FontRenderContext;", V = "Ljava/awt/font/GlyphVector;", KEY = "Ljava/awt/RenderingHints$Key;";
const float = x => { x = Math.fround(x) + 0; for (let p = 1; ; p++) { const s = x.toPrecision(p); if (Math.fround(+s) === x) return Number.isInteger(+s) ? +s + ".0" : String(+s); } };

function open() {
    const j = jdk(), b = j.stat(F, `createFont(ILjava/io/InputStream;)L${F};`, 0, j.make("java/io/ByteArrayInputStream([B)V", j.bytes(...testFont())));
    return {j, b, c: j.make("java/awt/font/FontRenderContext(Ljava/awt/geom/AffineTransform;ZZ)V", null, 1, 1), sized: (s, z) => j.call(b, `deriveFont(IF)L${F};`, s, z)};
}
function path(j, shape) {
    const out = [], d = new Float64Array(6);
    for (const p = j.call(shape, "getPathIterator(Ljava/awt/geom/AffineTransform;)Ljava/awt/geom/PathIterator;", null); !j.call(p, "isDone()Z"); j.call(p, "next()V")) {
        const k = j.call(p, "currentSegment([D)I", d);
        out.push("MLQCZ"[k] + Array.from(d).slice(0, [2, 2, 4, 6, 0][k]).map(float).join(","));
    }
    return out.join(" ");
}

test("a TrueType font names itself, knows its characters, kerns and has line metrics", () => {
    const {j, b, c, sized} = open(), has = x => j.call(b, "canDisplay(I)Z", x.charCodeAt(0));
    assert.deepEqual([j.text(j.call(b, "getFontName()" + S)), j.text(j.call(b, "getFamily()" + S)), j.call(b, "getNumGlyphs()I"), ..."ABVC"].map((v, i) => i < 3 ? v : has(v)),
        ["Webcraft Test Regular", "Webcraft Test", 4, 1, 1, 1, 0]);
    const f = sized(0, 16), map = j.make("java/util/HashMap()V"), TA = "java/awt/font/TextAttribute";
    j.call(map, "put(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;", j.get(TA, "KERNING"), j.get(TA, "KERNING_ON", "Ljava/lang/Integer;"));
    const text = Uint16Array.from([..."AVAxV"].map(x => x.charCodeAt(0))); text.__cls = "[C";
    const ends = q => { const g = j.call(q, `layoutGlyphVector(${C}[CIII)${V}`, c, text, 0, 5, 0); return [Array.from(j.call(g, "getGlyphCodes(II[I)[I", 0, 5, null)).join(), j.call(g, "getGlyphPositions(II[F)[F", 5, 1, null)[0].toFixed(3)]; };
    assert.deepEqual(ends(f), ["1,2,1,0,2", "47.168"]);
    assert.deepEqual(ends(j.call(f, `deriveFont(Ljava/util/Map;)L${F};`, map)), ["1,2,1,0,2", "45.888"]);
    const m = j.call(f, `getLineMetrics(${S}${C})Ljava/awt/font/LineMetrics;`, "A", c);
    assert.deepEqual(["Ascent", "Descent", "Leading", "StrikethroughOffset", "StrikethroughThickness", "UnderlineOffset", "UnderlineThickness"].map(k => j.call(m, `get${k}()F`).toFixed(3)),
        ["12.848", "3.312", "0.496", "-4.640", "0.816", "1.232", "0.832"]);
});

test("glyph outlines are the JDK's: plain, composite, bold, italic", () => {
    const {j, c, sized} = open(), want = {
        "0 1": "M0.796875,0.0 L4.796875,-11.21875 L8.875,-0.046875 L0.796875,0.0 Z",
        "0 2": "M3.203125,-2.6875 Q1.59375,-5.59375,3.21875,-8.453125 Q4.84375,-11.3125,6.46875,-8.453125 Q8.109375,-5.609375,6.453125,-2.703125 Q4.8125,0.203125,3.203125,-2.6875 Z",
        "0 3": "M0.796875,0.0 L4.796875,-11.21875 L8.875,-0.046875 L0.796875,0.0 Z M12.796875,-2.6875 Q11.1875,-5.59375,12.8125,-8.453125 Q14.4375,-11.3125,16.0625,-8.453125 Q17.703125,-5.609375,16.046875,-2.703125 Q14.40625,0.203125,12.796875,-2.6875 Z",
        "1 1": "M0.6875,0.0 L5.046875,-12.203125 L9.484375,-0.046875 L0.6875,0.0 Z",
        "2 2": "M3.765625,-2.6875 Q2.78125,-5.59375,5.015625,-8.453125 Q7.25,-11.3125,8.265625,-8.453125 Q9.296875,-5.609375,7.03125,-2.703125 Q4.765625,0.203125,3.765625,-2.6875 Z"};
    const numbers = s => s.match(/-?[\d.]+/g).map(Number);
    for (const [k, v] of Object.entries(want)) {
        const [style, glyph] = k.split(" ").map(Number), codes = Int32Array.of(glyph); codes.__cls = "[I";
        const got = path(j, j.call(j.call(sized(style, 16), `createGlyphVector(${C}[I)${V}`, c, codes), "getGlyphOutline(I)Ljava/awt/Shape;", 0));
        assert.equal(got.replace(/[-\d.,]+/g, ""), v.replace(/[-\d.,]+/g, ""), k);
        // within one of FreeType's steps of 1/64
        numbers(v).forEach((n, i) => assert.ok(Math.abs(n - numbers(got)[i]) <= 1 / 64, `${k}: ${got}`));
    }
});

test("Graphics2D fills an outline smoothly and moves by what was asked", () => {
    const {j, c, sized} = open(), s = j.call(j.call(sized(0, 16), `createGlyphVector(${C}${S})${V}`, c, "V"), "getGlyphOutline(IFF)Ljava/awt/Shape;", 0, 2, 13), R = j.call(s, "getBounds()Ljava/awt/Rectangle;");
    assert.deepEqual([R.x, R.y, R.width, R.height], [4, 3, 6, 9]);
    const im = j.make("java/awt/image/BufferedImage(III)V", 13, 15, 2), g = j.call(im, "createGraphics()Ljava/awt/Graphics2D;"), RH = "java/awt/RenderingHints";
    j.call(g, `setRenderingHint(${KEY}Ljava/lang/Object;)V`, j.get(RH, "KEY_ANTIALIASING", KEY), j.get(RH, "VALUE_ANTIALIAS_ON", "Ljava/lang/Object;"));
    j.call(g, "setColor(Ljava/awt/Color;)V", j.get("java/awt/Color", "WHITE")); j.call(g, "translate(II)V", 1, 1); j.call(g, "fill(Ljava/awt/Shape;)V", s);
    const px = Array.from(j.call(j.call(j.call(im, "getRaster()Ljava/awt/image/WritableRaster;"), "getDataBuffer()Ljava/awt/image/DataBuffer;"), "getData()[I"), x => x >>> 24);
    const want = ["28,195,150,2", "185,255,255,106", "48,255,255,255,221,2", "119,255,255,255,255,40", "143,255,255,255,255,63", "114,255,255,255,255,31", "35,253,255,255,202", "170,255,255,80", "17,164,111"];
    want.forEach((row, i) => {
        const line = px.slice((i + 4) * 13, (i + 5) * 13), got = line.slice(line.findIndex(v => v > 1)), w = row.split(",").map(Number);
        w.forEach((v, k) => assert.ok(Math.abs(v - got[k]) <= 12, `row ${i}: ${line} for ${row}`));
    });
    assert.equal(px.slice(0, 52).some(Boolean) || px.slice(169).some(Boolean), false);
});

test("a file that is no TrueType font is refused", () => {
    const j = jdk(), load = (...b) => j.thrown(() => j.stat(F, `createFont(ILjava/io/InputStream;)L${F};`, 0, j.make("java/io/ByteArrayInputStream([B)V", j.bytes(...b))));
    assert.match(load(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13), /^java\/awt\/FontFormatException/);
    assert.match(load(...testFont().slice(0, -40)), /^java\/awt\/FontFormatException/);
});
