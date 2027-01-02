// A task given to a pool with submit() runs at once where it can. One that waits for others gets a thread: run at once,
// Minecraft Comes Alive's search for a village waited for a chunk that only the code it held up could bring.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class Submits {
    static final CompletableFuture<String> F = new CompletableFuture<>();
    static String log = ""; static final Semaphore S = new Semaphore(1); static Future<String> answer;
    void search() {
        try { S.acquire(); log += "a"; log += wait(F); } catch (Exception e) { log += e; } finally { S.release(); }
    }
    static String wait(Future<String> f) throws Exception { return f.get(); }
    static void start() {
        Submits me = new Submits();
        ExecutorService one = Executors.newSingleThreadExecutor();
        one.submit(() -> me.search());
        answer = one.submit(() -> { log += "c"; return "after " + wait(F); });
        one.submit(() -> { log += "d"; });
        Executors.newVirtualThreadPerTaskExecutor().submit(() -> me.search());
    }
    static void done() { F.complete("b"); }
    static String answer() throws Exception { return answer.get(); }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEApwoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEAB1N1Ym1pdHMBAAFTAQAgTGphdmEvdXRpbC9jb25jdXJyZW50L1NlbWFwaG9yZTsKAA4ADwcAEAwAEQAGAQAeamF2YS91dGlsL2NvbmN1cnJlbnQvU2VtYXBob3JlAQAHYWNxdWlyZQkACAATDAAUABUBAANsb2cBABJMamF2YS9sYW5nL1N0cmluZzsSAAAAFwwAGAAZAQAXbWFrZUNvbmNhdFdpdGhDb25zdGFudHMBACYoTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwkACAAbDAAcAB0BAAFGAQAoTGphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlOwoACAAfDAAgACEBAAR3YWl0AQAxKExqYXZhL3V0aWwvY29uY3VycmVudC9GdXR1cmU7KUxqYXZhL2xhbmcvU3RyaW5nOxIAAQAjDAAYACQBADgoTGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwoADgAmDAAnAAYBAAdyZWxlYXNlBwApAQATamF2YS9sYW5nL0V4Y2VwdGlvbgoAKwAsBwAtDAAuAC8BABBqYXZhL2xhbmcvU3RyaW5nAQAHdmFsdWVPZgEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9TdHJpbmc7CwAxADIHADMMADQANQEAG2phdmEvdXRpbC9jb25jdXJyZW50L0Z1dHVyZQEAA2dldAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7CgAIAAMKADgAOQcAOgwAOwA8AQAeamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JzAQAXbmV3U2luZ2xlVGhyZWFkRXhlY3V0b3IBACgoKUxqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvclNlcnZpY2U7EgACAD4MAD8AQAEAA3J1bgEAHyhMU3VibWl0czspTGphdmEvbGFuZy9SdW5uYWJsZTsLAEIAQwcARAwARQBGAQAkamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JTZXJ2aWNlAQAGc3VibWl0AQAzKExqYXZhL2xhbmcvUnVubmFibGU7KUxqYXZhL3V0aWwvY29uY3VycmVudC9GdXR1cmU7EgADAEgMAEkASgEABGNhbGwBACEoKUxqYXZhL3V0aWwvY29uY3VycmVudC9DYWxsYWJsZTsLAEIATAwARQBNAQA+KExqYXZhL3V0aWwvY29uY3VycmVudC9DYWxsYWJsZTspTGphdmEvdXRpbC9jb25jdXJyZW50L0Z1dHVyZTsJAAgATwwAUABRAQAGYW5zd2VyAQAdTGphdmEvdXRpbC9jb25jdXJyZW50L0Z1dHVyZTsSAAQAUwwAPwBUAQAWKClMamF2YS9sYW5nL1J1bm5hYmxlOwoAOABWDABXADwBAB9uZXdWaXJ0dWFsVGhyZWFkUGVyVGFza0V4ZWN1dG9yCABZAQABYgoAWwBcBwBdDABeAF8BACZqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZQEACGNvbXBsZXRlAQAVKExqYXZhL2xhbmcvT2JqZWN0OylaEgAFABcSAAYAFxIABwAXCgAIAGQMAGUABgEABnNlYXJjaAoAWwADCABoAQAACgAOAGoMAAUAawEABChJKVYBAAlTaWduYXR1cmUBADxMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU8TGphdmEvbGFuZy9TdHJpbmc7PjsBADFMamF2YS91dGlsL2NvbmN1cnJlbnQvRnV0dXJlPExqYXZhL2xhbmcvU3RyaW5nOz47AQAEQ29kZQEADVN0YWNrTWFwVGFibGUHAHIBABNqYXZhL2xhbmcvVGhyb3dhYmxlAQAKRXhjZXB0aW9ucwEARShMamF2YS91dGlsL2NvbmN1cnJlbnQvRnV0dXJlPExqYXZhL2xhbmcvU3RyaW5nOz47KUxqYXZhL2xhbmcvU3RyaW5nOwEABXN0YXJ0AQAEZG9uZQEAFCgpTGphdmEvbGFuZy9TdHJpbmc7AQAObGFtYmRhJHN0YXJ0JDIBAA5sYW1iZGEkc3RhcnQkMQEADmxhbWJkYSRzdGFydCQwAQAMKExTdWJtaXRzOylWAQAIPGNsaW5pdD4BABBCb290c3RyYXBNZXRob2RzCAB/AQACAWEIAIEBAAIBARAABg8GAIQKAAgAhQwAegB7EAA1DwYAiAoACACJDAB5AHcQAHcPBgCMCgAIAI0MAHgABggAjwEAAgFkCACRAQACAWMIAJMBAAdhZnRlciABDwYAlQoAlgCXBwCYDAAYAJkBACRqYXZhL2xhbmcvaW52b2tlL1N0cmluZ0NvbmNhdEZhY3RvcnkBAJgoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL1N0cmluZztbTGphdmEvbGFuZy9PYmplY3Q7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOw8GAJsKAJwAnQcAngwAnwCgAQAiamF2YS9sYW5nL2ludm9rZS9MYW1iZGFNZXRhZmFjdG9yeQEAC21ldGFmYWN0b3J5AQDMKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7AQAMSW5uZXJDbGFzc2VzBwCjAQAlamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cAcApQEAHmphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcwEABkxvb2t1cAAhAAgAAgAAAAQAGAAcAB0AAQBsAAAAAgBtAAgAFAAVAAAAGAALAAwAAAAIAFAAUQABAGwAAAACAG4ACgABAAUABgABAG8AAAARAAEAAQAAAAUqtwABsQAAAAAAAABlAAYAAQBvAAAAgwACAAMAAABOsgAHtgANsgASugAWAACzABKyABKyABq4AB66ACIAALMAErIAB7YAJacAJUyyABIruAAqugAiAACzABKyAAe2ACWnAAxNsgAHtgAlLL+xAAMAAAAiACsAKAAAACIARAAAACsAOwBEAAAAAQBwAAAACwADawcAKFgHAHEIAAgAIAAhAAMAbwAAABYAAQABAAAACiq5ADABAMAAK7AAAAAAAHMAAAAEAAEAKABsAAAAAgB0AAgAdQAGAAEAbwAAAE8AAgACAAAAQ7sACFm3ADZLuAA3TCsqugA9AAC5AEECAFcrugBHAAC5AEsCALMATiu6AFIAALkAQQIAV7gAVSq6AD0AALkAQQIAV7EAAAAAAAgAdgAGAAEAbwAAABYAAgAAAAAACrIAGhJYtgBaV7EAAAAAAAgAUAB3AAIAbwAAABgAAQAAAAAADLIATrkAMAEAwAArsAAAAAAAcwAAAAQAAQAoEAoAeAAGAAEAbwAAABgAAQAAAAAADLIAEroAYAAAswASsQAAAAAQCgB5AHcAAgBvAAAAIwABAAAAAAAXsgASugBhAACzABKyABq4AB66AGIAALAAAAAAAHMAAAAEAAEAKBAKAHoAewABAG8AAAARAAEAAQAAAAUqtgBjsQAAAAAACAB8AAYAAQBvAAAAJwADAAAAAAAbuwBbWbcAZrMAGhJnswASuwAOWQS3AGmzAAexAAAAAAACAH0AAAA+AAgAlAABAH4AlAABAIAAmgADAIIAgwCCAJoAAwCGAIcAigCaAAMAggCLAIIAlAABAI4AlAABAJAAlAABAJIAoQAAAAoAAQCiAKQApgAZ", "base64"))));
