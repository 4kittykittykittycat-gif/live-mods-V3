// The game's thread cannot be put aside: at a ReentrantLock a background thread was interrupted in, that one goes on until
// it gives it back. JourneyMap's map task failed there.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
public class Waits {
    static final ReentrantLock L = new ReentrantLock();
    static int half, torn, naps; static long sum; static volatile boolean end;
    static void slow() { new Thread(() -> { while (!end) { L.lock(); half = 1; for (int i = 0; i < 3000; i++) sum += i; half = 0; L.unlock(); } }).start(); }
    static void nap() { new Thread(() -> { L.lock(); try { half = 1; Thread.sleep(300); half = 0; naps++; } catch (InterruptedException e) { naps = -9; } finally { L.unlock(); } }).start(); }
    static void look() { L.lock(); try { torn += half; } finally { L.unlock(); } }
    static int attempt(int ms) throws InterruptedException { if (!L.tryLock(ms, TimeUnit.MILLISECONDS)) return 0; L.unlock(); return 1; }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAaQoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQAQamF2YS9sYW5nL1RocmVhZBIAAAAKDAALAAwBAANydW4BABYoKUxqYXZhL2xhbmcvUnVubmFibGU7CgAHAA4MAAUADwEAFyhMamF2YS9sYW5nL1J1bm5hYmxlOylWCgAHABEMABIABgEABXN0YXJ0EgABAAoJABUAFgcAFwwAGAAZAQAFV2FpdHMBAAFMAQAqTGphdmEvdXRpbC9jb25jdXJyZW50L2xvY2tzL1JlZW50cmFudExvY2s7CgAbABwHAB0MAB4ABgEAKGphdmEvdXRpbC9jb25jdXJyZW50L2xvY2tzL1JlZW50cmFudExvY2sBAARsb2NrCQAVACAMACEAIgEABHRvcm4BAAFJCQAVACQMACUAIgEABGhhbGYKABsAJwwAKAAGAQAGdW5sb2NrCQAqACsHACwMAC0ALgEAHWphdmEvdXRpbC9jb25jdXJyZW50L1RpbWVVbml0AQAMTUlMTElTRUNPTkRTAQAfTGphdmEvdXRpbC9jb25jdXJyZW50L1RpbWVVbml0OwoAGwAwDAAxADIBAAd0cnlMb2NrAQAjKEpMamF2YS91dGlsL2NvbmN1cnJlbnQvVGltZVVuaXQ7KVoFAAAAAAAAASwKAAcANgwANwA4AQAFc2xlZXABAAQoSilWCQAVADoMADsAIgEABG5hcHMHAD0BAB5qYXZhL2xhbmcvSW50ZXJydXB0ZWRFeGNlcHRpb24JABUAPwwAQABBAQADZW5kAQABWgkAFQBDDABEAEUBAANzdW0BAAFKCgAbAAMBAARDb2RlAQAEc2xvdwEAA25hcAEABGxvb2sBAA1TdGFja01hcFRhYmxlBwBNAQATamF2YS9sYW5nL1Rocm93YWJsZQEAB2F0dGVtcHQBAAQoSSlJAQAKRXhjZXB0aW9ucwEADGxhbWJkYSRuYXAkMAEADWxhbWJkYSRzbG93JDABAAg8Y2xpbml0PgEAEEJvb3RzdHJhcE1ldGhvZHMQAAYPBgBXCgAVAFgMAFIABg8GAFoKABUAWwwAUQAGDwYAXQoAXgBfBwBgDABhAGIBACJqYXZhL2xhbmcvaW52b2tlL0xhbWJkYU1ldGFmYWN0b3J5AQALbWV0YWZhY3RvcnkBAMwoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlOylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMHAGUBACVqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwBwBnAQAeamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzAQAGTG9va3VwACEAFQACAAAABgAYABgAGQAAAAgAJQAiAAAACAAhACIAAAAIADsAIgAAAAgARABFAAAASABAAEEAAAAIAAEABQAGAAEARwAAABEAAQABAAAABSq3AAGxAAAAAAAIAEgABgABAEcAAAAcAAMAAAAAABC7AAdZugAJAAC3AA22ABCxAAAAAAAIAEkABgABAEcAAAAcAAMAAAAAABC7AAdZugATAAC3AA22ABCxAAAAAAAIAEoABgABAEcAAABEAAIAAQAAACOyABS2ABqyAB+yACNgswAfsgAUtgAmpwAMS7IAFLYAJiq/sQABAAYAEAAZAAAAAQBLAAAABwACWQcATAgACABOAE8AAgBHAAAALQAEAAEAAAAYsgAUGoWyACm2AC+aAAUDrLIAFLYAJgSsAAAAAQBLAAAAAwABEABQAAAABAABADwQCgBRAAYAAQBHAAAAcwACAAIAAAA+sgAUtgAaBLMAIxQAM7gANQOzACOyADkEYLMAObIAFLYAJqcAG0sQ97MAObIAFLYAJqcADEyyABS2ACYrv7EAAwAGABwAJQA8AAYAHAA0AAAAJQArADQAAAABAEsAAAALAANlBwA8TgcATAgQCgBSAAYAAQBHAAAAUwAEAAEAAAA2sgA+mgAysgAUtgAaBLMAIwM7GhELuKIAErIAQhqFYbMAQoQAAaf/7QOzACOyABS2ACan/86xAAAAAQBLAAAACwAEAPwAEQH6ABUMAAgAUwAGAAEARwAAABcAAgAAAAAAC7sAG1m3AEazABSxAAAAAAACAFQAAAAWAAIAXAADAFUAVgBVAFwAAwBVAFkAVQBjAAAACgABAGQAZgBoABk=", "base64"))));
const get = name => rt.getStatic("Waits", name, "I"), call = name => rt.invokeStatic("Waits", name, "()V", []);

test("a lock a background thread is busy in is waited for", () => {
    call("slow");
    let interrupted = 0;
    for (let i = 0; i < 20; i++) {
        rt.stepBackgroundThreads(1);
        interrupted += get("half");
        call("look");
    }
    assert.ok(interrupted > 0);
    assert.equal(get("torn"), 0);
    rt.putStatic("Waits", "end", "Z", 1);
    for (let i = 0; i < 20 && rt.hasBackgroundWork(); i++) rt.stepBackgroundThreads(50);
    assert.equal(rt.hasBackgroundWork(), false);
});

test("so is one whose owner sleeps, but no longer than asked", () => {
    call("nap");
    rt.stepBackgroundThreads(5);
    assert.equal(get("half"), 1);
    assert.equal(rt.invokeStatic("Waits", "attempt", "(I)I", [20]), 0);
    call("look");
    assert.deepEqual([get("naps"), get("torn")], [1, 0]);
    assert.equal(rt.invokeStatic("Waits", "attempt", "(I)I", [20]), 1);
});
