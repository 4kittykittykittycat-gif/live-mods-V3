// An asynchronous task that turns on the spot until another thread has done something. It must not run at once: nothing
// else would ever happen (SkinShuffle waits for the client this way, in the middle of the client's constructor).
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
import java.util.concurrent.CompletableFuture;
public class Spin {
	static volatile Object there;
	Object get() { while (there == null) Thread.onSpinWait(); if (there.equals("bad")) throw new IllegalStateException("no"); return there; }
	void run() { while (there == null) Thread.onSpinWait(); }
	static CompletableFuture<Object> start() { there = null; return CompletableFuture.supplyAsync(new Spin()::get); }
	static CompletableFuture<Void> run0() { there = null; return CompletableFuture.runAsync(new Spin()::run); }
	static void arrive(Object o) { there = o; }
}
*/
const SPIN = "yv66vgAAAEEAUwoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEABFNwaW4BAAV0aGVyZQEAEkxqYXZhL2xhbmcvT2JqZWN0OwoADgAPBwAQDAARAAYBABBqYXZhL2xhbmcvVGhyZWFkAQAKb25TcGluV2FpdAgAEwEAA2JhZAoAAgAVDAAWABcBAAZlcXVhbHMBABUoTGphdmEvbGFuZy9PYmplY3Q7KVoHABkBAB9qYXZhL2xhbmcvSWxsZWdhbFN0YXRlRXhjZXB0aW9uCAAbAQACbm8KABgAHQwABQAeAQAVKExqYXZhL2xhbmcvU3RyaW5nOylWCgAIAAMSAAAAIQwAIgAjAQADZ2V0AQAlKExTcGluOylMamF2YS91dGlsL2Z1bmN0aW9uL1N1cHBsaWVyOwoAJQAmBwAnDAAoACkBACZqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZQEAC3N1cHBseUFzeW5jAQBHKExqYXZhL3V0aWwvZnVuY3Rpb24vU3VwcGxpZXI7KUxqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTsSAAEAKwwALAAtAQADcnVuAQAcKExTcGluOylMamF2YS9sYW5nL1J1bm5hYmxlOwoAJQAvDAAwADEBAAhydW5Bc3luYwEAPihMamF2YS9sYW5nL1J1bm5hYmxlOylMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7AQAEQ29kZQEAFCgpTGphdmEvbGFuZy9PYmplY3Q7AQANU3RhY2tNYXBUYWJsZQEABXN0YXJ0AQAqKClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7AQAJU2lnbmF0dXJlAQA+KClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU8TGphdmEvbGFuZy9PYmplY3Q7PjsBAARydW4wAQA8KClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU8TGphdmEvbGFuZy9Wb2lkOz47AQAGYXJyaXZlAQAVKExqYXZhL2xhbmcvT2JqZWN0OylWAQAQQm9vdHN0cmFwTWV0aG9kcxAAMw8FAEAKAAgAQQwAIgAzEAAGDwUARAoACABFDAAsAAYPBgBHCgBIAEkHAEoMAEsATAEAImphdmEvbGFuZy9pbnZva2UvTGFtYmRhTWV0YWZhY3RvcnkBAAttZXRhZmFjdG9yeQEAzChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOwEADElubmVyQ2xhc3NlcwcATwEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAFEBAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAIAAIAAAABAEgACwAMAAAABgABAAUABgABADIAAAARAAEAAQAAAAUqtwABsQAAAAAAAAAiADMAAQAyAAAAPAADAAEAAAAlsgAHxwAJuAANp//3sgAHEhK2ABSZAA27ABhZEhq3ABy/sgAHsAAAAAEANAAAAAUAAwALFAAAACwABgABADIAAAAjAAEAAQAAAA2yAAfHAAm4AA2n//exAAAAAQA0AAAABAACAAsACAA1ADYAAgAyAAAAIAACAAAAAAAUAbMAB7sACFm3AB+6ACAAALgAJLAAAAAAADcAAAACADgACAA5ADYAAgAyAAAAIAACAAAAAAAUAbMAB7sACFm3AB+6ACoAALgALrAAAAAAADcAAAACADoACAA7ADwAAQAyAAAAEQABAAEAAAAFKrMAB7EAAAAAAAIAPQAAABYAAgBGAAMAPgA/AD4ARgADAEIAQwBCAE0AAAAKAAEATgBQAFIAGQ==";
const {rt, ctx, stat, call, text} = jdk(), CF = "Ljava/util/concurrent/CompletableFuture;";
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(SPIN, "base64"))));
const arrive = o => { stat("Spin", "arrive(Ljava/lang/Object;)V", o); for (let i = 0; i < 20; i++) rt.stepBackgroundThreads(5); };
const done = f => call(f, "isDone()Z");

test("a task that spins lets the rest go on and ends with its value", () => {
    for (const start of ["start()" + CF, "run0()" + CF]) {
        const f = stat("Spin", start), next = call(f, `thenApply(Ljava/util/function/Function;)${CF}`, stat("java/util/function/Function", "identity()Ljava/util/function/Function;"));
        assert.deepEqual([done(f), done(next)], [0, 0]);
        arrive("x");
        assert.deepEqual([done(f), done(next)], [1, 1]);
        const v = call(next, "join()Ljava/lang/Object;");
        assert.equal(v && rt.asJsString(v), start.startsWith("start") ? "x" : null);
    }
});

test("what it throws ends the future", () => {
    const f = stat("Spin", "start()" + CF);
    arrive("bad");
    assert.equal(call(f, "isCompletedExceptionally()Z"), 1);
    assert.throws(() => call(f, "join()Ljava/lang/Object;"), e => e.__cls === "java/util/concurrent/CompletionException" && text(e.cause) === "java.lang.IllegalStateException: no");
});