const call = name => rt.invokeStatic("Submits", name, "()V", []), log = () => rt.getStatic("Submits", "log", "Ljava/lang/String;");
const turns = n => { for (let i = 0; i < n; i++) rt.stepBackgroundThreads(50); };

test("submitted tasks that wait do so in their thread, one after the other with one worker", () => {
    call("start");
    turns(9);
    assert.equal(log(), "a");
    call("done");
    turns(9);
    assert.equal(log().replace(/ab$|(?<=b.*)ab/, ""), "abcd");
    assert.equal(rt.invokeStatic("Submits", "answer", "()Ljava/lang/String;", []), "after b");
    assert.equal(rt.hasBackgroundWork(), false);
});

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class OwnWork {
    interface Step { String go(int n) throws Exception; }
    static String log = ""; static final CompletableFuture<String> LATE = new CompletableFuture<>();
    static Step step(String name) { return n -> name + n + LATE.get(); }
    static void start() { Step s = step("step "); new Thread(() -> { try { log += s.go(1) + s.go(2); } catch (Exception e) { log += e; } }).start(); }
    static void done() { LATE.complete("!"); }
}
*/
for (const c of ["yv66vgAAAEEADwcAAgEADE93bldvcmskU3RlcAcABAEAEGphdmEvbGFuZy9PYmplY3QBAAJnbwEAFShJKUxqYXZhL2xhbmcvU3RyaW5nOwEACkV4Y2VwdGlvbnMHAAkBABNqYXZhL2xhbmcvRXhjZXB0aW9uAQAITmVzdEhvc3QHAAwBAAdPd25Xb3JrAQAMSW5uZXJDbGFzc2VzAQAEU3RlcAYAAAEAAwAAAAAAAQQBAAUABgABAAcAAAAEAAEACAACAAoAAAACAAsADQAAAAoAAQABAAsADgYI",
    "yv66vgAAAEEAeQoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWEgAAAAgMAAkACgEAAmdvAQAiKExqYXZhL2xhbmcvU3RyaW5nOylMT3duV29yayRTdGVwOwgADAEABXN0ZXAgCgAOAA8HABAMABEACgEAB093bldvcmsBAARzdGVwBwATAQAQamF2YS9sYW5nL1RocmVhZBIAAQAVDAAWABcBAANydW4BACQoTE93bldvcmskU3RlcDspTGphdmEvbGFuZy9SdW5uYWJsZTsKABIAGQwABQAaAQAXKExqYXZhL2xhbmcvUnVubmFibGU7KVYKABIAHAwAHQAGAQAFc3RhcnQJAA4AHwwAIAAhAQAETEFURQEAKExqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTsIACMBAAEhCgAlACYHACcMACgAKQEAJmphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlAQAIY29tcGxldGUBABUoTGphdmEvbGFuZy9PYmplY3Q7KVoJAA4AKwwALAAtAQADbG9nAQASTGphdmEvbGFuZy9TdHJpbmc7CwAvADAHADEMAAkAMgEADE93bldvcmskU3RlcAEAFShJKUxqYXZhL2xhbmcvU3RyaW5nOxIAAgA0DAA1ADYBABdtYWtlQ29uY2F0V2l0aENvbnN0YW50cwEASihMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7BwA4AQATamF2YS9sYW5nL0V4Y2VwdGlvbgoAOgA7BwA8DAA9AD4BABBqYXZhL2xhbmcvU3RyaW5nAQAHdmFsdWVPZgEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9TdHJpbmc7EgADAEAMADUAQQEAOChMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7CgAlAEMMAEQARQEAA2dldAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7EgACAEcMADUASAEAOShMamF2YS9sYW5nL1N0cmluZztJTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwgASgEAAAoAJQADAQAJU2lnbmF0dXJlAQA8TGphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlPExqYXZhL2xhbmcvU3RyaW5nOz47AQAEQ29kZQEABGRvbmUBAA5sYW1iZGEkc3RhcnQkMAEAEShMT3duV29yayRTdGVwOylWAQANU3RhY2tNYXBUYWJsZQEADWxhbWJkYSRzdGVwJDABACcoTGphdmEvbGFuZy9TdHJpbmc7SSlMamF2YS9sYW5nL1N0cmluZzsBAApFeGNlcHRpb25zAQAIPGNsaW5pdD4BAAtOZXN0TWVtYmVycwEAEEJvb3RzdHJhcE1ldGhvZHMQADIPBgBbCgAOAFwMAFMAVBAABg8GAF8KAA4AYAwAUABRCABiAQADAQEBCABkAQACAQEPBgBmCgBnAGgHAGkMAGoAawEAImphdmEvbGFuZy9pbnZva2UvTGFtYmRhTWV0YWZhY3RvcnkBAAttZXRhZmFjdG9yeQEAzChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOw8GAG0KAG4AbwcAcAwANQBxAQAkamF2YS9sYW5nL2ludm9rZS9TdHJpbmdDb25jYXRGYWN0b3J5AQCYKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9TdHJpbmc7W0xqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMBAARTdGVwBwB1AQAlamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cAcAdwEAHmphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcwEABkxvb2t1cAAhAA4AAgAAAAIACAAsAC0AAAAYACAAIQABAEwAAAACAE0ABwABAAUABgABAE4AAAARAAEAAQAAAAUqtwABsQAAAAAACAARAAoAAQBOAAAAEwABAAEAAAAHKroABwAAsAAAAAAACAAdAAYAAQBOAAAAIwADAAEAAAAXEgu4AA1LuwASWSq6ABQAALcAGLYAG7EAAAAAAAgATwAGAAEATgAAABYAAgAAAAAACrIAHhIitgAkV7EAAAAAEAoAUABRAAEATgAAAE4ABAACAAAALbIAKioEuQAuAgAqBbkALgIAugAzAACzACqnABNMsgAqK7gAOboAPwAAswAqsQABAAAAGQAcADcAAQBSAAAABwACXAcANw8QCgBTAFQAAgBOAAAAHQADAAIAAAARKhuyAB62AELAADq6AEYAALAAAAAAAFUAAAAEAAEANwAIAFYABgABAE4AAAAcAAIAAAAAABASSbMAKrsAJVm3AEuzAB6xAAAAAAADAFcAAAAEAAEALwBYAAAAIgAEAGUAAwBZAFoAWQBlAAMAXQBeAF0AbAABAGEAbAABAGMAcgAAABIAAgAvAA4AcwYIAHQAdgB4ABk="])
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(c, "base64"))));

