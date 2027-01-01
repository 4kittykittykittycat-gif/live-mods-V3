// The few things mods call in OSHI, ICU and LWJGL, and the ends of a SequencedMap, against the answers of OSHI 6.9.0, ICU4J 78.3,
// LWJGL 3.4.3 and JDK 25 for the same calls.
import assert from "node:assert/strict";
import test from "node:test";
import zlib from "node:zlib";
import {jdk} from "./jdk_fixture.mjs";

const S = "Ljava/lang/String;", O = "Ljava/lang/Object;", LOC = "Ljava/util/Locale;", ICU = "com/ibm/icu/text/", BB = "Ljava/nio/ByteBuffer;";

test("OSHI formats sizes, names an unknown platform and knows the processors the JVM knows", () => {
    const j = jdk(), f = (m, ...v) => v.map(x => j.stat("oshi/util/FormatUtil", m + "(J)" + S, BigInt(x)));
    assert.deepEqual(f("formatBytes", 0, 1, 1023, 1024, 1536, 1050000, 3221225473), ["0 bytes", "1 byte", "1023 bytes", "1 KiB", "1.5 KiB", "1.0 MiB", "3.0 GiB"]);
    assert.deepEqual(f("formatBytesDecimal", 1023, 3221225473), ["1.0 KB", "3.2 GB"]);
    assert.deepEqual(f("formatHertz", -1, 999, 1500, 2400000000), ["-1 Hz", "999 Hz", "1.5 KHz", "2.4 GHz"]);
    assert.equal(j.text(j.stat("oshi/SystemInfo", "getCurrentPlatform()Loshi/PlatformEnum;")), "UNKNOWN");
    const hw = j.call(j.make("oshi/SystemInfo()V"), "getHardware()Loshi/hardware/HardwareAbstractionLayer;"), cpu = j.call(hw, "getProcessor()Loshi/hardware/CentralProcessor;");
    const cores = j.call(j.stat("java/lang/Runtime", "getRuntime()Ljava/lang/Runtime;"), "availableProcessors()I");
    assert.equal(j.call(cpu, "getLogicalProcessorCount()I"), cores);
    assert.equal(j.call(j.call(cpu, "getPhysicalProcessors()Ljava/util/List;"), "size()I"), cores);
    assert.equal(j.call(j.call(cpu, "getProcessorIdentifier()Loshi/hardware/CentralProcessor$ProcessorIdentifier;"), "getName()" + S), "unknown");
});

test("ICU messages choose, count and quote", () => {
    const j = jdk(), box = v => typeof v === "number" ? Number.isInteger(v) ? j.stat("java/lang/Integer", "valueOf(I)Ljava/lang/Integer;", v) : j.stat("java/lang/Double", "valueOf(D)Ljava/lang/Double;", v) : v;
    j.stat("java/util/Locale", `setDefault(${LOC})V`, j.get("java/util/Locale", "US"));
    const f = (p, ...a) => j.stat(ICU + "MessageFormat", `format(${S}[${O})${S}`, p, j.array("java/lang/Object", ...a.map(box)));
    assert.equal(f("a {0} b {1} '{'x'}' it's {0}", 5, "z"), "a 5 b z {x} it's 5");
    assert.equal(f("{0} {1} {2}", 1234567, 1.23456, null), "1,234,567 1.235 null");
    assert.equal(f("{0} {3}", "x"), "x {3}");
    assert.deepEqual([0, 1, 2].map(n => f("{1,choice,0#Buckets|1#Bucket|1.0<Buckets}", "q", n)), ["Buckets", "Bucket", "Buckets"]);
    assert.deepEqual([0, 1, 2].map(n => f("{0,plural,=0{none}one{# item}other{# items of {1}}}", n, "k")), ["none", "1 item", "2 items of k"]);
    assert.equal(f("{0,plural,offset:1 =1{you}one{you and # other}other{you and # others}}", 2), "you and 1 other");
    assert.equal(f("{0,selectordinal,one{#st}two{#nd}other{#th}}", 2), "2nd");
    assert.equal(f("{0,select,a{A}other{O '#' #}}", "b"), "O '#' #");
    assert.equal(f("{0,number,integer} {1,number,percent} {2,number,#.##}", 3.7, 0.25, 1.239), "4 25% 1.24");
    for (const p of ["{0", "{0,plural,one{x}}"]) assert.match(j.thrown(() => f(p, 1)), /^java\/lang\/IllegalArgumentException/);
});

