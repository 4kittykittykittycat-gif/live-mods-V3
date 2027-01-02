// A pool made with a thread factory runs its tasks on that factory's threads: they have its names and hear of errors through
// its handler. XaeroPlus asks the current thread for its name and did nothing at all when it was another.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class PoolNames {
    static String log = ""; static int made;
    static final ThreadLocal<Integer> COUNT = ThreadLocal.withInitial(() -> 0);
    static ExecutorService one = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "Cache-Manager" + made++); t.setUncaughtExceptionHandler((x, e) -> add(x.getName() + " " + e.getMessage())); return t; });
    static synchronized void add(String s) { log += " " + s; }
    static String who() { COUNT.set(COUNT.get() + 1); return Thread.currentThread().getName() + "#" + COUNT.get(); }
    static void run() throws Exception {
        one.submit(() -> add(who())).get();
        add(one.submit(() -> who()).get());
        add(CompletableFuture.supplyAsync(() -> who(), one).get());
        one.execute(() -> { throw new IllegalStateException("oops"); });
        one.submit(() -> add(who())).get();
        add(Thread.currentThread().getName());
    }
    static CompletableFuture<Void> later() { return CompletableFuture.runAsync(() -> add(who()), one); }
    public static void main(String[] a) throws Exception { run(); one.shutdown(); one.awaitTermination(1, TimeUnit.SECONDS); System.out.println(log); }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEA/QoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEACVBvb2xOYW1lcwEAA2xvZwEAEkxqYXZhL2xhbmcvU3RyaW5nOxIAAAAODAAPABABABdtYWtlQ29uY2F0V2l0aENvbnN0YW50cwEAOChMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7CQAIABIMABMAFAEABUNPVU5UAQAXTGphdmEvbGFuZy9UaHJlYWRMb2NhbDsKABYAFwcAGAwAGQAaAQAVamF2YS9sYW5nL1RocmVhZExvY2FsAQADZ2V0AQAUKClMamF2YS9sYW5nL09iamVjdDsHABwBABFqYXZhL2xhbmcvSW50ZWdlcgoAGwAeDAAfACABAAhpbnRWYWx1ZQEAAygpSQoAGwAiDAAjACQBAAd2YWx1ZU9mAQAWKEkpTGphdmEvbGFuZy9JbnRlZ2VyOwoAFgAmDAAnACgBAANzZXQBABUoTGphdmEvbGFuZy9PYmplY3Q7KVYKACoAKwcALAwALQAuAQAQamF2YS9sYW5nL1RocmVhZAEADWN1cnJlbnRUaHJlYWQBABQoKUxqYXZhL2xhbmcvVGhyZWFkOwoAKgAwDAAxADIBAAdnZXROYW1lAQAUKClMamF2YS9sYW5nL1N0cmluZzsKADQANQcANgwAIwA3AQAQamF2YS9sYW5nL1N0cmluZwEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9TdHJpbmc7EgABAA4JAAgAOgwAOwA8AQADb25lAQAmTGphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9yU2VydmljZTsSAAIAPgwAPwBAAQADcnVuAQAWKClMamF2YS9sYW5nL1J1bm5hYmxlOwsAQgBDBwBEDABFAEYBACRqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvclNlcnZpY2UBAAZzdWJtaXQBADMoTGphdmEvbGFuZy9SdW5uYWJsZTspTGphdmEvdXRpbC9jb25jdXJyZW50L0Z1dHVyZTsLAEgAFwcASQEAG2phdmEvdXRpbC9jb25jdXJyZW50L0Z1dHVyZRIAAwBLDABMAE0BAARjYWxsAQAhKClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ2FsbGFibGU7CwBCAE8MAEUAUAEAPihMamF2YS91dGlsL2NvbmN1cnJlbnQvQ2FsbGFibGU7KUxqYXZhL3V0aWwvY29uY3VycmVudC9GdXR1cmU7CgAIAFIMAFMAVAEAA2FkZAEAFShMamF2YS9sYW5nL1N0cmluZzspVhIAAwBWDAAZAFcBAB8oKUxqYXZhL3V0aWwvZnVuY3Rpb24vU3VwcGxpZXI7CgBZAFoHAFsMAFwAXQEAJmphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlAQALc3VwcGx5QXN5bmMBAGYoTGphdmEvdXRpbC9mdW5jdGlvbi9TdXBwbGllcjtMamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3I7KUxqYXZhL3V0aWwvY29uY3VycmVudC9Db21wbGV0YWJsZUZ1dHVyZTsKAFkAFxIABAA+CwBCAGEMAGIAYwEAB2V4ZWN1dGUBABcoTGphdmEvbGFuZy9SdW5uYWJsZTspVgoAWQBlDABmAGcBAAhydW5Bc3luYwEAXShMamF2YS9sYW5nL1J1bm5hYmxlO0xqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvcjspTGphdmEvdXRpbC9jb25jdXJyZW50L0NvbXBsZXRhYmxlRnV0dXJlOwoACABpDAA/AAYLAEIAawwAbAAGAQAIc2h1dGRvd24JAG4AbwcAcAwAcQByAQAdamF2YS91dGlsL2NvbmN1cnJlbnQvVGltZVVuaXQBAAdTRUNPTkRTAQAfTGphdmEvdXRpbC9jb25jdXJyZW50L1RpbWVVbml0OwsAQgB0DAB1AHYBABBhd2FpdFRlcm1pbmF0aW9uAQAjKEpMamF2YS91dGlsL2NvbmN1cnJlbnQvVGltZVVuaXQ7KVoJAHgAeQcAegwAewB8AQAQamF2YS9sYW5nL1N5c3RlbQEAA291dAEAFUxqYXZhL2lvL1ByaW50U3RyZWFtOwoAfgB/BwCADACBAFQBABNqYXZhL2lvL1ByaW50U3RyZWFtAQAHcHJpbnRsbgcAgwEAH2phdmEvbGFuZy9JbGxlZ2FsU3RhdGVFeGNlcHRpb24IAIUBAARvb3BzCgCCAIcMAAUAVAoACACJDACKADIBAAN3aG8JAAgAjAwAjQCOAQAEbWFkZQEAAUkSAAUAkAwADwCRAQAVKEkpTGphdmEvbGFuZy9TdHJpbmc7CgAqAJMMAAUAlAEAKShMamF2YS9sYW5nL1J1bm5hYmxlO0xqYXZhL2xhbmcvU3RyaW5nOylWEgAGAJYMAJcAmAEAEXVuY2F1Z2h0RXhjZXB0aW9uAQAtKClMamF2YS9sYW5nL1RocmVhZCRVbmNhdWdodEV4Y2VwdGlvbkhhbmRsZXI7CgAqAJoMAJsAnAEAG3NldFVuY2F1Z2h0RXhjZXB0aW9uSGFuZGxlcgEALihMamF2YS9sYW5nL1RocmVhZCRVbmNhdWdodEV4Y2VwdGlvbkhhbmRsZXI7KVYKAJ4AnwcAoAwAoQAyAQATamF2YS9sYW5nL1Rocm93YWJsZQEACmdldE1lc3NhZ2UIAKMBAAASAAcAVgoAFgCmDACnAKgBAAt3aXRoSW5pdGlhbAEANihMamF2YS91dGlsL2Z1bmN0aW9uL1N1cHBsaWVyOylMamF2YS9sYW5nL1RocmVhZExvY2FsOxIACACqDACrAKwBAAluZXdUaHJlYWQBACYoKUxqYXZhL3V0aWwvY29uY3VycmVudC9UaHJlYWRGYWN0b3J5OwoArgCvBwCwDACxALIBAB5qYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvcnMBABduZXdTaW5nbGVUaHJlYWRFeGVjdXRvcgEATChMamF2YS91dGlsL2NvbmN1cnJlbnQvVGhyZWFkRmFjdG9yeTspTGphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9yU2VydmljZTsBAAlTaWduYXR1cmUBACxMamF2YS9sYW5nL1RocmVhZExvY2FsPExqYXZhL2xhbmcvSW50ZWdlcjs+OwEABENvZGUBAApFeGNlcHRpb25zBwC4AQATamF2YS9sYW5nL0V4Y2VwdGlvbgEABWxhdGVyAQAqKClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU7AQA8KClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ29tcGxldGFibGVGdXR1cmU8TGphdmEvbGFuZy9Wb2lkOz47AQAEbWFpbgEAFihbTGphdmEvbGFuZy9TdHJpbmc7KVYBAAxsYW1iZGEkcnVuJDMBAAxsYW1iZGEkcnVuJDEBAAxsYW1iZGEkcnVuJDABAA9sYW1iZGEkc3RhdGljJDEBACgoTGphdmEvbGFuZy9SdW5uYWJsZTspTGphdmEvbGFuZy9UaHJlYWQ7AQAPbGFtYmRhJHN0YXRpYyQyAQAqKExqYXZhL2xhbmcvVGhyZWFkO0xqYXZhL2xhbmcvVGhyb3dhYmxlOylWAQAPbGFtYmRhJHN0YXRpYyQwAQAVKClMamF2YS9sYW5nL0ludGVnZXI7AQAIPGNsaW5pdD4BABBCb290c3RyYXBNZXRob2RzCADKAQADASABCADMAQADASMBEAAGDwYAzwoACADQDADAAAYQABoPBgDTCgAIANQMAL8AMhAAMg8GANcKAAgA2AwAvgAGCADaAQAOQ2FjaGUtTWFuYWdlcgEQAMQPBgDdCgAIAN4MAMMAxA8GAOAKAAgA4QwAxQDGEADGEADCDwYA5QoACADmDADBAMIPBgDoCgDpAOoHAOsMAA8A7AEAJGphdmEvbGFuZy9pbnZva2UvU3RyaW5nQ29uY2F0RmFjdG9yeQEAmChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvU3RyaW5nO1tMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7DwYA7goA7wDwBwDxDADyAPMBACJqYXZhL2xhbmcvaW52b2tlL0xhbWJkYU1ldGFmYWN0b3J5AQALbWV0YWZhY3RvcnkBAMwoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlOylMamF2YS9sYW5nL2ludm9rZS9DYWxsU2l0ZTsBAAxJbm5lckNsYXNzZXMHAPYBAClqYXZhL2xhbmcvVGhyZWFkJFVuY2F1Z2h0RXhjZXB0aW9uSGFuZGxlcgEAGFVuY2F1Z2h0RXhjZXB0aW9uSGFuZGxlcgcA+QEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAPsBAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAIAAIAAAAEAAgACwAMAAAACACNAI4AAAAYABMAFAABALMAAAACALQACAA7ADwAAAANAAEABQAGAAEAtQAAABEAAQABAAAABSq3AAGxAAAAAAAoAFMAVAABALUAAAAZAAIAAQAAAA2yAAcqugANAACzAAexAAAAAAAIAIoAMgABALUAAAA4AAMAAAAAACyyABGyABG2ABXAABu2AB0EYLgAIbYAJbgAKbYAL7IAEbYAFbgAM7oAOAAAsAAAAAAACAA/AAYAAgC1AAAAdQACAAAAAABpsgA5ugA9AAC5AEECALkARwEAV7IAOboASgAAuQBOAgC5AEcBAMAANLgAUboAVQAAsgA5uABYtgBewAA0uABRsgA5ugBfAAC5AGACALIAOboAPQAAuQBBAgC5AEcBAFe4ACm2AC+4AFGxAAAAAAC2AAAABAABALcACAC5ALoAAgC1AAAAGAACAAAAAAAMugA9AACyADm4AGSwAAAAAACzAAAAAgC7AAkAvAC9AAIAtQAAAC4ABAABAAAAIrgAaLIAObkAagEAsgA5CrIAbbkAcwQAV7IAd7IAB7YAfbEAAAAAALYAAAAEAAEAtxAKAL4ABgABALUAAAAWAAMAAAAAAAq7AIJZEoS3AIa/AAAAABAKAL8AMgACALUAAAAQAAEAAAAAAAS4AIiwAAAAAAC2AAAABAABALcQCgDAAAYAAQC1AAAAEwABAAAAAAAHuACIuABRsQAAAAAQCgDBAMIAAQC1AAAALgAGAAIAAAAiuwAqWSqyAItZBGCzAIu6AI8AALcAkkwrugCVAAC2AJkrsAAAAAAQCgDDAMQAAQC1AAAAHQACAAIAAAARKrYALyu2AJ26AA0AALgAUbEAAAAAEAoAxQDGAAEAtQAAABEAAQAAAAAABQO4ACGwAAAAAAAIAMcABgABALUAAAAoAAEAAAAAABwSorMAB7oApAAAuAClswARugCpAAC4AK2zADmxAAAAAAACAMgAAABQAAkA5wABAMkA5wABAMsA7QADAM0AzgDNAO0AAwDRANIA1QDtAAMAzQDWAM0A5wABANkA7QADANsA3ADbAO0AAwDRAN8A4gDtAAMA4wDkAOMA9AAAABIAAgD1ACoA9wYJAPgA+gD8ABk=", "base64"))));

