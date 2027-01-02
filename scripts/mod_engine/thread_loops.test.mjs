// A background thread runs its code step by step, so that it can stop anywhere. A loop that has gone round often runs
// compiled instead, with the locals of the thread, and gives its place back when its time is up. YACL copies pictures
// pixel by pixel on such a thread, for a hundred million pixels.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
public class Loops {
    static String log = "";
    final int[] px = new int[640 * 360]; long sum; static int calls;
    int pixel(int x, int y) { calls++; return x * 31 + y; }
    void image() {
        Thread.yield(); double d = 0.5; long l = 1L << 40; float f = 1.5f; Object o = "x"; int found = -1;
        for (int y = 0; y < 360; y++) for (int x = 0; x < 640; x++) {
            int c = pixel(x, y); px[y * 640 + x] = c; l += c; d += (double) c / 2; f = f * 0.5f + c; if (c % 1000 == 7) { o = x; continue; } found = c;
        }
        sum = l; log += l + " " + d + " " + f + " " + o + " " + found + " " + calls;
    }
    static void find() {
        Thread.yield(); int i = 0, steps = 0; while (true) { steps++; i += 3; if (i > 5000) break; if (i % 2 == 0) i--; }
        long a = 1, b = 1; for (int k = 0; k < 70000; k++) { long t = a + b; a = b; b = t ^ k; }
        log += " | " + i + " " + steps + " " + a;
        try { int[] few = new int[3000]; for (int k = 0; ; k++) few[k] = k; } catch (ArrayIndexOutOfBoundsException e) { log += " | " + e.getMessage(); }
        try { fill(new int[2000]); } catch (ArrayIndexOutOfBoundsException e) { log += " | " + e.getMessage(); }
    }
    static void fill(int[] a) { for (int k = 0; k < 9000; k++) a[k] = k; }
    static void start() { new Thread(() -> { new Loops().image(); find(); log += " end"; }).start(); }
    public static void main(String[] a) throws Exception { start(); Thread.sleep(900); System.out.println(log); }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAoAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWAwADhAAJAAkACgcACwwADAANAQAFTG9vcHMBAAJweAEAAltJCQAJAA8MABAAEQEABWNhbGxzAQABSQoAEwAUBwAVDAAWAAYBABBqYXZhL2xhbmcvVGhyZWFkAQAFeWllbGQGP+AAAAAAAAAFAAABAAAAAAAEP8AAAAgAHQEAAXgKAAkAHwwAIAAhAQAFcGl4ZWwBAAUoSUkpSQZAAAAAAAAAAAQ/AAAACgAmACcHACgMACkAKgEAEWphdmEvbGFuZy9JbnRlZ2VyAQAHdmFsdWVPZgEAFihJKUxqYXZhL2xhbmcvSW50ZWdlcjsJAAkALAwALQAuAQADc3VtAQABSgkACQAwDAAxADIBAANsb2cBABJMamF2YS9sYW5nL1N0cmluZzsKADQANQcANgwAKQA3AQAQamF2YS9sYW5nL1N0cmluZwEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9TdHJpbmc7EgAAADkMADoAOwEAF21ha2VDb25jYXRXaXRoQ29uc3RhbnRzAQA9KExqYXZhL2xhbmcvU3RyaW5nO0pERkxqYXZhL2xhbmcvU3RyaW5nO0lJKUxqYXZhL2xhbmcvU3RyaW5nOwMAARFwEgABAD4MADoAPwEAKShMamF2YS9sYW5nL1N0cmluZztJSUopTGphdmEvbGFuZy9TdHJpbmc7BwBBAQAoamF2YS9sYW5nL0FycmF5SW5kZXhPdXRPZkJvdW5kc0V4Y2VwdGlvbgoAQABDDABEAEUBAApnZXRNZXNzYWdlAQAUKClMamF2YS9sYW5nL1N0cmluZzsSAAIARwwAOgBIAQA4KExqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL1N0cmluZzsKAAkASgwASwBMAQAEZmlsbAEABShbSSlWEgADAE4MAE8AUAEAA3J1bgEAFigpTGphdmEvbGFuZy9SdW5uYWJsZTsKABMAUgwABQBTAQAXKExqYXZhL2xhbmcvUnVubmFibGU7KVYKABMAVQwAVgAGAQAFc3RhcnQKAAkAVQUAAAAAAAADhAoAEwBbDABcAF0BAAVzbGVlcAEABChKKVYJAF8AYAcAYQwAYgBjAQAQamF2YS9sYW5nL1N5c3RlbQEAA291dAEAFUxqYXZhL2lvL1ByaW50U3RyZWFtOwoAZQBmBwBnDABoAGkBABNqYXZhL2lvL1ByaW50U3RyZWFtAQAHcHJpbnRsbgEAFShMamF2YS9sYW5nL1N0cmluZzspVgoACQADCgAJAGwMAG0ABgEABWltYWdlCgAJAG8MAHAABgEABGZpbmQSAAQAcgwAOgBzAQAmKExqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL1N0cmluZzsIAHUBAAABAARDb2RlAQANU3RhY2tNYXBUYWJsZQcADQEABG1haW4BABYoW0xqYXZhL2xhbmcvU3RyaW5nOylWAQAKRXhjZXB0aW9ucwcAfQEAE2phdmEvbGFuZy9FeGNlcHRpb24BAA5sYW1iZGEkc3RhcnQkMAEACDxjbGluaXQ+AQAQQm9vdHN0cmFwTWV0aG9kcwgAggEADAEBIAEgASABIAEgAQgAhAEACQEgfCABIAEgAQgAhgEABQEgfCABEAAGDwYAiQoACQCKDAB+AAYIAIwBAAUBIGVuZA8GAI4KAI8AkAcAkQwAOgCSAQAkamF2YS9sYW5nL2ludm9rZS9TdHJpbmdDb25jYXRGYWN0b3J5AQCYKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9TdHJpbmc7W0xqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsPBgCUCgCVAJYHAJcMAJgAmQEAImphdmEvbGFuZy9pbnZva2UvTGFtYmRhTWV0YWZhY3RvcnkBAAttZXRhZmFjdG9yeQEAzChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOwEADElubmVyQ2xhc3NlcwcAnAEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAJ4BAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAJAAIAAAAEAAgAMQAyAAAAEAAMAA0AAAAAAC0ALgAAAAgAEAARAAAACQABAAUABgABAHYAAAAZAAIAAQAAAA0qtwABKhIHvAq1AAixAAAAAAAAACAAIQABAHYAAAAbAAIAAwAAAA+yAA4EYLMADhsQH2gcYKwAAAAAAAAAbQAGAAEAdgAAANwACQALAAAApbgAEhQAF0gUABlCEhs4BRIcOgYCNgcDNggVCBEBaKIAaAM2CRUJEQKAogBXKhUJFQi2AB42Ciq0AAgVCBECgGgVCWAVCk8hFQqFYUInFQqHFAAib2NIFwUSJGoVCoZiOAUVChED6HAQB6AADRUJuAAlOganAAcVCjYHhAkBp/+nhAgBp/+WKiG1ACuyAC8hJxcFGQa4ADMVB7IADroAOAAAswAvsQAAAAEAdwAAACUABv8AGQAHBwAJAwQCBwACAQEAAPwACgH8AFEB+gAD+gAF+gAFAAgAcAAGAAEAdgAAAOwABQAJAAAAnrgAEgM7AzyEAQGEAAMaEROIpAAGpwAPGgVwmv/thAD/p//nCkEKNwQDNgYVBhI8ogAaIBYEYTcHFgRBFgcVBoWDNwSEBgGn/+WyAC8aGyC6AD0AALMALxELuLwKOgYDNgcZBhUHFQdPhAcBp//2OgayAC8ZBrYAQroARgAAswAvEQfQvAq4AEmnABU6BrIALxkGtgBCugBGAACzAC+xAAIAVwBuAG4AQACAAIgAiwBAAAEAdwAAACwACf0ABwEBDwv+AAcEBAH6AB39ABcHAHgB/wAMAAQBAQQEAAEHAEBcBwBAEQAIAEsATAABAHYAAAAvAAMAAgAAABQDPBsRIyiiAA0qGxtPhAEBp//ysQAAAAEAdwAAAAkAAvwAAgH6ABAACABWAAYAAQB2AAAAHAADAAAAAAAQuwATWboATQAAtwBRtgBUsQAAAAAACQB5AHoAAgB2AAAAHwACAAEAAAATuABXFABYuABasgBesgAvtgBksQAAAAAAewAAAAQAAQB8EAoAfgAGAAEAdgAAACUAAgAAAAAAGbsACVm3AGq2AGu4AG6yAC+6AHEAALMAL7EAAAAAAAgAfwAGAAEAdgAAABIAAQAAAAAABhJ0swAvsQAAAAAAAgCAAAAAJAAFAI0AAQCBAI0AAQCDAI0AAQCFAJMAAwCHAIgAhwCNAAEAiwCaAAAACgABAJsAnQCfABk=", "base64"))));

test("loops of a thread give what the JDK gives, in short turns", () => {
    rt.invokeStatic("Loops", "start", "()V", []);
    let turns = 0; const began = performance.now();
    while (rt.hasBackgroundWork() && performance.now() - began < 20000) { rt.stepBackgroundThreads(5); turns++; }
    assert.equal(rt.getStatic("Loops", "log", "Ljava/lang/String;"), "1101834981376 1.1616768005E9 40274.0 408 20168 230400 | 5002 2500 5934509919949621542 | Index 3000 out of bounds for length 3000 | Index 2000 out of bounds for length 2000 end");
    assert.ok(turns > 2, `${turns} turns`);
    const loops = Object.values(rt.definedClasses.get("Loops").methodDefs).flatMap(m => [...m.code?._bgLoops?.values() || []].map(l => `${m.name} ${!!l.made?.fn}`));
    assert.deepEqual(loops.filter(l => l.endsWith("true")).sort(), ["find true", "find true", "image true"]);
});