test("ICU's number format, collator, decimal and hour pattern", () => {
    const j = jdk(), us = j.get("java/util/Locale", "US"), nf = j.stat(ICU + "NumberFormat", `getInstance(${LOC})L${ICU}NumberFormat;`, us), num = v => j.call(nf, "format(D)" + S, v);
    assert.equal(num(1234.56789), "1,234.568");
    j.call(nf, "setMaximumFractionDigits(I)V", 2);
    assert.deepEqual([0.125, 0.135, -0.5].map(num), ["0.12", "0.14", "-0.5"]);
    const c = j.stat(ICU + "Collator", `getInstance(${LOC})L${ICU}Collator;`, us), cmp = (a, b) => j.call(c, `compare(${O}${O})I`, a, b);
    j.call(c, "setStrength(I)V", 1);
    j.call(c, "setNumericCollation(Z)V", 1);
    assert.deepEqual([cmp("A", "a"), cmp("e", "\u00e9"), cmp("x10", "x9")], [0, -1, 1]);
    const BD = "com/ibm/icu/math/BigDecimal";
    assert.equal(j.text(j.call(j.make(`${BD}(${S})V`, "2.345"), `setScale(II)L${BD};`, 2, 4)), "2.35");
    const hour = l => j.call(j.stat(ICU + "DateTimePatternGenerator", `getInstance(${LOC})L${ICU}DateTimePatternGenerator;`, j.get("java/util/Locale", l)), `getBestPattern(${S})${S}`, "j");
    assert.deepEqual([hour("US").replace("\u202f", " "), hour("GERMANY"), hour("UK")], ["h a", "HH", "HH"]);
});

test("LWJGL's bit helpers and a cleared buffer", () => {
    const j = jdk(), M = "org/lwjgl/system/MathUtil";
    assert.deepEqual([0, 1, 6, 8, -2147483648].map(v => j.stat(M, "mathIsPoT(I)Z", v)), [0, 1, 0, 1, 1]);
    assert.deepEqual([1, 5, 8, 1000].map(v => j.stat(M, "mathRoundPoT(I)I", v)), [1, 8, 8, 1024]);
    const b = j.stat("org/lwjgl/BufferUtils", "createIntBuffer(I)Ljava/nio/IntBuffer;", 4), IB = "Ljava/nio/IntBuffer;";
    for (let i = 0; i < 4; i++) j.call(b, "put(II)" + IB, i, 7);
    j.call(b, "position(I)" + IB, 2);
    j.stat("org/lwjgl/BufferUtils", `zeroBuffer(${IB})V`, b);
    assert.deepEqual([0, 1, 2, 3].map(i => j.call(b, "get(I)I", i)), [7, 7, 0, 0]);
});

test("stb writes images to a callback", () => {
    const j = jdk(), {rt} = j, MEM = "org/lwjgl/system/MemoryUtil", CB = "org/lwjgl/stb/STBIWriteCallback", got = [];
    rt.registerNativeClass("test/Out", {superName: CB, methods: {"<init>()V"() { rt.invokeSpecial(this, CB, "<init>", "()V", []); },
        "invoke(JJI)V"(u, p, n) { const b = j.stat(CB, "getData(JI)" + BB, p, n); got.push(Buffer.from(rt._buffers.bytesOf(b, b._pos, n))); }}});
    const px = Uint8Array.from({length: 2 * 3 * 3}, (_x, i) => i * 7), b = j.stat(MEM, "memAlloc(I)" + BB, px.length), to = j.call(j.make("test/Out()V"), "address()J"), from = (rt._buffers.putBytes(b, 0, px), j.stat(MEM, `memAddress(${BB})J`, b));
    const write = (k, d, ...more) => { got.length = 0; assert.equal(j.stat("org/lwjgl/stb/STBImageWrite", `nstbi_write_${k}_to_func(${d})I`, to, 0n, 2, 3, 3, from, ...more), 1); return Buffer.concat(got); };
    // The native library's bytes, without its run lengths.
    assert.equal(write("tga", "JJIIIJ").toString("hex"), "000002000000000000000000020003001800625b5477706938312a4d463f0e0700231c15");
    const bmp = write("bmp", "JJIIIJ");
    assert.equal(bmp.length, 54 + 3 * 8);
    assert.equal(bmp.readInt32LE(10), 54);
    const png = write("png", "JJIIIJI", 0), at = png.indexOf("IDAT"), rows = zlib.inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
    assert.equal(rows.length, 3 * 7);
    assert.deepEqual([...rows.subarray(0, 7)], [1, 0, 7, 14, 21, 21, 21]); // filter 1: what a pixel adds to the one before it
    assert.equal(write("jpg", "JJIIIJI", 90).subarray(0, 4).toString("hex"), "ffd8ffe0");
});

test("the ends of a LinkedHashMap can be looked at and taken", () => {
    const j = jdk(), E = "()Ljava/util/Map$Entry;", m = j.make("java/util/LinkedHashMap()V");
    for (const [k, v] of ["a1", "b2", "c3"]) j.call(m, `put(${O}${O})${O}`, k, v);
    assert.equal(j.text(j.call(m, "firstEntry" + E)), "a=1");
    assert.equal(j.text(j.call(m, "pollFirstEntry" + E)), "a=1");
    const last = j.call(m, "pollLastEntry" + E);
    assert.equal(j.text(last), "c=3");
    assert.equal(j.thrown(() => j.rt.invokeInterface(last, "java/util/Map$Entry", "setValue", `(${O})${O}`, ["x"])), "java/lang/UnsupportedOperationException: not supported");
    assert.equal(j.text(m), "{b=2}");
    j.call(m, "clear()V");
    assert.equal(j.call(m, "pollFirstEntry" + E), null);
});
