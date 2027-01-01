// The native libraries that come with this page, asked the way a mod's JNI classes ask them: SQLite (answers compared with
// SQLite 3.45 and its own file read back) and Zstandard (against the library in Node).
import {strict as assert} from "node:assert";
import test from "node:test";
import zlib from "node:zlib";
import {jdk} from "./jdk_fixture.mjs";

const api = jdk(), {rt, files, bytes} = api, enc = s => bytes(...Buffer.from(s));
// A mod carries the classes in a package of its own.
const native = (cls, name, descriptor = "") => rt._jniFunction({name: cls}, {name, descriptor});
const array = d => { const a = rt._newPrimitiveArray(8, d.length); for (let i = 0; i < d.length; i++) a[i] = d[i] << 24 >> 24; return a; }, plain = a => Buffer.from(Uint8Array.from(a, x => x & 255));
const DB = "some_mod/sqlite/core/NativeDB";
class Db {
    constructor(path) { this.__cls = DB; this.throwex = code => { throw Object.assign(new Error(this.ask("errmsg_utf8")), {code}); }; this.call("_open_utf8", enc(path), 6); }
    call(name, ...args) { return native(DB, name).apply(this, args); }
    ask(name, ...args) { const b = this.call(name, ...args); return b === null ? null : Buffer.from(Int8Array.from({length: rt.invokeVirtual(b, "remaining", "()I", [])}, () => rt.invokeVirtual(b, "get", "()B", []))).toString(); }
    /** The rows of a statement, each value by its type. */
    sql(text, ...params) {
        const p = this.call("prepare_utf8", enc(text)), rows = [];
        params.forEach((v, i) => assert.equal(v === null ? this.call("bind_null", p, i + 1) : typeof v === "string" ? this.call("bind_text_utf8", p, i + 1, enc(v)) : Number.isInteger(v) ? this.call("bind_long", p, i + 1, BigInt(v)) : typeof v === "number" ? this.call("bind_double", p, i + 1, v) : this.call("bind_blob", p, i + 1, bytes(...v)), 0));
        for (let r; (r = this.call("step", p)) !== 101;) {
            if (r !== 100) { const m = this.ask("errmsg_utf8"); this.call("finalize", p); throw Object.assign(new Error(m), {code: r}); }
            rows.push(Array.from({length: this.call("column_count", p)}, (_, i) => [, () => Number(this.call("column_long", p, i)), () => this.call("column_double", p, i), () => this.ask("column_text_utf8", p, i), () => [...this.call("column_blob", p, i)].map(x => x & 255), () => null][this.call("column_type", p, i)]()));
        }
        this.call("finalize", p); return rows;
    }
    close() { this.call("_close"); }
}
const invoke = rt.invokeVirtual;
rt.invokeVirtual = function (o, name, ...rest) { return o instanceof Db && name === "throwex" ? o.throwex(rest[1][0]) : invoke.call(this, o, name, ...rest); };
const field = rt.putField; rt.putField = function (o, c, n, d, v) { if (o instanceof Db || o instanceof Stream) o[n] = v; else field.apply(this, arguments); };
const getField = rt.getField; rt.getField = function (o, c, n) { return o instanceof Stream ? o[n] : getField.apply(this, arguments); };
class Stream { constructor(cls) { this.__cls = cls; this.srcPos = this.dstPos = 0n; } }

test("the libraries are found by name, others are not", () => {
    api.stat("java/lang/System", "loadLibrary(Ljava/lang/String;)V", "sqlitejdbc");
    api.stat("java/lang/System", "loadLibrary(Ljava/lang/String;)V", "zstd-jni-1.5.7-4");
    assert.match(api.thrown(() => api.stat("java/lang/System", "loadLibrary(Ljava/lang/String;)V", "imgui")), /^java\/lang\/UnsatisfiedLinkError: no imgui in java.library.path/);
    assert.equal(rt._jniFunction({name: "a/b/Other"}, {name: "x", descriptor: "()V"}), null);
    assert.match(api.thrown(() => native("luben/zstd/Zstd", "trainFromBuffer0", "([[B[BZ)J")()), /^java\/lang\/UnsatisfiedLinkError: luben.zstd.Zstd.trainFromBuffer0/);
});

