// A mod's own thread gets the pictures of a WebP file from the browser. That takes one picture at a time, so each of an
// animation is made a file of its own.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
const at = source.indexOf("const _webpFrames=");
const frames = Function(source.slice(at, source.indexOf("/** A WebP picture from the browser", at)) + "return _webpFrames;")();
// Written by libwebp: three pictures of 40 by 30 or less, partly transparent, with the transparency apart.
const SAMPLE = Buffer.from("UklGRswBAABXRUJQVlA4WAoAAAASAAAAJwAAHQAAQU5JTQYAAAAAAAAAAABBTk1GhAAAAAQAAAMAABUAAA8AADIAAAJBTFBICgAAAAEHULyICERE/wNWUDggWgAAAFADAJ0BKhYAEAA+nUKcSCWkIyEwCACwE4lqAJ0yhHAAROxgAP7nGdb/54e5f/9wpdTLuQ4TTyDib9+7dY5nk5Tam16TRsl43+8x1T3gTGClIgLVvM6Vh2x4AEFOTUaOAAAABAAAAwAAFgAADwAAMgAAA0FMUEgTAAAAAQ8weBERQkhATPecbkFE/8N4AQBWUDggWgAAABADAJ0BKhcAEAAucU6nU6IlpaWFgHBLYATplCO4BFaMAAD+5Wnof/6KJ/ps//wrK74QEmIFQLhPZQ7VAswV1EPKyZpawh8PpvFqLW3NKfpw2XhmqVH0L3AAAEFOTUZ+AAAABQAAAwAAFQAADwAAMgAAAkFMUEgKAAAAAQdQvIgIRET/A1ZQOCBUAAAAMAMAnQEqFgAQAD6dKKNOJaGjopgAsBOJagCdMoRwAEVkcAD+g/R/+SvqJ/+4Uupl3IcJp5BxN+/1tfl0cS5pAubTfQDAua7AcTaKLwTR4cIIwAAA", "base64");

test("each picture of an animation is a whole file", () => {
    const list = frames(new Uint8Array(SAMPLE)), text = (b, a, e) => Buffer.from(b.subarray(a, e)).toString("latin1");
    assert.equal(list.length, 3);
    for (const b of list) {
        assert.equal(text(b, 0, 4) + text(b, 8, 12), "RIFFWEBP");
        assert.equal(new DataView(b.buffer).getUint32(4, true), b.length - 8);
        assert.match(text(b, 12, 16), /^VP8[ LX]$/);
    }
    const one = new Uint8Array(list[0]);
    assert.deepEqual(frames(one), [one]);
    assert.equal(frames(new Uint8Array(Buffer.from("GIF89a and more than twenty bytes"))), null);
});
