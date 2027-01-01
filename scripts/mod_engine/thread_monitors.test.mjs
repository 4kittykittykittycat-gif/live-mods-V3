// A background thread that gets a turn in the middle of another thread's synchronized block waits for the monitor.
// Xaero's map read a world half made that way: its map thread ran while the game was still changing the dimension.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
public class Locks implements Runnable {
    static final Object L = new Object();
    static int inside, within, clashes, turns, woken; static long sum;
    public void run() {
        synchronized (L) { clashes += inside; turns++; }
        enter();
        try { synchronized (L) { L.wait(); woken = turns; } } catch (InterruptedException e) { woken = -1; }
    }
    static synchronized void enter() { clashes += within; turns++; }
    static void work() { for (int i = 0; i < 4000000; i++) sum += i ^ inside; }
    static void hold() { synchronized (L) { inside = 1; new Thread(new Locks()).start(); work(); inside = 0; } }
    static synchronized void holdClass() { within = 1; work(); within = 0; }
    static int half, torn; static volatile boolean end;
    static void slow() { new Thread(() -> { while (!end) synchronized (L) { half = 1; for (int i = 0; i < 3000; i++) sum += i; half = 0; } }).start(); }
    static void look() { synchronized (L) { torn += half; } }
    static void wake() { synchronized (L) { L.notifyAll(); } }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAZgoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEABUxvY2tzAQABTAEAEkxqYXZhL2xhbmcvT2JqZWN0OwkACAAODAAPABABAAdjbGFzaGVzAQABSQkACAASDAATABABAAZpbnNpZGUJAAgAFQwAFgAQAQAFdHVybnMKAAgAGAwAGQAGAQAFZW50ZXIKAAIAGwwAHAAGAQAEd2FpdAkACAAeDAAfABABAAV3b2tlbgcAIQEAHmphdmEvbGFuZy9JbnRlcnJ1cHRlZEV4Y2VwdGlvbgkACAAjDAAkABABAAZ3aXRoaW4DAD0JAAkACAAnDAAoACkBAANzdW0BAAFKBwArAQAQamF2YS9sYW5nL1RocmVhZAoACAADCgAqAC4MAAUALwEAFyhMamF2YS9sYW5nL1J1bm5hYmxlOylWCgAqADEMADIABgEABXN0YXJ0CgAIADQMADUABgEABHdvcmsSAAAANwwAOAA5AQADcnVuAQAWKClMamF2YS9sYW5nL1J1bm5hYmxlOwkACAA7DAA8ABABAAR0b3JuCQAIAD4MAD8AEAEABGhhbGYKAAIAQQwAQgAGAQAJbm90aWZ5QWxsCQAIAEQMAEUARgEAA2VuZAEAAVoHAEgBABJqYXZhL2xhbmcvUnVubmFibGUBAARDb2RlAQANU3RhY2tNYXBUYWJsZQcATAEAE2phdmEvbGFuZy9UaHJvd2FibGUBAARob2xkAQAJaG9sZENsYXNzAQAEc2xvdwEABGxvb2sBAAR3YWtlAQANbGFtYmRhJHNsb3ckMAEACDxjbGluaXQ+AQAQQm9vdHN0cmFwTWV0aG9kcxAABg8GAFcKAAgAWAwAUgAGDwYAWgoAWwBcBwBdDABeAF8BACJqYXZhL2xhbmcvaW52b2tlL0xhbWJkYU1ldGFmYWN0b3J5AQALbWV0YWZhY3RvcnkBAMwoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlOylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMHAGIBACVqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwBwBkAQAeamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzAQAGTG9va3VwACEACAACAAEARwAKABgACwAMAAAACAATABAAAAAIACQAEAAAAAgADwAQAAAACAAWABAAAAAIAB8AEAAAAAgAKAApAAAACAA/ABAAAAAIADwAEAAAAEgARQBGAAAACwABAAUABgABAEkAAAARAAEAAQAAAAUqtwABsQAAAAAAAQA4AAYAAQBJAAAAsQACAAQAAABKsgAHWUzCsgANsgARYLMADbIAFARgswAUK8OnAAhNK8Msv7gAF7IAB1lMwrIAB7YAGrIAFLMAHSvDpwAITivDLb+nAAhMArMAHbEABQAGABoAHQAAAB0AIAAdAAAAKwA5ADwAAAA8AD8APAAAACUAQQBEACAAAQBKAAAALQAG/wAdAAIHAAgHAAIAAQcAS/oABP8AGQACBwAIBwACAAEHAEv6AARCBwAgBAAoABkABgABAEkAAAAfAAIAAAAAABOyAA2yACJgswANsgAUBGCzABSxAAAAAAAIADUABgABAEkAAAA3AAQAAQAAABwDOxoSJaIAFrIAJhqyABGChWGzACaEAAGn/+qxAAAAAQBKAAAACQAC/AACAfoAGAAIAE0ABgABAEkAAABhAAQAAgAAAC2yAAdZS8IEswARuwAqWbsACFm3ACy3AC22ADC4ADMDswARKsOnAAhMKsMrv7EAAgAGACQAJwAAACcAKgAnAAAAAQBKAAAAEgAC/wAnAAEHAAIAAQcAS/oABAAoAE4ABgABAEkAAAAYAAEAAAAAAAwEswAiuAAzA7MAIrEAAAAAAAgATwAGAAEASQAAABwAAwAAAAAAELsAKlm6ADYAALcALbYAMLEAAAAAAAgAUAAGAAEASQAAAE8AAgACAAAAG7IAB1lLwrIAOrIAPWCzADoqw6cACEwqwyu/sQACAAYAEgAVAAAAFQAYABUAAAABAEoAAAASAAL/ABUAAQcAAgABBwBL+gAEAAgAUQAGAAEASQAAAEsAAgACAAAAF7IAB1lLwrIAB7YAQCrDpwAITCrDK7+xAAIABgAOABEAAAARABQAEQAAAAEASgAAABIAAv8AEQABBwACAAEHAEv6AAQQCgBSAAYAAQBJAAAAcQAEAAMAAAA6sgBDmgA2sgAHWUvCBLMAPQM8GxELuKIAErIAJhuFYbMAJoQBAaf/7QOzAD0qw6cACE0qwyy/p//KsQACAAwALgAxAAAAMQA0ADEAAAABAEoAAAAVAAYA/QARBwACAfoAFUgHAEv6AAQCAAgAUwAGAAEASQAAABcAAgAAAAAAC7sAAlm3AAGzAAexAAAAAAACAFQAAAAMAAEAWQADAFUAVgBVAGAAAAAKAAEAYQBjAGUAGQ==", "base64"))));
const get = name => rt.getStatic("Locks", name, "I"), call = name => rt.invokeStatic("Locks", name, "()V", []);
const turns = n => { for (let i = 0; i < n; i++) rt.stepBackgroundThreads(50); };

test("a monitor keeps other threads out, and Object.wait gives it up", () => {
    call("hold");
    assert.equal(get("turns"), 0);
    call("holdClass");
    assert.ok(get("turns") <= 1);
    turns(9);
    assert.deepEqual([get("turns"), get("clashes"), get("woken")], [2, 0, 0]);
    call("wake");
    turns(9);
    assert.equal(get("woken"), 2);
    assert.equal(rt.hasBackgroundWork(), false);
    assert.equal(rt._monCount(rt.getStatic("Locks", "L", "Ljava/lang/Object;")), 0);
});

test("the game's thread does not walk into a block a background thread was interrupted in", () => {
    call("slow");
    let interrupted = 0;
    for (let i = 0; i < 40; i++) {
        rt.stepBackgroundThreads(1);
        interrupted += get("half");
        call("look");
    }
    assert.ok(interrupted > 0);
    assert.equal(get("torn"), 0);
    rt.putStatic("Locks", "end", "Z", 1);
    turns(9);
    assert.equal(rt.hasBackgroundWork(), false);
});
