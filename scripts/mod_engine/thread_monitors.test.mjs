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
    static void wake() { synchronized (L) { L.notifyAll(); } }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEARAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEABUxvY2tzAQABTAEAEkxqYXZhL2xhbmcvT2JqZWN0OwkACAAODAAPABABAAdjbGFzaGVzAQABSQkACAASDAATABABAAZpbnNpZGUJAAgAFQwAFgAQAQAFdHVybnMKAAgAGAwAGQAGAQAFZW50ZXIKAAIAGwwAHAAGAQAEd2FpdAkACAAeDAAfABABAAV3b2tlbgcAIQEAHmphdmEvbGFuZy9JbnRlcnJ1cHRlZEV4Y2VwdGlvbgkACAAjDAAkABABAAZ3aXRoaW4DAD0JAAkACAAnDAAoACkBAANzdW0BAAFKBwArAQAQamF2YS9sYW5nL1RocmVhZAoACAADCgAqAC4MAAUALwEAFyhMamF2YS9sYW5nL1J1bm5hYmxlOylWCgAqADEMADIABgEABXN0YXJ0CgAIADQMADUABgEABHdvcmsKAAIANwwAOAAGAQAJbm90aWZ5QWxsBwA6AQASamF2YS9sYW5nL1J1bm5hYmxlAQAEQ29kZQEAA3J1bgEADVN0YWNrTWFwVGFibGUHAD8BABNqYXZhL2xhbmcvVGhyb3dhYmxlAQAEaG9sZAEACWhvbGRDbGFzcwEABHdha2UBAAg8Y2xpbml0PgAhAAgAAgABADkABwAYAAsADAAAAAgAEwAQAAAACAAkABAAAAAIAA8AEAAAAAgAFgAQAAAACAAfABAAAAAIACgAKQAAAAgAAQAFAAYAAQA7AAAAEQABAAEAAAAFKrcAAbEAAAAAAAEAPAAGAAEAOwAAALEAAgAEAAAASrIAB1lMwrIADbIAEWCzAA2yABQEYLMAFCvDpwAITSvDLL+4ABeyAAdZTMKyAAe2ABqyABSzAB0rw6cACE4rwy2/pwAITAKzAB2xAAUABgAaAB0AAAAdACAAHQAAACsAOQA8AAAAPAA/ADwAAAAlAEEARAAgAAEAPQAAAC0ABv8AHQACBwAIBwACAAEHAD76AAT/ABkAAgcACAcAAgABBwA++gAEQgcAIAQAKAAZAAYAAQA7AAAAHwACAAAAAAATsgANsgAiYLMADbIAFARgswAUsQAAAAAACAA1AAYAAQA7AAAANwAEAAEAAAAcAzsaEiWiABayACYasgARgoVhswAmhAABp//qsQAAAAEAPQAAAAkAAvwAAgH6ABgACABAAAYAAQA7AAAAYQAEAAIAAAAtsgAHWUvCBLMAEbsAKlm7AAhZtwAstwAttgAwuAAzA7MAESrDpwAITCrDK7+xAAIABgAkACcAAAAnACoAJwAAAAEAPQAAABIAAv8AJwABBwACAAEHAD76AAQAKABBAAYAAQA7AAAAGAABAAAAAAAMBLMAIrgAMwOzACKxAAAAAAAIAEIABgABADsAAABLAAIAAgAAABeyAAdZS8KyAAe2ADYqw6cACEwqwyu/sQACAAYADgARAAAAEQAUABEAAAABAD0AAAASAAL/ABEAAQcAAgABBwA++gAEAAgAQwAGAAEAOwAAABcAAgAAAAAAC7sAAlm3AAGzAAexAAAAAAAA", "base64"))));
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
