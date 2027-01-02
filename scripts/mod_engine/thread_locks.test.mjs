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

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class Loads {
    static final Object ENTRY = new Object();
    static final ExecutorService POOL = Executors.newFixedThreadPool(2);
    static final CountDownLatch LOADED = new CountDownLatch(1);
    static String value, seen = "";
    static String ask(String who) {
        if (Thread.holdsLock(ENTRY)) return who + " recursive";
        try { LOADED.await(); } catch (InterruptedException e) { return "interrupted"; }
        return who + " " + value;
    }
    static CompletableFuture<String> own, common;
    static String load() {
        synchronized (ENTRY) {
            own = CompletableFuture.supplyAsync(() -> ask("own"), POOL);
            common = CompletableFuture.supplyAsync(() -> ask("common"));
            value = "loaded";
            seen = own.isDone() + " " + common.isDone() + " " + Thread.holdsLock(ENTRY);
        }
        LOADED.countDown();
        return seen + ", " + own.join() + ", " + common.join() + ", " + CompletableFuture.supplyAsync(() -> ask("later"), POOL).join();
    }
    public static void main(String[] a) { System.out.println(load()); POOL.shutdown(); }
}
*/
test("a task handed over in a synchronized block is not inside it", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAtwoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEABUxvYWRzAQAFRU5UUlkBABJMamF2YS9sYW5nL09iamVjdDsKAA4ADwcAEAwAEQASAQAQamF2YS9sYW5nL1RocmVhZAEACWhvbGRzTG9jawEAFShMamF2YS9sYW5nL09iamVjdDspWhIAAAAUDAAVABYBABdtYWtlQ29uY2F0V2l0aENvbnN0YW50cwEAJihMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7CQAIABgMABkAGgEABkxPQURFRAEAJUxqYXZhL3V0aWwvY29uY3VycmVudC9Db3VudERvd25MYXRjaDsKABwAHQcAHgwAHwAGAQAjamF2YS91dGlsL2NvbmN1cnJlbnQvQ291bnREb3duTGF0Y2gBAAVhd2FpdAcAIQEAHmphdmEvbGFuZy9JbnRlcnJ1cHRlZEV4Y2VwdGlvbggAIwEAC2ludGVycnVwdGVkCQAIACUMACYAJwEABXZhbHVlAQASTGphdmEvbGFuZy9TdHJpbmc7EgABACkMABUAKgEAOChMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7EgACACwMAC0ALgEAA2dldAEAHygpTGphdmEvdXRpbC9mdW5jdGlvbi9TdXBwbGllcjsJAAgAMAwAMQAyAQAEUE9PTAEAJkxqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvclNlcnZpY2U7CgA0ADUHADYMADcAOAEAJmphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlAQALc3VwcGx5QXN5bmMBAGYoTGphdmEvdXRpbC9mdW5jdGlvbi9TdXBwbGllcjtMamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3I7KUxqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTsJAAgAOgwAOwA8AQADb3duAQAoTGphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlOxIAAwAsCgA0AD8MADcAQAEARyhMamF2YS91dGlsL2Z1bmN0aW9uL1N1cHBsaWVyOylMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7CQAIAEIMAEMAPAEABmNvbW1vbggARQEABmxvYWRlZAoANABHDABIAEkBAAZpc0RvbmUBAAMoKVoSAAQASwwAFQBMAQAXKFpaWilMamF2YS9sYW5nL1N0cmluZzsJAAgATgwATwAnAQAEc2VlbgoAHABRDABSAAYBAAljb3VudERvd24KADQAVAwAVQBWAQAEam9pbgEAFCgpTGphdmEvbGFuZy9PYmplY3Q7BwBYAQAQamF2YS9sYW5nL1N0cmluZxIABQAsEgAGAFsMABUAXAEAXChMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7CQBeAF8HAGAMAGEAYgEAEGphdmEvbGFuZy9TeXN0ZW0BAANvdXQBABVMamF2YS9pby9QcmludFN0cmVhbTsKAAgAZAwAZQBmAQAEbG9hZAEAFCgpTGphdmEvbGFuZy9TdHJpbmc7CgBoAGkHAGoMAGsAbAEAE2phdmEvaW8vUHJpbnRTdHJlYW0BAAdwcmludGxuAQAVKExqYXZhL2xhbmcvU3RyaW5nOylWCwBuAG8HAHAMAHEABgEAJGphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9yU2VydmljZQEACHNodXRkb3duCABzAQAFbGF0ZXIKAAgAdQwAdgAWAQADYXNrCABDCAA7CgB6AHsHAHwMAH0AfgEAHmphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9ycwEAEm5ld0ZpeGVkVGhyZWFkUG9vbAEAKShJKUxqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvclNlcnZpY2U7CgAcAIAMAAUAgQEABChJKVYIAIMBAAABAAlTaWduYXR1cmUBADxMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU8TGphdmEvbGFuZy9TdHJpbmc7PjsBAARDb2RlAQANU3RhY2tNYXBUYWJsZQcAiQEAE2phdmEvbGFuZy9UaHJvd2FibGUBAARtYWluAQAWKFtMamF2YS9sYW5nL1N0cmluZzspVgEADWxhbWJkYSRsb2FkJDIBAA1sYW1iZGEkbG9hZCQxAQANbGFtYmRhJGxvYWQkMAEACDxjbGluaXQ+AQAQQm9vdHN0cmFwTWV0aG9kcwgAkgEACwEgcmVjdXJzaXZlCACUAQADASABEABWDwYAlwoACACYDACOAGYQAGYPBgCbCgAIAJwMAI0AZggAngEABQEgASABDwYAoAoACAChDACMAGYIAKMBAAoBLCABLCABLCABDwYApQoApgCnBwCoDAAVAKkBACRqYXZhL2xhbmcvaW52b2tlL1N0cmluZ0NvbmNhdEZhY3RvcnkBAJgoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL1N0cmluZztbTGphdmEvbGFuZy9PYmplY3Q7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOw8GAKsKAKwArQcArgwArwCwAQAiamF2YS9sYW5nL2ludm9rZS9MYW1iZGFNZXRhZmFjdG9yeQEAC21ldGFmYWN0b3J5AQDMKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7AQAMSW5uZXJDbGFzc2VzBwCzAQAlamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cAcAtQEAHmphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcwEABkxvb2t1cAAhAAgAAgAAAAcAGAALAAwAAAAYADEAMgAAABgAGQAaAAAACAAmACcAAAAIAE8AJwAAAAgAOwA8AAEAhAAAAAIAhQAIAEMAPAABAIQAAAACAIUACAABAAUABgABAIYAAAARAAEAAQAAAAUqtwABsQAAAAAACAB2ABYAAQCGAAAASQACAAIAAAAnsgAHuAANmQAKKroAEwAAsLIAF7YAG6cAB0wSIrAqsgAkugAoAACwAAEAEAAWABkAIAABAIcAAAAIAAMQSAcAIAMACABlAGYAAQCGAAAArgAFAAIAAAB6sgAHWUvCugArAACyAC+4ADOzADm6AD0AALgAPrMAQRJEswAksgA5tgBGsgBBtgBGsgAHuAANugBKAACzAE0qw6cACEwqwyu/sgAXtgBQsgBNsgA5tgBTwABXsgBBtgBTwABXugBZAACyAC+4ADO2AFPAAFe6AFoAALAAAgAGAEAAQwAAAEMARgBDAAAAAQCHAAAAEgAC/wBDAAEHAAIAAQcAiPoABAAJAIoAiwABAIYAAAAeAAIAAQAAABKyAF24AGO2AGeyAC+5AG0BALEAAAAAEAoAjABmAAEAhgAAABIAAQAAAAAABhJyuAB0sAAAAAAQCgCNAGYAAQCGAAAAEgABAAAAAAAGEne4AHSwAAAAABAKAI4AZgABAIYAAAASAAEAAAAAAAYSeLgAdLAAAAAAAAgAjwAGAAEAhgAAAC4AAwAAAAAAIrsAAlm3AAGzAAcFuAB5swAvuwAcWQS3AH+zABcSgrMATbEAAAAAAAIAkAAAADgABwCkAAEAkQCkAAEAkwCqAAMAlQCWAJkAqgADAJUAmgCZAKQAAQCdAKoAAwCVAJ8AmQCkAAEAogCxAAAACgABALIAtAC2ABk=", "base64"))));
    // As on JDK 25. Custom Player Models loads its models this way, from a Guava cache.
    assert.equal(String(rt.invokeStatic("Loads", "load", "()Ljava/lang/String;", [])), "false false true, own loaded, common loaded, later loaded");
});