test("a pool's tasks run on the threads of its factory, one thread for all until it dies of an error", () => {
    rt.invokeStatic("PoolNames", "run", "()V", []);
    for (let i = 0; i < 9; i++) rt.stepBackgroundThreads(50);
    // Java 25 says the same, but for its main thread's name.
    assert.equal(rt.getStatic("PoolNames", "log", "Ljava/lang/String;"),
        " Cache-Manager0#1 Cache-Manager0#2 Cache-Manager0#3 Cache-Manager0 oops Cache-Manager1#1 Render thread");
});

/* with the interfaces of Guava
import com.google.common.util.concurrent.*;
import java.util.concurrent.*;
public class Listening {
    static String log = "";
    static synchronized void add(String s) { log += " " + s; }
    static ListeningExecutorService pool(String name) { return MoreExecutors.listeningDecorator(Executors.newSingleThreadExecutor(r -> new Thread(r, name))); }
    static final ListeningExecutorService MANAGER = pool("manager"), DB = pool("db");
    static void start() {
        MANAGER.execute(() -> {
            ListenableFuture<?> f = DB.submit(() -> {
                add("in " + Thread.currentThread().getName());
                try { Thread.sleep(30); } catch (InterruptedException e) { add(e.toString()); }
                add("slept");
            });
            ListenableFuture<String> g = DB.submit(() -> "second on " + Thread.currentThread().getName());
            f.addListener(() -> add("first done"), MANAGER);
            try { add(g.get()); } catch (Exception e) { add(e.toString()); }
            add("end of " + Thread.currentThread().getName());
        });
    }
}
*/
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAuAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEACUxpc3RlbmluZwEAA2xvZwEAEkxqYXZhL2xhbmcvU3RyaW5nOxIAAAAODAAPABABABdtYWtlQ29uY2F0V2l0aENvbnN0YW50cwEAOChMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7EgABABIMABMAFAEACW5ld1RocmVhZAEAOChMamF2YS9sYW5nL1N0cmluZzspTGphdmEvdXRpbC9jb25jdXJyZW50L1RocmVhZEZhY3Rvcnk7CgAWABcHABgMABkAGgEAHmphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9ycwEAF25ld1NpbmdsZVRocmVhZEV4ZWN1dG9yAQBMKExqYXZhL3V0aWwvY29uY3VycmVudC9UaHJlYWRGYWN0b3J5OylMamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JTZXJ2aWNlOwoAHAAdBwAeDAAfACABAC9jb20vZ29vZ2xlL2NvbW1vbi91dGlsL2NvbmN1cnJlbnQvTW9yZUV4ZWN1dG9ycwEAEmxpc3RlbmluZ0RlY29yYXRvcgEAZChMamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JTZXJ2aWNlOylMY29tL2dvb2dsZS9jb21tb24vdXRpbC9jb25jdXJyZW50L0xpc3RlbmluZ0V4ZWN1dG9yU2VydmljZTsJAAgAIgwAIwAkAQAHTUFOQUdFUgEAPExjb20vZ29vZ2xlL2NvbW1vbi91dGlsL2NvbmN1cnJlbnQvTGlzdGVuaW5nRXhlY3V0b3JTZXJ2aWNlOxIAAgAmDAAnACgBAANydW4BABYoKUxqYXZhL2xhbmcvUnVubmFibGU7CwAqACsHACwMAC0ALgEAOmNvbS9nb29nbGUvY29tbW9uL3V0aWwvY29uY3VycmVudC9MaXN0ZW5pbmdFeGVjdXRvclNlcnZpY2UBAAdleGVjdXRlAQAXKExqYXZhL2xhbmcvUnVubmFibGU7KVYJAAgAMAwAMQAkAQACREISAAMAJgsAKgA0DAA1ADYBAAZzdWJtaXQBAEooTGphdmEvbGFuZy9SdW5uYWJsZTspTGNvbS9nb29nbGUvY29tbW9uL3V0aWwvY29uY3VycmVudC9MaXN0ZW5hYmxlRnV0dXJlOxIABAA4DAA5ADoBAARjYWxsAQAhKClMamF2YS91dGlsL2NvbmN1cnJlbnQvQ2FsbGFibGU7CwAqADwMADUAPQEAVShMamF2YS91dGlsL2NvbmN1cnJlbnQvQ2FsbGFibGU7KUxjb20vZ29vZ2xlL2NvbW1vbi91dGlsL2NvbmN1cnJlbnQvTGlzdGVuYWJsZUZ1dHVyZTsSAAUAJgsAQABBBwBCDABDAEQBADJjb20vZ29vZ2xlL2NvbW1vbi91dGlsL2NvbmN1cnJlbnQvTGlzdGVuYWJsZUZ1dHVyZQEAC2FkZExpc3RlbmVyAQA2KExqYXZhL2xhbmcvUnVubmFibGU7TGphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9yOylWCwBAAEYMAEcASAEAA2dldAEAFCgpTGphdmEvbGFuZy9PYmplY3Q7BwBKAQAQamF2YS9sYW5nL1N0cmluZwoACABMDABNAE4BAANhZGQBABUoTGphdmEvbGFuZy9TdHJpbmc7KVYHAFABABNqYXZhL2xhbmcvRXhjZXB0aW9uCgBPAFIMAFMAVAEACHRvU3RyaW5nAQAUKClMamF2YS9sYW5nL1N0cmluZzsKAFYAVwcAWAwAWQBaAQAQamF2YS9sYW5nL1RocmVhZAEADWN1cnJlbnRUaHJlYWQBABQoKUxqYXZhL2xhbmcvVGhyZWFkOwoAVgBcDABdAFQBAAdnZXROYW1lEgAGAF8MAA8AYAEAJihMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7CABiAQAKZmlyc3QgZG9uZRIABwBfEgAIAF8FAAAAAAAAAB4KAFYAaAwAaQBqAQAFc2xlZXABAAQoSilWBwBsAQAeamF2YS9sYW5nL0ludGVycnVwdGVkRXhjZXB0aW9uCgBrAFIIAG8BAAVzbGVwdAoAVgBxDAAFAHIBACkoTGphdmEvbGFuZy9SdW5uYWJsZTtMamF2YS9sYW5nL1N0cmluZzspVggAdAEAAAgAdgEAB21hbmFnZXIKAAgAeAwAeQB6AQAEcG9vbAEAUChMamF2YS9sYW5nL1N0cmluZzspTGNvbS9nb29nbGUvY29tbW9uL3V0aWwvY29uY3VycmVudC9MaXN0ZW5pbmdFeGVjdXRvclNlcnZpY2U7CAB8AQACZGIBAARDb2RlAQAFc3RhcnQBAA5sYW1iZGEkc3RhcnQkMAEADVN0YWNrTWFwVGFibGUBAA5sYW1iZGEkc3RhcnQkMwEADmxhbWJkYSRzdGFydCQyAQAKRXhjZXB0aW9ucwEADmxhbWJkYSRzdGFydCQxAQANbGFtYmRhJHBvb2wkMAEAOihMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1J1bm5hYmxlOylMamF2YS9sYW5nL1RocmVhZDsBAAg8Y2xpbml0PgEAEEJvb3RzdHJhcE1ldGhvZHMIAIoBAAMBIAEQAIwBACgoTGphdmEvbGFuZy9SdW5uYWJsZTspTGphdmEvbGFuZy9UaHJlYWQ7DwYAjgoACACPDACFAIYQAAYPBgCSCgAIAJMMAH8ABg8GAJUKAAgAlgwAhAAGEABIDwYAmQoACACaDACCAFQQAFQPBgCdCgAIAJ4MAIEABggAoAEACGVuZCBvZiABCACiAQALc2Vjb25kIG9uIAEIAKQBAARpbiABDwYApgoApwCoBwCpDAAPAKoBACRqYXZhL2xhbmcvaW52b2tlL1N0cmluZ0NvbmNhdEZhY3RvcnkBAJgoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL1N0cmluZztbTGphdmEvbGFuZy9PYmplY3Q7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOw8GAKwKAK0ArgcArwwAsACxAQAiamF2YS9sYW5nL2ludm9rZS9MYW1iZGFNZXRhZmFjdG9yeQEAC21ldGFmYWN0b3J5AQDMKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7AQAMSW5uZXJDbGFzc2VzBwC0AQAlamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cAcAtgEAHmphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcwEABkxvb2t1cAAhAAgAAgAAAAMACAALAAwAAAAYACMAJAAAABgAMQAkAAAACgABAAUABgABAH0AAAARAAEAAQAAAAUqtwABsQAAAAAAKABNAE4AAQB9AAAAGQACAAEAAAANsgAHKroADQAAswAHsQAAAAAACAB5AHoAAQB9AAAAGQABAAEAAAANKroAEQAAuAAVuAAbsAAAAAAACAB+AAYAAQB9AAAAGgACAAAAAAAOsgAhugAlAAC5ACkCALEAAAAAEAoAfwAGAAEAfQAAAH0AAwADAAAAULIAL7oAMgAAuQAzAgBLsgAvugA3AAC5ADsCAEwqugA+AACyACG5AD8DACu5AEUBAMAASbgAS6cAC00stgBRuABLuABVtgBbugBeAAC4AEuxAAEAKgA2ADkATwABAIAAAAATAAL/ADkAAgcAQAcAQAABBwBPBxAKAIEABgABAH0AAAASAAEAAAAAAAYSYbgAS7EAAAAAEAoAggBUAAIAfQAAABgAAQAAAAAADLgAVbYAW7oAYwAAsAAAAAAAgwAAAAQAAQBPEAoAhAAGAAEAfQAAAEYAAgABAAAAJbgAVbYAW7oAZAAAuABLFABluABnpwALSyq2AG24AEsSbrgAS7EAAQAOABQAFwBrAAEAgAAAAAcAAlcHAGsHEAoAhQCGAAEAfQAAABYABAACAAAACrsAVlkrKrcAcLAAAAAAAAgAhwAGAAEAfQAAACIAAQAAAAAAFhJzswAHEnW4AHezACESe7gAd7MAL7EAAAAAAAIAiAAAAEwACQClAAEAiQCrAAMAiwCNAIsAqwADAJAAkQCQAKsAAwCQAJQAkACrAAMAlwCYAJsAqwADAJAAnACQAKUAAQCfAKUAAQChAKUAAQCjALIAAAAKAAEAswC1ALcAGQ==", "base64"))));

