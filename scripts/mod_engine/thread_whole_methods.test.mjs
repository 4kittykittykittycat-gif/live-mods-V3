// What a thread calls runs compiled when nothing below it can wait, and step by step when something does: a sleep three
// calls down, behind an interface, must still let the rest of the page go on.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
import java.util.*;
public class Turns implements Runnable {
    interface Entry { Object get(); }
    static class Fixed implements Entry { Object v; Fixed(Object v) { this.v = v; } public Object get() { return v; } }
    interface Work { void run(int n); String name(); }
    static class Quick implements Work { final Entry e = new Fixed(3); int sum; public void run(int n) { sum += (Integer) e.get() * n; } public String name() { return "quick"; } }
    static class Slow implements Work { public void run(int n) { deeper(n); } void deeper(int n) { try { Thread.sleep(n); } catch (InterruptedException e) { } } public String name() { return "slow"; } }
    static int quick, slow; static String names = "";
    void all(Work w, int n, List<Integer> l) { for (int i : l) w.run(n + i); names += w.name(); }
    public void run() {
        List<Integer> l = new ArrayList<>(); for (int i = 0; i < 100; i++) l.add(0);
        Quick q = new Quick(); for (int i = 0; i < 100; i++) only(q, l); quick = q.sum;
        all(new Slow(), 1000, l.subList(0, 2)); slow = 1;
    }
    static void only(Quick q, List<Integer> l) { for (int i : l) q.run(1 + i); }
}
*/
const CLASSES = ["yv66vgAAAEEADAcAAgEAC1R1cm5zJEVudHJ5BwAEAQAQamF2YS9sYW5nL09iamVjdAEAA2dldAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7AQAITmVzdEhvc3QHAAkBAAVUdXJucwEADElubmVyQ2xhc3NlcwEABUVudHJ5BgAAAQADAAAAAAABBAEABQAGAAAAAgAHAAAAAgAIAAoAAAAKAAEAAQAIAAsGCA==",
	"yv66vgAAAEEAGQoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEAC1R1cm5zJEZpeGVkAQABdgEAEkxqYXZhL2xhbmcvT2JqZWN0OwcADgEAC1R1cm5zJEVudHJ5AQAVKExqYXZhL2xhbmcvT2JqZWN0OylWAQAEQ29kZQEAA2dldAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7AQAITmVzdEhvc3QHABUBAAVUdXJucwEADElubmVyQ2xhc3NlcwEABUZpeGVkAQAFRW50cnkAIAAIAAIAAQANAAEAAAALAAwAAAACAAAABQAPAAEAEAAAABYAAgACAAAACiq3AAEqK7UAB7EAAAAAAAEAEQASAAEAEAAAABEAAQABAAAABSq0AAewAAAAAAACABMAAAACABQAFgAAABIAAgAIABQAFwAIAA0AFAAYBgg=",
	"yv66vgAAAEEADgcAAgEAClR1cm5zJFdvcmsHAAQBABBqYXZhL2xhbmcvT2JqZWN0AQADcnVuAQAEKEkpVgEABG5hbWUBABQoKUxqYXZhL2xhbmcvU3RyaW5nOwEACE5lc3RIb3N0BwALAQAFVHVybnMBAAxJbm5lckNsYXNzZXMBAARXb3JrBgAAAQADAAAAAAACBAEABQAGAAAEAQAHAAgAAAACAAkAAAACAAoADAAAAAoAAQABAAoADQYI",
	"yv66vgAAAEEANwoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQALVHVybnMkRml4ZWQKAAoACwcADAwADQAOAQARamF2YS9sYW5nL0ludGVnZXIBAAd2YWx1ZU9mAQAWKEkpTGphdmEvbGFuZy9JbnRlZ2VyOwoABwAQDAAFABEBABUoTGphdmEvbGFuZy9PYmplY3Q7KVYJABMAFAcAFQwAFgAXAQALVHVybnMkUXVpY2sBAAFlAQANTFR1cm5zJEVudHJ5OwkAEwAZDAAaABsBAANzdW0BAAFJCwAdAB4HAB8MACAAIQEAC1R1cm5zJEVudHJ5AQADZ2V0AQAUKClMamF2YS9sYW5nL09iamVjdDsKAAoAIwwAJAAlAQAIaW50VmFsdWUBAAMoKUkIACcBAAVxdWljawcAKQEAClR1cm5zJFdvcmsBAARDb2RlAQADcnVuAQAEKEkpVgEABG5hbWUBABQoKUxqYXZhL2xhbmcvU3RyaW5nOwEACE5lc3RIb3N0BwAxAQAFVHVybnMBAAxJbm5lckNsYXNzZXMBAAVGaXhlZAEABVF1aWNrAQAFRW50cnkBAARXb3JrACAAEwACAAEAKAACABAAFgAXAAAAAAAaABsAAAADAAAABQAGAAEAKgAAACAABAABAAAAFCq3AAEquwAHWQa4AAm3AA+1ABKxAAAAAAABACsALAABACoAAAAnAAQAAgAAABsqWbQAGCq0ABK5ABwBAMAACrYAIhtoYLUAGLEAAAAAAAEALQAuAAEAKgAAAA8AAQABAAAAAxImsAAAAAAAAgAvAAAAAgAwADIAAAAiAAQABwAwADMACAATADAANAAIAB0AMAA1BggAKAAwADYGCA==",
	"yv66vgAAAEEAJAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCgAIAAkHAAoMAAsADAEAClR1cm5zJFNsb3cBAAZkZWVwZXIBAAQoSSlWCgAOAA8HABAMABEAEgEAEGphdmEvbGFuZy9UaHJlYWQBAAVzbGVlcAEABChKKVYHABQBAB5qYXZhL2xhbmcvSW50ZXJydXB0ZWRFeGNlcHRpb24IABYBAARzbG93BwAYAQAKVHVybnMkV29yawEABENvZGUBAANydW4BAA1TdGFja01hcFRhYmxlAQAEbmFtZQEAFCgpTGphdmEvbGFuZy9TdHJpbmc7AQAITmVzdEhvc3QHACABAAVUdXJucwEADElubmVyQ2xhc3NlcwEABFNsb3cBAARXb3JrACAACAACAAEAFwAAAAQAAAAFAAYAAQAZAAAAEQABAAEAAAAFKrcAAbEAAAAAAAEAGgAMAAEAGQAAABIAAgACAAAABiobtgAHsQAAAAAAAAALAAwAAQAZAAAAKwACAAMAAAAKG4W4AA2nAARNsQABAAAABQAIABMAAQAbAAAABwACSAcAEwAAAQAcAB0AAQAZAAAADwABAAEAAAADEhWwAAAAAAACAB4AAAACAB8AIQAAABIAAgAIAB8AIgAIABcAHwAjBgg=",
	"yv66vgAAAEEAfAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCwAIAAkHAAoMAAsADAEADmphdmEvdXRpbC9MaXN0AQAIaXRlcmF0b3IBABYoKUxqYXZhL3V0aWwvSXRlcmF0b3I7CwAOAA8HABAMABEAEgEAEmphdmEvdXRpbC9JdGVyYXRvcgEAB2hhc05leHQBAAMoKVoLAA4AFAwAFQAWAQAEbmV4dAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7BwAYAQARamF2YS9sYW5nL0ludGVnZXIKABcAGgwAGwAcAQAIaW50VmFsdWUBAAMoKUkLAB4AHwcAIAwAIQAiAQAKVHVybnMkV29yawEAA3J1bgEABChJKVYJACQAJQcAJgwAJwAoAQAFVHVybnMBAAVuYW1lcwEAEkxqYXZhL2xhbmcvU3RyaW5nOwsAHgAqDAArACwBAARuYW1lAQAUKClMamF2YS9sYW5nL1N0cmluZzsSAAAALgwALwAwAQAXbWFrZUNvbmNhdFdpdGhDb25zdGFudHMBADgoTGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwcAMgEAE2phdmEvdXRpbC9BcnJheUxpc3QKADEAAwoAFwA1DAA2ADcBAAd2YWx1ZU9mAQAWKEkpTGphdmEvbGFuZy9JbnRlZ2VyOwsACAA5DAA6ADsBAANhZGQBABUoTGphdmEvbGFuZy9PYmplY3Q7KVoHAD0BAAtUdXJucyRRdWljawoAPAADCgAkAEAMAEEAQgEABG9ubHkBACAoTFR1cm5zJFF1aWNrO0xqYXZhL3V0aWwvTGlzdDspVgkAPABEDABFAEYBAANzdW0BAAFJCQAkAEgMAEkARgEABXF1aWNrBwBLAQAKVHVybnMkU2xvdwoASgADCwAIAE4MAE8AUAEAB3N1Ykxpc3QBABQoSUkpTGphdmEvdXRpbC9MaXN0OwoAJABSDABTAFQBAANhbGwBACAoTFR1cm5zJFdvcms7SUxqYXZhL3V0aWwvTGlzdDspVgkAJABWDABXAEYBAARzbG93CgA8AB8IAFoBAAAHAFwBABJqYXZhL2xhbmcvUnVubmFibGUBAARDb2RlAQANU3RhY2tNYXBUYWJsZQEACVNpZ25hdHVyZQEANShMVHVybnMkV29yaztJTGphdmEvdXRpbC9MaXN0PExqYXZhL2xhbmcvSW50ZWdlcjs+OylWAQA1KExUdXJucyRRdWljaztMamF2YS91dGlsL0xpc3Q8TGphdmEvbGFuZy9JbnRlZ2VyOz47KVYBAAg8Y2xpbml0PgEAC05lc3RNZW1iZXJzBwBlAQALVHVybnMkRml4ZWQHAGcBAAtUdXJucyRFbnRyeQEAEEJvb3RzdHJhcE1ldGhvZHMIAGoBAAIBAQ8GAGwKAG0AbgcAbwwALwBwAQAkamF2YS9sYW5nL2ludm9rZS9TdHJpbmdDb25jYXRGYWN0b3J5AQCYKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9TdHJpbmc7W0xqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMBAARXb3JrAQAFUXVpY2sBAARTbG93AQAFRml4ZWQBAAVFbnRyeQcAeAEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAHoBAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAkAAIAAQBbAAMACABJAEYAAAAIAFcARgAAAAgAJwAoAAAABQABAAUABgABAF0AAAARAAEAAQAAAAUqtwABsQAAAAAAAABTAFQAAgBdAAAAXQADAAYAAABALbkABwEAOgQZBLkADQEAmQAfGQS5ABMBAMAAF7YAGTYFKxwVBWC5AB0CAKf/3bIAIyu5ACkBALoALQAAswAjsQAAAAEAXgAAAAsAAvwACAcADvoAJQBfAAAAAgBgAAEAIQAGAAEAXQAAAIYABgAEAAAAXrsAMVm3ADNMAz0cEGSiABQrA7gANLkAOAIAV4QCAaf/7LsAPFm3AD5NAz4dEGSiAA4sK7gAP4QDAaf/8iy0AEOzAEcquwBKWbcATBED6CsDBbkATQMAtgBRBLMAVbEAAAABAF4AAAAWAAT9AAoHAAgB+gAW/QAJBwA8AfoAEAAIAEEAQgACAF0AAABFAAMABAAAACgruQAHAQBNLLkADQEAmQAaLLkAEwEAwAAXtgAZPioEHWC2AFin/+OxAAAAAQBeAAAACwAC/AAHBwAO+gAfAF8AAAACAGEACABiAAYAAQBdAAAAEgABAAAAAAAGElmzACOxAAAAAAADAGMAAAAMAAUASgA8AB4AZABmAGgAAAAIAAEAawABAGkAcQAAADIABgAeACQAcgYIADwAJABzAAgASgAkAHQACABkACQAdQAIAGYAJAB2BggAdwB5AHsAGQ=="];
const {rt, ctx} = jdk();
for (const c of CLASSES) rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(c, "base64"))));
const get = (name, d = "I") => rt.getStatic("Turns", name, d);

test("10000 calls take a few turns, a sleep behind an interface takes its time", () => {
    const t = rt.newInstance("java/lang/Thread", "(Ljava/lang/Runnable;)V", [rt.newInstance("Turns", "()V", [])]);
    rt.invokeVirtual(t, "start", "()V", []);
    let turns = 0;
    while (get("quick") === 0 && turns < 50) { rt.stepBackgroundThreads(50); turns++; }
    assert.equal(get("quick"), 30000);
    assert.ok(turns <= 6, "turns: " + turns); // step by step they are over a dozen
    const began = rt._bgVirtualNowMs;
    while (get("slow") === 0 && turns < 500) { rt.stepBackgroundThreads(50); turns++; }
    assert.equal(get("names", "Ljava/lang/String;"), "slow");
    assert.ok(rt._bgVirtualNowMs - began >= 1900, "slept " + (rt._bgVirtualNowMs - began));
});