test("statements answer as SQLite does", () => {
    const db = new Db(":memory:");
    db.sql("CREATE TABLE lod (Level TINYINT NOT NULL, PosX INT NOT NULL, PosZ INT NOT NULL, Data BLOB NULL, Parent BIT NULL, Made BIGINT, PRIMARY KEY (Level, PosX, PosZ))");
    db.sql("create index up on lod (Parent) where Parent = 1");
    for (let i = 0; i < 12; i++) db.sql("INSERT INTO lod VALUES(?,?,?,?,?,?)", i % 2, i, -i, [i, 255], i % 3 ? 1 : 0, 1700000000000 + i);
    assert.deepEqual(db.sql("SELECT Level, PosX, abs((PosX << (6 + Level)) - ?) + abs((PosZ << (6 + Level)) - ?) AS Distance FROM lod WHERE Parent = 1 AND Distance > 300 ORDER BY Distance ASC LIMIT ?;", 100, -300, 3), [[0, 8, 624], [1, 5, 880], [0, 10, 880]]);
    assert.deepEqual(db.sql("SELECT SUM(power(2, L.a + 6)) FROM (select Level as a from lod where PosX between 2 and 5) as L"), [[384]]);
    assert.deepEqual(db.sql("INSERT INTO lod(Level,PosX,PosZ,Made) VALUES(0,0,0,5) ON CONFLICT(Level,PosX,PosZ) DO UPDATE SET Made = Made + excluded.Made, Parent = null"), []);
    assert.deepEqual(db.sql("select * from lod where Level=0 and PosX=0 and PosZ='0'"), [[0, 0, 0, [0, 255], null, 1700000000005]]);
    assert.throws(() => db.sql("INSERT INTO lod(Level,PosX,PosZ) VALUES(0,0,0)"), {message: "UNIQUE constraint failed: lod.Level, lod.PosX, lod.PosZ", code: 1555});
    assert.throws(() => db.sql("INSERT INTO lod(Level,PosX) VALUES(0,0)"), {message: "NOT NULL constraint failed: lod.PosZ", code: 1299});
    for (const [sql, message] of [["selec 1", 'near "selec": syntax error'], ["select nope from lod", "no such column: nope"], ["select 1 from gone", "no such table: gone"], ["select 'x", `unrecognized token: "'x"`]]) assert.throws(() => db.sql(sql), {message});
    db.sql("begin"); db.sql("delete from lod where PosX > 3"); db.sql("alter table lod add column Extra text default 'e'"); assert.deepEqual(db.sql("select count(*), min(Extra) from lod"), [[4, "e"]]); db.sql("rollback");
    assert.deepEqual(db.sql("select count(*) from lod"), [[12]]); assert.throws(() => db.sql("select Extra from lod"), {message: "no such column: Extra"});
    for (const [e, want] of [["7/2", 3], ["-7%3", -1], ["7/2.0", 3.5], ["'5'+3", 8], ["1.0||'x'", "1.0x"], ["1/0", null], ["'1'=1", 0], ["3 in (1,null)", null], ["typeof(9223372036854775807+1)", "real"], ["substr('hello',-3,2)", "ll"], ["cast('12ab' as int)", 12], ["'aB' like 'Ab'", 1], ["0.1+0.2", 0.1 + 0.2], ["round(2.5)", 3]]) assert.deepEqual(db.sql("select " + e), [[want]], e);
    db.close();
});

test("a file that SQLite wrote is read, and written back in its format", () => {
    files.write("/a.sqlite", zlib.inflateSync(Buffer.from(SAMPLE, "base64")), false);
    let db = new Db("/a.sqlite");
    const look = () => [db.sql("select count(*),sum(x),max(id),sum(length(b)) from a"), db.sql("select id,t,x,late,hex(substr(b,1,2)) from a where length(b)>100"), db.sql("pragma user_version")];
    const want = [[[48, 348, 59, 1041]], [[8, "t7", 1.75, "zz", "0707"]], [[77]]];
    assert.deepEqual(look(), want);
    for (let i = 0; i < 700; i++) db.sql("insert into a(t) values(?)", "new " + i);
    assert.deepEqual(db.sql("select min(id), max(id) from a where t like 'new%'"), [[61, 760]]);
    db.close(); const file = Buffer.from(files.read("/a.sqlite")); assert.equal(file.toString("latin1", 0, 15), "SQLite format 3"); assert.equal(file.readUInt32BE(28) * 4096, file.length);
    db = new Db("/a.sqlite"); db.sql("delete from a where t like 'new%'"); assert.deepEqual(look(), want); db.close();
});

test("Zstandard both ways", {skip: !zlib.zstdCompressSync && "this Node has no Zstandard"}, () => {
    const data = Buffer.concat([Buffer.from("level data ".repeat(9000)), Buffer.from(Int32Array.from({length: 50000}, (_, i) => i * i >> 9).buffer)]), C = "x/luben/zstd/ZstdCompressCtx", D = "x/luben/zstd/ZstdDecompressCtx";
    const room = array(new Uint8Array(400000)), n = Number(native(C, "compressByteArray0")(1n, room, 0, 400000, array(data), 0, data.length));
    assert.ok(n > 0 && n < data.length * 0.8); assert.ok(zlib.zstdDecompressSync(plain(room).subarray(0, n)).equals(data));
    for (const level of [1, 9, 19]) { const z = zlib.zstdCompressSync(data, {params: {[zlib.constants.ZSTD_c_compressionLevel]: level, [zlib.constants.ZSTD_c_checksumFlag]: 1}}); assert.equal(native(D, "decompressByteArray0")(1n, room, 0, 400000, array(z), 0, z.length), BigInt(data.length)); assert.ok(plain(room).subarray(0, data.length).equals(data)); }
    const code = native(D, "decompressByteArray0")(1n, room, 0, 400000, bytes(1, 2, 3, 4, 5, 6, 7, 8), 0, 8), Z = "x/luben/zstd/Zstd";
    assert.deepEqual([code, native(Z, "isError")(code), native(Z, "getErrorName")(code), native(Z, "errDstSizeTooSmall")()], [-10n, 1, "Unknown frame descriptor", 70n]);
    const O = "x/luben/zstd/ZstdInputStreamNoFinalizer", s = new Stream(O), p = native(O, "createDStream")(), z = zlib.zstdCompressSync(data), out = []; let left = 1n, src = array(z);
    for (let i = 0; left && i < 999; i++) { const b = array(new Uint8Array(70000)); s.dstPos = 0n; left = native(O, "decompressStream").call(s, p, b, 70000, src, src.length); out.push(plain(b).subarray(0, Number(s.dstPos))); }
    assert.ok(Buffer.concat(out).equals(data)); assert.equal(s.srcPos, BigInt(z.length));
});

const SAMPLE = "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";