test("a task given to Guava's pool by another pool's thread has a thread of its own and may sleep", () => {
    rt.invokeStatic("Listening", "start", "()V", []);
    for (let i = 0; i < 40; i++) rt.stepBackgroundThreads(50);
    assert.equal(rt.getStatic("Listening", "log", "Ljava/lang/String;"), " in db slept second on db end of manager first done");
});

test("while one plays, a future on a named pool begins later, or at once when the game waits for it", () => {
    const CF = "java/util/concurrent/CompletableFuture", make = (log, name) => rt.invokeStatic("PoolNames", "later", "()L" + CF + ";", []);
    rt._playing = () => true;
    const before = () => rt.getStatic("PoolNames", "log", "Ljava/lang/String;"), was = before();
    make(); make();
    assert.equal(before(), was);
    for (let i = 0; i < 20; i++) rt.stepBackgroundThreads(50);
    assert.match(before().slice(was.length), /^ Cache-Manager1#2 Cache-Manager1#3$/);
    make();
    const f = rt.invokeStatic(CF, "allOf", `([L${CF};)L${CF};`, [Object.assign([make()], {__cls: `[L${CF};`})]), now = before();
    assert.equal(before(), now);
    rt.invokeVirtual(f, "join", "()Ljava/lang/Object;", []);
    assert.equal(before().slice(now.length), " Cache-Manager1#4");
    for (let i = 0; i < 20; i++) rt.stepBackgroundThreads(50);
    assert.equal(before().slice(now.length), " Cache-Manager1#4 Cache-Manager1#5");
});

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class LastWrites {
    static int written; static String log = "";
    static void write(int n) { for (int i = 0; i < n; i++) { written++; if (i % 100 == 0) Thread.yield(); } }
    static String end(ExecutorService p) { p.submit(() -> write(20000)); p.submit(() -> write(20000)); p.shutdown(); try { return p.awaitTermination(30, TimeUnit.SECONDS) + " " + written; } catch (InterruptedException e) { return "" + e; } }
    static void game() { log += end(Executors.newSingleThreadExecutor(r -> new Thread(r, "writer"))); }
}
*/
test("whoever waits for the end of a pool finds its last writes done", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAgwoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEACkxhc3RXcml0ZXMBAAd3cml0dGVuAQABSQoADgAPBwAQDAARAAYBABBqYXZhL2xhbmcvVGhyZWFkAQAFeWllbGQSAAAAEwwAFAAVAQADcnVuAQAWKClMamF2YS9sYW5nL1J1bm5hYmxlOwsAFwAYBwAZDAAaABsBACRqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvclNlcnZpY2UBAAZzdWJtaXQBADMoTGphdmEvbGFuZy9SdW5uYWJsZTspTGphdmEvdXRpbC9jb25jdXJyZW50L0Z1dHVyZTsLABcAHQwAHgAGAQAIc2h1dGRvd24FAAAAAAAAAB4JACIAIwcAJAwAJQAmAQAdamF2YS91dGlsL2NvbmN1cnJlbnQvVGltZVVuaXQBAAdTRUNPTkRTAQAfTGphdmEvdXRpbC9jb25jdXJyZW50L1RpbWVVbml0OwsAFwAoDAApACoBABBhd2FpdFRlcm1pbmF0aW9uAQAjKEpMamF2YS91dGlsL2NvbmN1cnJlbnQvVGltZVVuaXQ7KVoSAAEALAwALQAuAQAXbWFrZUNvbmNhdFdpdGhDb25zdGFudHMBABYoWkkpTGphdmEvbGFuZy9TdHJpbmc7BwAwAQAeamF2YS9sYW5nL0ludGVycnVwdGVkRXhjZXB0aW9uCgAyADMHADQMADUANgEAEGphdmEvbGFuZy9TdHJpbmcBAAd2YWx1ZU9mAQAmKExqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL1N0cmluZzsSAAIAOAwALQA5AQAmKExqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL1N0cmluZzsJAAgAOwwAPAA9AQADbG9nAQASTGphdmEvbGFuZy9TdHJpbmc7EgADAD8MAEAAQQEACW5ld1RocmVhZAEAJigpTGphdmEvdXRpbC9jb25jdXJyZW50L1RocmVhZEZhY3Rvcnk7CgBDAEQHAEUMAEYARwEAHmphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9ycwEAF25ld1NpbmdsZVRocmVhZEV4ZWN1dG9yAQBMKExqYXZhL3V0aWwvY29uY3VycmVudC9UaHJlYWRGYWN0b3J5OylMamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JTZXJ2aWNlOwoACABJDABKAEsBAANlbmQBADooTGphdmEvdXRpbC9jb25jdXJyZW50L0V4ZWN1dG9yU2VydmljZTspTGphdmEvbGFuZy9TdHJpbmc7EgAEAE0MAC0ATgEAOChMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmc7CABQAQAGd3JpdGVyCgAOAFIMAAUAUwEAKShMamF2YS9sYW5nL1J1bm5hYmxlO0xqYXZhL2xhbmcvU3RyaW5nOylWCgAIAFUMAFYAVwEABXdyaXRlAQAEKEkpVggAWQEAAAEABENvZGUBAA1TdGFja01hcFRhYmxlAQAEZ2FtZQEADWxhbWJkYSRnYW1lJDABACgoTGphdmEvbGFuZy9SdW5uYWJsZTspTGphdmEvbGFuZy9UaHJlYWQ7AQAMbGFtYmRhJGVuZCQwAQAIPGNsaW5pdD4BABBCb290c3RyYXBNZXRob2RzEAAGDwYAZAoACABlDABfAAYIAGcBAAMBIAEIAGkBAAEBEABeDwYAbAoACABtDABdAF4IAG8BAAIBAQ8GAHEKAHIAcwcAdAwAdQB2AQAiamF2YS9sYW5nL2ludm9rZS9MYW1iZGFNZXRhZmFjdG9yeQEAC21ldGFmYWN0b3J5AQDMKExqYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMkTG9va3VwO0xqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7DwYAeAoAeQB6BwB7DAAtAHwBACRqYXZhL2xhbmcvaW52b2tlL1N0cmluZ0NvbmNhdEZhY3RvcnkBAJgoTGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXA7TGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kVHlwZTtMamF2YS9sYW5nL1N0cmluZztbTGphdmEvbGFuZy9PYmplY3Q7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOwEADElubmVyQ2xhc3NlcwcAfwEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAIEBAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAIAAIAAAACAAgACwAMAAAACAA8AD0AAAAHAAEABQAGAAEAWgAAABEAAQABAAAABSq3AAGxAAAAAAAIAFYAVwABAFoAAAA8AAIAAgAAACADPBsaogAbsgAHBGCzAAcbEGRwmgAGuAANhAEBp//msQAAAAEAWwAAAAoAA/wAAgEW+gAFAAgASgBLAAEAWgAAAF4ABAACAAAAPiq6ABIAALkAFgIAVyq6ABIAALkAFgIAVyq5ABwBACoUAB+yACG5ACcEALIAB7oAKwAAsEwruAAxugA3AACwAAEAHgAyADMALwABAFsAAAAGAAFzBwAvAAgAXAAGAAEAWgAAACMAAgAAAAAAF7IAOroAPgAAuABCuABIugBMAACzADqxAAAAABAKAF0AXgABAFoAAAAXAAQAAQAAAAu7AA5ZKhJPtwBRsAAAAAAQCgBfAAYAAQBaAAAAEwABAAAAAAAHEU4guABUsQAAAAAACABgAAYAAQBaAAAAEgABAAAAAAAGElizADqxAAAAAAACAGEAAAAoAAUAcAADAGIAYwBiAHcAAQBmAHcAAQBoAHAAAwBqAGsAagB3AAEAbgB9AAAACgABAH4AgACCABk=", "base64"))));
    rt._playing = () => true;
    rt.invokeStatic("LastWrites", "game", "()V", []);
    assert.equal(rt.getStatic("LastWrites", "log", "Ljava/lang/String;"), "true 40000");
});
