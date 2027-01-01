// RandomAccessFile and FileChannel over one file, against the answers of JDK 25.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const J = jdk(), {rt, make, call, stat, get, text, thrown, bytes, array, buffer, read, files} = J;
const S = "Ljava/lang/String;", FC = "java/nio/channels/FileChannel", BUF = "Ljava/nio/ByteBuffer;", RAF = "java/io/RandomAccessFile";
const path = p => stat("java/nio/file/Path", `of(${S}[${S})Ljava/nio/file/Path;`, p, array("java/lang/String"));
const option = n => get("java/nio/file/StandardOpenOption", n);
const open = (p, ...o) => stat(FC, `open(Ljava/nio/file/Path;[Ljava/nio/file/OpenOption;)L${FC};`, path(p), array("java/nio/file/OpenOption", ...o.map(option)));
const stored = p => Buffer.from(files.files.get(p).bytes).toString(), raf = (p, m) => make(`${RAF}(${S}${S})V`, p, m);
const room = n => stat("java/nio/ByteBuffer", `allocate(I)${BUF}`, n);

test("RandomAccessFile opens, writes and reads as on a JVM", () => {
    assert.equal(thrown(() => raf("/t/none", "r")), "java/io/FileNotFoundException: /t/none (No such file or directory)");
    assert.equal(thrown(() => raf("/t/none", "x")), "java/lang/IllegalArgumentException: Illegal mode \"x\" must be one of \"r\", \"rw\", \"rws\", or \"rwd\"");
    const r = raf("/t/a", "rw");
    assert.ok(files.files.has("/t/a"), "created at once");
    call(r, "writeInt(I)V", 0x01020304); call(r, `writeUTF(${S})V`, "h\u00e9\u20ac"); call(r, "writeLong(J)V", -5n); call(r, "writeDouble(D)V", 2.5); call(r, `writeChars(${S})V`, "ab");
    assert.equal(call(r, "getFilePointer()J"), 32n);
    call(r, "seek(J)V", 0n);
    assert.deepEqual([call(r, "readInt()I"), call(r, "readUTF()" + S), call(r, "readLong()J"), call(r, "readDouble()D"), call(r, "readChar()C"), call(r, "readChar()C"), call(r, "read()I")], [16909060, "h\u00e9\u20ac", -5n, 2.5, 97, 98, -1]);
    assert.equal(thrown(() => call(r, "readInt()I")), "java/io/EOFException: null");
    call(r, "setLength(J)V", 0n); call(r, `writeBytes(${S})V`, "one\r\ntwo\nthree"); call(r, "seek(J)V", 0n);
    assert.deepEqual([1, 2, 3, 4].map(() => call(r, "readLine()" + S)), ["one", "two", "three", null]);
    // The channel shares the place in the file.
    const c = call(r, `getChannel()L${FC};`);
    call(r, "seek(J)V", 5n);
    const b = room(3);
    assert.deepEqual([call(c, `read(${BUF})I`, b), read(b), call(r, "getFilePointer()J")], [3, "two", 8n]);
    call(c, `position(J)L${FC};`, 0n); call(c, `write(${BUF})I`, buffer("ONE")); call(r, "seek(J)V", 0n);
    assert.equal(call(r, "readLine()" + S), "ONE");
    const lock = call(c, "tryLock()Ljava/nio/channels/FileLock;");
    assert.equal(call(lock, "isValid()Z"), 1);
    assert.equal(thrown(() => call(c, "tryLock()Ljava/nio/channels/FileLock;")), "java/nio/channels/OverlappingFileLockException: null");
    call(r, "close()V");
    assert.equal(stored("/t/a"), "ONE\r\ntwo\nthree");
    assert.equal(thrown(() => call(c, "size()J")), "java/nio/channels/ClosedChannelException: null");
    assert.equal(call(raf("/t/a", "r"), "length()J"), 14n);
    assert.equal(thrown(() => call(raf("/t/a", "r"), "write(I)V", 1)), "java/io/IOException: Bad file descriptor");
});

test("FileChannel writes, transfers and maps", () => {
    const c = open("/t/c", "CREATE", "WRITE", "READ");
    assert.equal(call(c, `write(${BUF})I`, buffer("hello world")), 11);
    assert.equal(call(c, `write([${BUF})J`, array("java/nio/ByteBuffer", buffer("AB"), buffer("CD"))), 4n);
    call(c, `write(${BUF}J)I`, buffer("J"), 0n);
    // A change in the middle waits, but whoever reads the file sees it.
    assert.equal(stat("java/nio/file/Files", "readString(Ljava/nio/file/Path;)" + S, path("/t/c")), "Jello worldABCD");
    const o = open("/t/o", "CREATE", "WRITE", "READ");
    assert.equal(call(c, "transferTo(JJLjava/nio/channels/WritableByteChannel;)J", 1n, 4n, o), 4n);
    call(c, `position(J)L${FC};`, 6n);
    assert.equal(call(o, "transferFrom(Ljava/nio/channels/ReadableByteChannel;JJ)J", c, 2n, 5n), 5n);
    assert.equal(stat("java/nio/file/Files", "readString(Ljava/nio/file/Path;)" + S, path("/t/o")), "elworld");
    const mode = n => get(FC + "$MapMode", n), map = (x, m, at, n) => call(x, `map(L${FC}$MapMode;JJ)Ljava/nio/MappedByteBuffer;`, mode(m), at, n);
    assert.equal(call(map(c, "READ_ONLY", 1n, 3n), "get(I)B", 0), 101);
    assert.equal(thrown(() => map(open("/t/c"), "READ_WRITE", 0n, 3n)), "java/nio/channels/NonWritableChannelException: null");
    const m = map(c, "READ_WRITE", 0n, 20n);
    call(m, `put(IB)${BUF}`, 0, 90); call(m, "force()Ljava/nio/MappedByteBuffer;");
    assert.deepEqual([stored("/t/c")[0], stored("/t/c").length], ["Z", 20]);
    call(c, `truncate(J)L${FC};`, 5n); call(c, "close()V");
    assert.equal(stored("/t/c"), "Zello");
});

test("streams share their channel's place", () => {
    const out = make(`java/io/FileOutputStream(${S})V`, "/t/s"), c = call(out, `getChannel()L${FC};`);
    call(out, "write(I)V", 97); call(c, `write(${BUF})I`, buffer("bc")); call(out, "write(I)V", 100);
    assert.deepEqual([call(c, "position()J"), call(c, "size()J")], [4n, 4n]);
    call(out, "close()V");
    assert.equal(stored("/t/s"), "abcd");
    const input = make(`java/io/FileInputStream(${S})V`, "/t/s"), b = room(2);
    call(input, "read()I"); call(call(input, `getChannel()L${FC};`), `read(${BUF})I`, b);
    assert.deepEqual([read(b), call(input, "read()I")], ["bc", 100]);
});
