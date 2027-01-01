// Mods look for shader packs in the game folder, the game keeps them under /config and lists zips only.
import {strict as assert} from "node:assert";
import test from "node:test";
import zlib from "node:zlib";
import {jdk} from "./jdk_fixture.mjs";

const {ctx, files} = jdk(), vfs = ctx.EaglerJvmBridge.fs, later = () => new Promise(done => setTimeout(done, 2600));
const bytes = s => new ctx.Uint8Array(Buffer.from(s)), plain = b => Buffer.from(b).toString();
/** The files of a zip by its directory. */
const unzip = b => {
    const out = {}, end = b.length - 22; assert.equal(b.readUInt32LE(end), 0x06054b50);
    for (let p = b.readUInt32LE(end + 16), n = b.readUInt16LE(end + 10); n--;) {
        const [method, packed, size, name, at] = [b.readUInt16LE(p + 10), b.readUInt32LE(p + 20), b.readUInt32LE(p + 24), b.readUInt16LE(p + 28), b.readUInt32LE(p + 42)];
        assert.equal(b.readUInt32LE(at), 0x04034b50); const from = at + 30 + b.readUInt16LE(at + 26), raw = b.subarray(from, from + packed), data = method ? zlib.inflateRawSync(raw) : raw;
        assert.equal(data.length, size); assert.equal(b.readUInt32LE(p + 16), zlib.crc32 ? zlib.crc32(data) : b.readUInt32LE(p + 16)); out[b.toString("utf8", p + 46, p + 46 + name)] = data.toString(); p += 46 + name;
    }
    return out;
};

test("a mod sees the stored packs, and its folder becomes a pack of the game", async () => {
    files.write("/config/shaderpacks/Base.zip", bytes("zip"), false);
    assert.equal(plain(vfs.readBytes("/shaderpacks/Base.zip")), "zip"); assert.deepEqual([...vfs.list("/shaderpacks")], ["Base.zip"]);
    const long = "void main() {}\n".repeat(40);
    vfs.writeBytes("/shaderpacks/Base + More/shaders/lib/a.glsl", bytes(long), false); vfs.writeBytes("/shaderpacks/Base + More/shaders/é.fsh", bytes("x"), false); vfs.writeBytes("/shaderpacks/notes/readme", bytes("x"), false);
    await later();
    assert.deepEqual(unzip(Buffer.from(files.read("/config/shaderpacks/Base + More.zip"))), {"shaders/lib/a.glsl": long, "shaders/é.fsh": "x"});
    assert.deepEqual([...vfs.list("/shaderpacks")].sort(), ["Base + More", "Base.zip", "notes"]); assert.equal(files.kind("/config/shaderpacks/notes.zip"), 0);
});
