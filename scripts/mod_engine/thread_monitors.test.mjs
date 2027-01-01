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

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class IoWorker implements Runnable {
    interface Job { void go(int n); }
    static String log = ""; static int written;
    final ConcurrentLinkedQueue<Runnable> queue = new ConcurrentLinkedQueue<>(); boolean running = true;
    public void run() {
        synchronized (this) {
            while (running || !queue.isEmpty()) {
                Runnable r; while ((r = queue.poll()) != null) r.run();
                if (running) try { Thread.sleep(10); } catch (InterruptedException e) { }
            }
        }
    }
    static IoWorker it; static Job job() { return n -> { for (int i = 0; i < n; i++) if (i % 7 == 0) { written++; Thread.yield(); } }; }
    static void start() { it = new IoWorker(); new Thread(it).start(); }
    static void stop() {
        Job j = job(); for (int i = 0; i < 400; i++) it.queue.add(() -> j.go(700));
        it.running = false; synchronized (it) { } log = it.queue.size() + " left, " + written;
    }
}
*/
for (const c of ["yv66vgAAAEEADAcAAgEADElvV29ya2VyJEpvYgcABAEAEGphdmEvbGFuZy9PYmplY3QBAAJnbwEABChJKVYBAAhOZXN0SG9zdAcACQEACElvV29ya2VyAQAMSW5uZXJDbGFzc2VzAQADSm9iBgAAAQADAAAAAAABBAEABQAGAAAAAgAHAAAAAgAIAAoAAAAKAAEAAQAIAAsGCA==",
    "yv66vgAAAEEAiQoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQAqamF2YS91dGlsL2NvbmN1cnJlbnQvQ29uY3VycmVudExpbmtlZFF1ZXVlCgAHAAMJAAsADAcADQwADgAPAQAISW9Xb3JrZXIBAAVxdWV1ZQEALExqYXZhL3V0aWwvY29uY3VycmVudC9Db25jdXJyZW50TGlua2VkUXVldWU7CQALABEMABIAEwEAB3J1bm5pbmcBAAFaCgAHABUMABYAFwEAB2lzRW1wdHkBAAMoKVoKAAcAGQwAGgAbAQAEcG9sbAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7BwAdAQASamF2YS9sYW5nL1J1bm5hYmxlCwAcAB8MACAABgEAA3J1bgUAAAAAAAAACgoAJAAlBwAmDAAnACgBABBqYXZhL2xhbmcvVGhyZWFkAQAFc2xlZXABAAQoSilWBwAqAQAeamF2YS9sYW5nL0ludGVycnVwdGVkRXhjZXB0aW9uEgAAACwMAC0ALgEAAmdvAQAQKClMSW9Xb3JrZXIkSm9iOwoACwADCQALADEMADIAMwEAAml0AQAKTElvV29ya2VyOwoAJAA1DAAFADYBABcoTGphdmEvbGFuZy9SdW5uYWJsZTspVgoAJAA4DAA5AAYBAAVzdGFydAoACwA7DAA8AC4BAANqb2ISAAEAPgwAIAA/AQAkKExJb1dvcmtlciRKb2I7KUxqYXZhL2xhbmcvUnVubmFibGU7CgAHAEEMAEIAQwEAA2FkZAEAFShMamF2YS9sYW5nL09iamVjdDspWgoABwBFDABGAEcBAARzaXplAQADKClJCQALAEkMAEoASwEAB3dyaXR0ZW4BAAFJEgACAE0MAE4ATwEAF21ha2VDb25jYXRXaXRoQ29uc3RhbnRzAQAWKElJKUxqYXZhL2xhbmcvU3RyaW5nOwkACwBRDABSAFMBAANsb2cBABJMamF2YS9sYW5nL1N0cmluZzsLAFUAVgcAVwwALQBYAQAMSW9Xb3JrZXIkSm9iAQAEKEkpVgoAJABaDABbAAYBAAV5aWVsZAgAXQEAAAEACVNpZ25hdHVyZQEAQkxqYXZhL3V0aWwvY29uY3VycmVudC9Db25jdXJyZW50TGlua2VkUXVldWU8TGphdmEvbGFuZy9SdW5uYWJsZTs+OwEABENvZGUBAA1TdGFja01hcFRhYmxlBwBjAQATamF2YS9sYW5nL1Rocm93YWJsZQEABHN0b3ABAA1sYW1iZGEkc3RvcCQwAQARKExJb1dvcmtlciRKb2I7KVYBAAxsYW1iZGEkam9iJDABAAg8Y2xpbml0PgEAC05lc3RNZW1iZXJzAQAQQm9vdHN0cmFwTWV0aG9kcxAAWA8GAG0KAAsAbgwAZwBYEAAGDwYAcQoACwByDABlAGYIAHQBAAkBIGxlZnQsIAEPBgB2CgB3AHgHAHkMAHoAewEAImphdmEvbGFuZy9pbnZva2UvTGFtYmRhTWV0YWZhY3RvcnkBAAttZXRhZmFjdG9yeQEAzChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOw8GAH0KAH4AfwcAgAwATgCBAQAkamF2YS9sYW5nL2ludm9rZS9TdHJpbmdDb25jYXRGYWN0b3J5AQCYKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9TdHJpbmc7W0xqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMBAANKb2IHAIUBACVqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwBwCHAQAeamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzAQAGTG9va3VwACEACwACAAEAHAAFAAgAUgBTAAAACABKAEsAAAAQAA4ADwABAF4AAAACAF8AAAASABMAAAAIADIAMwAAAAgAAQAFAAYAAQBgAAAAIQADAAEAAAAVKrcAASq7AAdZtwAJtQAKKgS1ABCxAAAAAAABACAABgABAGAAAACWAAIABQAAAE4qWUzCKrQAEJoADSq0AAq2ABSaAC8qtAAKtgAYwAAcWU3GAAwsuQAeAQCn/+sqtAAQmQANFAAhuAAjpwAETqf/xivDpwAKOgQrwxkEv7EAAwA0ADoAPQApAAQAQwBGAAAARgBKAEYAAAABAGEAAAAeAAj8AAQHAAIQ/AAXBwAcTwcAKfoAAAJEBwBi+gAGAAgAPAAuAAEAYAAAABIAAQAAAAAABroAKwAAsAAAAAAACAA5AAYAAQBgAAAAJAADAAAAAAAYuwALWbcAL7MAMLsAJFmyADC3ADS2ADexAAAAAAAIAGQABgABAGAAAACQAAIAAwAAAE+4ADpLAzwbEQGQogAZsgAwtAAKKroAPQAAtgBAV4QBAaf/5rIAMAO1ABCyADBZTMIrw6cACE0rwyy/sgAwtAAKtgBEsgBIugBMAACzAFCxAAIAMAAyADUAAAA1ADgANQAAAAEAYQAAAB8ABP0ABgcAVQH6ABz/ABEAAgcAVQcAAgABBwBi+gAEEAoAZQBmAAEAYAAAABYAAgABAAAACioRAry5AFQCALEAAAAAEAoAZwBYAAEAYAAAADwAAgACAAAAIAM8GxqiABsbEAdwmgAOsgBIBGCzAEi4AFmEAQGn/+axAAAAAQBhAAAACgAD/AACARb6AAUACABoAAYAAQBgAAAAEgABAAAAAAAGElyzAFCxAAAAAAADAGkAAAAEAAEAVQBqAAAAHAADAHUAAwBrAGwAawB1AAMAbwBwAG8AfAABAHMAggAAABIAAgBVAAsAgwYIAIQAhgCIABk="])
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(c, "base64"))));

test("who waits for the monitor of a thread that writes files has them all written, also if that one sleeps", () => {
    rt.invokeStatic("IoWorker", "start", "()V", []);
    for (let i = 0; i < 5; i++) rt.stepBackgroundThreads(20);
    rt.invokeStatic("IoWorker", "stop", "()V", []);
    assert.equal(rt.getStatic("IoWorker", "log", "Ljava/lang/String;"), "0 left, 40000");
});
