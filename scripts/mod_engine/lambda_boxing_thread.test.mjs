// The same in a background thread, which runs a lambda's body by itself: a default method with the name of the lambda's
// own, but other parameters, is not the lambda.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
public class Boxes implements Runnable {
    interface Any { Object get(Object key); }
    interface Floats extends Any {
        float get(float key);
        default Object get(Object key) { return Float.valueOf(get(((Float) key).floatValue())); }
    }
    static Object seen;
    public void run() { Floats half = x -> x / 2; seen = ((Any) half).get(Float.valueOf(3)); }
    static void begin() { new Thread(new Boxes()).start(); }
}
*/
const {rt, ctx} = jdk();
for (const b of [
    "yv66vgAAAEEADAcAAgEACUJveGVzJEFueQcABAEAEGphdmEvbGFuZy9PYmplY3QBAANnZXQBACYoTGphdmEvbGFuZy9PYmplY3Q7KUxqYXZhL2xhbmcvT2JqZWN0OwEACE5lc3RIb3N0BwAJAQAFQm94ZXMBAAxJbm5lckNsYXNzZXMBAANBbnkGAAABAAMAAAAAAAEEAQAFAAYAAAACAAcAAAACAAgACgAAAAoAAQABAAgACwYI",
    "yv66vgAAAEEAHQcAAgEAD2phdmEvbGFuZy9GbG9hdAoAAQAEDAAFAAYBAApmbG9hdFZhbHVlAQADKClGCwAIAAkHAAoMAAsADAEADEJveGVzJEZsb2F0cwEAA2dldAEABChGKUYKAAEADgwADwAQAQAHdmFsdWVPZgEAFChGKUxqYXZhL2xhbmcvRmxvYXQ7BwASAQAQamF2YS9sYW5nL09iamVjdAcAFAEACUJveGVzJEFueQEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9PYmplY3Q7AQAEQ29kZQEACE5lc3RIb3N0BwAZAQAFQm94ZXMBAAxJbm5lckNsYXNzZXMBAAZGbG9hdHMBAANBbnkGAAAIABEAAQATAAAAAgQBAAsADAAAAAEACwAVAAEAFgAAAB0AAgACAAAAESorwAABtgADuQAHAgC4AA2wAAAAAAACABcAAAACABgAGgAAABIAAgAIABgAGwYIABMAGAAcBgg=",
    "yv66vgAAAEEARAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWEgAAAAgMAAkACgEAA2dldAEAECgpTEJveGVzJEZsb2F0czsEQEAAAAoADQAOBwAPDAAQABEBAA9qYXZhL2xhbmcvRmxvYXQBAAd2YWx1ZU9mAQAUKEYpTGphdmEvbGFuZy9GbG9hdDsLABMAFAcAFQwACQAWAQAJQm94ZXMkQW55AQAmKExqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL09iamVjdDsJABgAGQcAGgwAGwAcAQAFQm94ZXMBAARzZWVuAQASTGphdmEvbGFuZy9PYmplY3Q7BwAeAQAQamF2YS9sYW5nL1RocmVhZAoAGAADCgAdACEMAAUAIgEAFyhMamF2YS9sYW5nL1J1bm5hYmxlOylWCgAdACQMACUABgEABXN0YXJ0BwAnAQASamF2YS9sYW5nL1J1bm5hYmxlAQAEQ29kZQEAA3J1bgEABWJlZ2luAQAMbGFtYmRhJHJ1biQwAQAEKEYpRgEAC05lc3RNZW1iZXJzBwAvAQAMQm94ZXMkRmxvYXRzAQAQQm9vdHN0cmFwTWV0aG9kcxAALA8GADMKABgANAwAKwAsDwYANgoANwA4BwA5DAA6ADsBACJqYXZhL2xhbmcvaW52b2tlL0xhbWJkYU1ldGFmYWN0b3J5AQALbWV0YWZhY3RvcnkBAMwoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlOylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMBAAZGbG9hdHMBAANBbnkHAEABACVqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwBwBCAQAeamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzAQAGTG9va3VwACEAGAACAAEAJgABAAgAGwAcAAAABAABAAUABgABACgAAAARAAEAAQAAAAUqtwABsQAAAAAAAQApAAYAAQAoAAAAIQACAAIAAAAVugAHAABMKxILuAAMuQASAgCzABexAAAAAAAIACoABgABACgAAAAeAAQAAAAAABK7AB1ZuwAYWbcAH7cAILYAI7EAAAAAEAoAKwAsAAEAKAAAABAAAgABAAAABCINbq4AAAAAAAMALQAAAAYAAgAuABMAMAAAAAwAAQA1AAMAMQAyADEAPAAAABoAAwAuABgAPQYIABMAGAA+BggAPwBBAEMAGQ=="])
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(b, "base64"))));

test("a default that unboxes and boxes runs in a thread", () => {
    rt.invokeStatic("Boxes", "begin", "()V", []);
    for (let i = 0; i < 20; i++) rt.stepBackgroundThreads(50);
    const seen = rt.getStatic("Boxes", "seen", "Ljava/lang/Object;");
    assert.equal(seen?.__cls, "java/lang/Float");
    assert.equal(seen._numValue ?? seen.value, 1.5);
});