test("a thread can wait in a lambda behind an interface of the mod's own", () => {
    const own = name => rt.invokeStatic("OwnWork", name, "()V", []), said = () => rt.getStatic("OwnWork", "log", "Ljava/lang/String;");
    own("start"); turns(5);
    assert.equal(said(), "");
    own("done"); turns(5);
    assert.equal(said(), "step 1!step 2!");
});

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class OwnLoop implements Runnable {
    final LinkedBlockingQueue<Runnable> queue = new LinkedBlockingQueue<>();
    static String log = ""; static final CompletableFuture<String> LATE = new CompletableFuture<>();
    static CompletableFuture<Void> flushed; static CompletableFuture<Object> failed; static CompletableFuture<String> said;
    public void run() { try { while (true) { Runnable r = queue.take(); r.run(); log += " task"; } } catch (InterruptedException e) { } }
    static void start() {
        OwnLoop it = new OwnLoop(); Thread t = new Thread(it); t.setDaemon(true); t.start(); Executor own = it.queue::add;
        flushed = CompletableFuture.runAsync(() -> { while (!LATE.isDone()) log += log.length() == 0 ? "flushing" : ""; }, own);
        failed = CompletableFuture.supplyAsync(() -> { throw new IllegalStateException("no"); }, own);
        said = CompletableFuture.supplyAsync(() -> LATE.join() + 1, own).thenApply(s -> s + 2);
    }
    static void done() { LATE.complete("late"); }
    static String look() { return log + " " + flushed.isDone() + " " + failed.isCompletedExceptionally() + " " + said.getNow("-"); }
}
*/
// C2ME writes chunks so: the last save waited for a future whose task ran in one go and waited for another thread.
test("the task of a future waits on the thread of the mod's own executor", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEA1QoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQAoamF2YS91dGlsL2NvbmN1cnJlbnQvTGlua2VkQmxvY2tpbmdRdWV1ZQoABwADCQALAAwHAA0MAA4ADwEAB093bkxvb3ABAAVxdWV1ZQEAKkxqYXZhL3V0aWwvY29uY3VycmVudC9MaW5rZWRCbG9ja2luZ1F1ZXVlOwoABwARDAASABMBAAR0YWtlAQAUKClMamF2YS9sYW5nL09iamVjdDsHABUBABJqYXZhL2xhbmcvUnVubmFibGULABQAFwwAGAAGAQADcnVuCQALABoMABsAHAEAA2xvZwEAEkxqYXZhL2xhbmcvU3RyaW5nOxIAAAAeDAAfACABABdtYWtlQ29uY2F0V2l0aENvbnN0YW50cwEAJihMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7BwAiAQAeamF2YS9sYW5nL0ludGVycnVwdGVkRXhjZXB0aW9uCgALAAMHACUBABBqYXZhL2xhbmcvVGhyZWFkCgAkACcMAAUAKAEAFyhMamF2YS9sYW5nL1J1bm5hYmxlOylWCgAkACoMACsALAEACXNldERhZW1vbgEABChaKVYKACQALgwALwAGAQAFc3RhcnQKADEAMgcAMwwANAA1AQARamF2YS91dGlsL09iamVjdHMBAA5yZXF1aXJlTm9uTnVsbAEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9PYmplY3Q7EgABADcMADgAOQEAB2V4ZWN1dGUBAEsoTGphdmEvdXRpbC9jb25jdXJyZW50L0xpbmtlZEJsb2NraW5nUXVldWU7KUxqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvcjsSAAIAOwwAGAA8AQAWKClMamF2YS9sYW5nL1J1bm5hYmxlOwoAPgA/BwBADABBAEIBACZqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZQEACHJ1bkFzeW5jAQBdKExqYXZhL2xhbmcvUnVubmFibGU7TGphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9yOylMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7CQALAEQMAEUARgEAB2ZsdXNoZWQBAChMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7EgADAEgMAEkASgEAA2dldAEAHygpTGphdmEvdXRpbC9mdW5jdGlvbi9TdXBwbGllcjsKAD4ATAwATQBOAQALc3VwcGx5QXN5bmMBAGYoTGphdmEvdXRpbC9mdW5jdGlvbi9TdXBwbGllcjtMamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3I7KUxqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTsJAAsAUAwAUQBGAQAGZmFpbGVkEgAEAEgSAAUAVAwAVQBWAQAFYXBwbHkBAB8oKUxqYXZhL3V0aWwvZnVuY3Rpb24vRnVuY3Rpb247CgA+AFgMAFkAWgEACXRoZW5BcHBseQEARyhMamF2YS91dGlsL2Z1bmN0aW9uL0Z1bmN0aW9uOylMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7CQALAFwMAF0ARgEABHNhaWQJAAsAXwwAYABGAQAETEFURQgAYgEABGxhdGUKAD4AZAwAZQBmAQAIY29tcGxldGUBABUoTGphdmEvbGFuZy9PYmplY3Q7KVoKAD4AaAwAaQBqAQAGaXNEb25lAQADKClaCgA+AGwMAG0AagEAGGlzQ29tcGxldGVkRXhjZXB0aW9uYWxseQgAbwEAAS0KAD4AcQwAcgA1AQAGZ2V0Tm93BwB0AQAQamF2YS9sYW5nL1N0cmluZxIABgB2DAAfAHcBADooTGphdmEvbGFuZy9TdHJpbmc7WlpMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7EgAHAB4KAD4AegwAewATAQAEam9pbhIACAAeBwB+AQAfamF2YS9sYW5nL0lsbGVnYWxTdGF0ZUV4Y2VwdGlvbggAgAEAAm5vCgB9AIIMAAUAgwEAFShMamF2YS9sYW5nL1N0cmluZzspVgoAcwCFDACGAIcBAAZsZW5ndGgBAAMoKUkIAIkBAAhmbHVzaGluZwgAiwEAABIACQCNDAAfAI4BADgoTGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwoAPgADAQAJU2lnbmF0dXJlAQBATGphdmEvdXRpbC9jb25jdXJyZW50L0xpbmtlZEJsb2NraW5nUXVldWU8TGphdmEvbGFuZy9SdW5uYWJsZTs+OwEAPExqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTxMamF2YS9sYW5nL1N0cmluZzs+OwEAOkxqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTxMamF2YS9sYW5nL1ZvaWQ7PjsBADxMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU8TGphdmEvbGFuZy9PYmplY3Q7PjsBAARDb2RlAQANU3RhY2tNYXBUYWJsZQEABGRvbmUBAARsb29rAQAUKClMamF2YS9sYW5nL1N0cmluZzsBAA5sYW1iZGEkc3RhcnQkMwEADmxhbWJkYSRzdGFydCQyAQAObGFtYmRhJHN0YXJ0JDEBAA5sYW1iZGEkc3RhcnQkMAEACDxjbGluaXQ+AQAQQm9vdHN0cmFwTWV0aG9kcwgAoQEABgEgdGFzaxAAKA8FAKQKAKUApgcApwwAqABmAQAXamF2YS91dGlsL0Fic3RyYWN0UXVldWUBAANhZGQQAAYPBgCrCgALAKwMAJ0ABhAAEw8GAK8KAAsAsAwAnAATDwYAsgoACwCzDACbAJkQAJkQADUPBgC3CgALALgMAJoAIBAAIAgAuwEABwEgASABIAEIAL0BAAIBMggAvwEAAgExCADBAQACAQEPBgDDCgDEAMUHAMYMAB8AxwEAJGphdmEvbGFuZy9pbnZva2UvU3RyaW5nQ29uY2F0RmFjdG9yeQEAmChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvU3RyaW5nO1tMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7DwYAyQoAygDLBwDMDADNAM4BACJqYXZhL2xhbmcvaW52b2tlL0xhbWJkYU1ldGFmYWN0b3J5AQALbWV0YWZhY3RvcnkBAMwoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlOylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMHANEBACVqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwBwDTAQAeamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzAQAGTG9va3VwACEACwACAAEAFAAGABAADgAPAAEAkAAAAAIAkQAIABsAHAAAABgAYABGAAEAkAAAAAIAkgAIAEUARgABAJAAAAACAJMACABRAEYAAQCQAAAAAgCUAAgAXQBGAAEAkAAAAAIAkgAKAAEABQAGAAEAlQAAABwAAwABAAAAECq3AAEquwAHWbcACbUACrEAAAAAAAEAGAAGAAEAlQAAAEIAAQACAAAAISq0AAq2ABDAABRMK7kAFgEAsgAZugAdAACzABmn/+RMsQABAAAAHwAfACEAAQCWAAAABwACAF4HACEACAAvAAYAAQCVAAAAYgADAAMAAABWuwALWbcAI0u7ACRZKrcAJkwrBLYAKSu2AC0qtAAKWbgAMFe6ADYAAE26ADoAACy4AD2zAEO6AEcAACy4AEuzAE+6AFIAACy4AEu6AFMAALYAV7MAW7EAAAAAAAgAlwAGAAEAlQAAABYAAgAAAAAACrIAXhJhtgBjV7EAAAAAAAgAmACZAAEAlQAAACwABQAAAAAAILIAGbIAQ7YAZ7IAT7YAa7IAWxJutgBwwABzugB1AACwAAAAABAKAJoAIAABAJUAAAATAAEAAQAAAAcqugB4AACwAAAAABAKAJsAmQABAJUAAAAbAAEAAAAAAA+yAF62AHnAAHO6AHwAALAAAAAAEAoAnAATAAEAlQAAABYAAwAAAAAACrsAfVkSf7cAgb8AAAAAEAoAnQAGAAEAlQAAAE8AAgAAAAAAKLIAXrYAZ5oAIbIAGbIAGbYAhJoACBKIpwAFEoq6AIwAALMAGaf/3LEAAAABAJYAAAAVAAQAWQcAc/8AAQAAAAIHAHMHAHMKAAgAngAGAAEAlQAAABwAAgAAAAAAEBKKswAZuwA+WbcAj7MAXrEAAAAAAAIAnwAAAFIACgDCAAEAoADIAAMAogCjAKIAyAADAKkAqgCpAMgAAwCtAK4ArQDIAAMArQCxALQAyAADALUAtgC5AMIAAQC6AMIAAQC8AMIAAQC+AMIAAQDAAM8AAAAKAAEA0ADSANQAGQ==", "base64"))));
    const call = name => rt.invokeStatic("OwnLoop", name, "()V", []), look = () => rt.invokeStatic("OwnLoop", "look", "()Ljava/lang/String;", []);
    call("start"); turns(5);
    assert.equal(look(), "flushing false false -");
    call("done"); turns(9);
    assert.equal(look(), "flushing task task task true true late12");
});