/* javac --release 21 -g:none
import java.util.*;
import java.util.concurrent.locks.StampedLock;
public class Stamps {
    static final StampedLock L = new StampedLock(); static final ArrayList<Integer> ALL = new ArrayList<>(); static int odd; static String log = "";
    static void pair(int n) {
        long s = L.writeLock();
        try { ALL.add(n); for (int i = 0; i < 50; i++) { odd = 1; Thread.yield(); } odd = 0; ALL.add(n); } finally { L.unlockWrite(s); }
    }
    static void start() { new Thread(() -> { for (int i = 0; i < 20; i++) pair(i); }).start(); }
    static void look() {
        long s = L.tryOptimisticRead(); int n = ALL.size(), o = odd;
        if (!L.validate(s)) { s = L.readLock(); try { n = ALL.size(); o = odd; } finally { L.unlockRead(s); } }
        if (n % 2 != 0 || o != 0) log += "torn ";
    }
    static void mine() { pair(-1); int at = ALL.indexOf(-1); if (ALL.get(at + 1) != -1) log += "mixed "; ALL.remove(at); ALL.remove(at); }
    static int size() { return ALL.size(); }
}
*/
test("a StampedLock keeps the game out until the thread that was stopped inside has given it back", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAkAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEABlN0YW1wcwEAAUwBAChMamF2YS91dGlsL2NvbmN1cnJlbnQvbG9ja3MvU3RhbXBlZExvY2s7CgAOAA8HABAMABEAEgEAJmphdmEvdXRpbC9jb25jdXJyZW50L2xvY2tzL1N0YW1wZWRMb2NrAQAJd3JpdGVMb2NrAQADKClKCQAIABQMABUAFgEAA0FMTAEAFUxqYXZhL3V0aWwvQXJyYXlMaXN0OwoAGAAZBwAaDAAbABwBABFqYXZhL2xhbmcvSW50ZWdlcgEAB3ZhbHVlT2YBABYoSSlMamF2YS9sYW5nL0ludGVnZXI7CgAeAB8HACAMACEAIgEAE2phdmEvdXRpbC9BcnJheUxpc3QBAANhZGQBABUoTGphdmEvbGFuZy9PYmplY3Q7KVoJAAgAJAwAJQAmAQADb2RkAQABSQoAKAApBwAqDAArAAYBABBqYXZhL2xhbmcvVGhyZWFkAQAFeWllbGQKAA4ALQwALgAvAQALdW5sb2NrV3JpdGUBAAQoSilWEgAAADEMADIAMwEAA3J1bgEAFigpTGphdmEvbGFuZy9SdW5uYWJsZTsKACgANQwABQA2AQAXKExqYXZhL2xhbmcvUnVubmFibGU7KVYKACgAOAwAOQAGAQAFc3RhcnQKAA4AOwwAPAASAQARdHJ5T3B0aW1pc3RpY1JlYWQKAB4APgwAPwBAAQAEc2l6ZQEAAygpSQoADgBCDABDAEQBAAh2YWxpZGF0ZQEABChKKVoKAA4ARgwARwASAQAIcmVhZExvY2sKAA4ASQwASgAvAQAKdW5sb2NrUmVhZAkACABMDABNAE4BAANsb2cBABJMamF2YS9sYW5nL1N0cmluZzsSAAEAUAwAUQBSAQAXbWFrZUNvbmNhdFdpdGhDb25zdGFudHMBACYoTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwoACABUDABVAFYBAARwYWlyAQAEKEkpVgoAHgBYDABZAFoBAAdpbmRleE9mAQAVKExqYXZhL2xhbmcvT2JqZWN0OylJCgAeAFwMAF0AXgEAA2dldAEAFShJKUxqYXZhL2xhbmcvT2JqZWN0OwoAGABgDABhAEABAAhpbnRWYWx1ZRIAAgBQCgAeAGQMAGUAXgEABnJlbW92ZQoADgADCgAeAAMIAGkBAAABAAlTaWduYXR1cmUBACpMamF2YS91dGlsL0FycmF5TGlzdDxMamF2YS9sYW5nL0ludGVnZXI7PjsBAARDb2RlAQANU3RhY2tNYXBUYWJsZQcAbwEAE2phdmEvbGFuZy9UaHJvd2FibGUBAARsb29rAQAEbWluZQEADmxhbWJkYSRzdGFydCQwAQAIPGNsaW5pdD4BABBCb290c3RyYXBNZXRob2RzEAAGDwYAdwoACAB4DAByAAYIAHoBAAYBdG9ybiAIAHwBAAcBbWl4ZWQgDwYAfgoAfwCABwCBDACCAIMBACJqYXZhL2xhbmcvaW52b2tlL0xhbWJkYU1ldGFmYWN0b3J5AQALbWV0YWZhY3RvcnkBAMwoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlOylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsPBgCFCgCGAIcHAIgMAFEAiQEAJGphdmEvbGFuZy9pbnZva2UvU3RyaW5nQ29uY2F0RmFjdG9yeQEAmChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvU3RyaW5nO1tMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7AQAMSW5uZXJDbGFzc2VzBwCMAQAlamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cAcAjgEAHmphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcwEABkxvb2t1cAAhAAgAAgAAAAQAGAALAAwAAAAYABUAFgABAGoAAAACAGsACAAlACYAAAAIAE0ATgAAAAgAAQAFAAYAAQBsAAAAEQABAAEAAAAFKrcAAbEAAAAAAAgAVQBWAAEAbAAAAH4AAwAFAAAATbIAB7YADUCyABMauAAXtgAdVwM+HRAyogAQBLMAI7gAJ4QDAaf/8AOzACOyABMauAAXtgAdV7IABx+2ACynAA86BLIABx+2ACwZBL+xAAIABwA2AEAAAABAAEIAQAAAAAEAbQAAAA8ABP0AFAQB+gASWAcAbgsACAA5AAYAAQBsAAAAHAADAAAAAAAQuwAoWboAMAAAtwA0tgA3sQAAAAAACABwAAYAAQBsAAAAjgADAAUAAABasgAHtgA6P7IAE7YAPT2yACM+sgAHHrYAQZoAK7IAB7YART+yABO2AD09sgAjPrIABx62AEinAA86BLIABx62AEgZBL8cBXCaAAcdmQAOsgBLugBPAACzAEuxAAIAIwAuADgAAAA4ADoAOAAAAAEAbQAAABIABP8AOAADBAEBAAEHAG4LCQoACABxAAYAAQBsAAAAVgADAAEAAAA+ArgAU7IAEwK4ABe2AFc7sgATGgRgtgBbwAAYtgBfAp8ADrIAS7oAYgAAswBLsgATGrYAY1eyABMatgBjV7EAAAABAG0AAAAGAAH8AC0BAAgAPwBAAAEAbAAAABMAAQAAAAAAB7IAE7YAPawAAAAAEAoAcgAGAAEAbAAAAC4AAgABAAAAEwM7GhAUogANGrgAU4QAAaf/87EAAAABAG0AAAAJAAL8AAIB+gAPAAgAcwAGAAEAbAAAACYAAgAAAAAAGrsADlm3AGazAAe7AB5ZtwBnswATEmizAEuxAAAAAAACAHQAAAAYAAMAfQADAHUAdgB1AIQAAQB5AIQAAQB7AIoAAAAKAAEAiwCNAI8AGQ==", "base64"))));
    const call = name => rt.invokeStatic("Stamps", name, "()V", []);
    call("start");
    for (let i = 0; i < 400 && rt.hasBackgroundWork(); i++) { rt.stepBackgroundThreads(1); call("look"); if (i % 3 === 0) call("mine"); }
    for (let i = 0; i < 99 && rt.hasBackgroundWork(); i++) rt.stepBackgroundThreads(50);
    assert.equal(rt.getStatic("Stamps", "log", "Ljava/lang/String;"), "");
    assert.equal(rt.invokeStatic("Stamps", "size", "()I", []), 40);
});
