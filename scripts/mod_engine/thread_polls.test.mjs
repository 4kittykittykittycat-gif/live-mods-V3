// A queue asked with a time limit keeps its thread waiting, and the tasks of a pool with one worker follow each other.
// Both went wrong for voices: the thread that plays them asked in circles, and sounds lined up for a minute.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* javac --release 21 -g:none
import java.util.concurrent.*;
public class Polls implements Runnable {
    static final BlockingQueue<Object> Q = new LinkedBlockingQueue<>();
    static int empty, got, tasks; static volatile boolean stop;
    public void run() {
        try { while (!stop) { if (Q.poll(100, TimeUnit.MILLISECONDS) == null) empty++; else got++; } } catch (InterruptedException e) { got = -1; }
    }
    static void many() { ExecutorService one = Executors.newSingleThreadExecutor(); for (int i = 0; i < 60; i++) one.execute(() -> tasks++); }
    static void give() { Q.add("x"); }
}
*/
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAYAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCQAIAAkHAAoMAAsADAEABVBvbGxzAQAEc3RvcAEAAVoJAAgADgwADwAQAQABUQEAJExqYXZhL3V0aWwvY29uY3VycmVudC9CbG9ja2luZ1F1ZXVlOwUAAAAAAAAAZAkAFAAVBwAWDAAXABgBAB1qYXZhL3V0aWwvY29uY3VycmVudC9UaW1lVW5pdAEADE1JTExJU0VDT05EUwEAH0xqYXZhL3V0aWwvY29uY3VycmVudC9UaW1lVW5pdDsLABoAGwcAHAwAHQAeAQAiamF2YS91dGlsL2NvbmN1cnJlbnQvQmxvY2tpbmdRdWV1ZQEABHBvbGwBADQoSkxqYXZhL3V0aWwvY29uY3VycmVudC9UaW1lVW5pdDspTGphdmEvbGFuZy9PYmplY3Q7CQAIACAMACEAIgEABWVtcHR5AQABSQkACAAkDAAlACIBAANnb3QHACcBAB5qYXZhL2xhbmcvSW50ZXJydXB0ZWRFeGNlcHRpb24KACkAKgcAKwwALAAtAQAeamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JzAQAXbmV3U2luZ2xlVGhyZWFkRXhlY3V0b3IBACgoKUxqYXZhL3V0aWwvY29uY3VycmVudC9FeGVjdXRvclNlcnZpY2U7EgAAAC8MADAAMQEAA3J1bgEAFigpTGphdmEvbGFuZy9SdW5uYWJsZTsLADMANAcANQwANgA3AQAkamF2YS91dGlsL2NvbmN1cnJlbnQvRXhlY3V0b3JTZXJ2aWNlAQAHZXhlY3V0ZQEAFyhMamF2YS9sYW5nL1J1bm5hYmxlOylWCAA5AQABeAsAGgA7DAA8AD0BAANhZGQBABUoTGphdmEvbGFuZy9PYmplY3Q7KVoJAAgAPwwAQAAiAQAFdGFza3MHAEIBAChqYXZhL3V0aWwvY29uY3VycmVudC9MaW5rZWRCbG9ja2luZ1F1ZXVlCgBBAAMHAEUBABJqYXZhL2xhbmcvUnVubmFibGUBAAlTaWduYXR1cmUBADhMamF2YS91dGlsL2NvbmN1cnJlbnQvQmxvY2tpbmdRdWV1ZTxMamF2YS9sYW5nL09iamVjdDs+OwEABENvZGUBAA1TdGFja01hcFRhYmxlAQAEbWFueQEABGdpdmUBAA1sYW1iZGEkbWFueSQwAQAIPGNsaW5pdD4BABBCb290c3RyYXBNZXRob2RzEAAGDwYAUQoACABSDABMAAYPBgBUCgBVAFYHAFcMAFgAWQEAImphdmEvbGFuZy9pbnZva2UvTGFtYmRhTWV0YWZhY3RvcnkBAAttZXRhZmFjdG9yeQEAzChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7TGphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlO0xqYXZhL2xhbmcvaW52b2tlL01ldGhvZFR5cGU7KUxqYXZhL2xhbmcvaW52b2tlL0NhbGxTaXRlOwEADElubmVyQ2xhc3NlcwcAXAEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAF4BAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAIAAIAAQBEAAUAGAAPABAAAQBGAAAAAgBHAAgAIQAiAAAACAAlACIAAAAIAEAAIgAAAEgACwAMAAAABgABAAUABgABAEgAAAARAAEAAQAAAAUqtwABsQAAAAAAAQAwAAYAAQBIAAAAWgAEAAIAAAA2sgAHmgAqsgANFAARsgATuQAZBADHAA6yAB8EYLMAH6f/4bIAIwRgswAjp//WpwAITAKzACOxAAEAAAAtADAAJgABAEkAAAAKAAUAIQpCBwAmBAAIAEoABgABAEgAAAA8AAIAAgAAAB64AChLAzwbEDyiABQqugAuAAC5ADICAIQBAaf/7LEAAAABAEkAAAAMAAL9AAYHADMB+gAWAAgASwAGAAEASAAAABgAAgAAAAAADLIADRI4uQA6AgBXsQAAAAAQCgBMAAYAAQBIAAAAFQACAAAAAAAJsgA+BGCzAD6xAAAAAAAIAE0ABgABAEgAAAAXAAIAAAAAAAu7AEFZtwBDswANsQAAAAAAAgBOAAAADAABAFMAAwBPAFAATwBaAAAACgABAFsAXQBfABk=", "base64"))));
const get = (name) => rt.getStatic("Polls", name, "I");

test("poll(100 ms) waits 100 ms, or until something comes", () => {
    rt.invokeVirtual(rt.newInstance("java/lang/Thread", "(Ljava/lang/Runnable;)V", [rt.newInstance("Polls", "()V", [])]), "start", "()V", []);
    rt.stepBackgroundThreads(50);
    const began = rt._bgVirtualNowMs;
    while (rt._bgVirtualNowMs - began < 1000) rt.stepBackgroundThreads(50);
    assert.ok(get("empty") >= 6 && get("empty") <= 10, "empty polls in a second: " + get("empty"));
    const before = get("empty");
    rt.invokeStatic("Polls", "give", "()V", []);
    rt.stepBackgroundThreads(50);
    assert.equal(get("got"), 1);
    assert.equal(get("empty"), before);
    rt.putStatic("Polls", "stop", "Z", 1);
    for (let i = 0; i < 9; i++) rt.stepBackgroundThreads(50);
    assert.equal(rt.hasBackgroundWork(), false);
});

test("60 tasks of one worker take a few turns, not 60", () => {
    rt.invokeStatic("Polls", "many", "()V", []);
    for (let i = 0; i < 6; i++) rt.stepBackgroundThreads(50);
    assert.equal(get("tasks"), 60);
});
