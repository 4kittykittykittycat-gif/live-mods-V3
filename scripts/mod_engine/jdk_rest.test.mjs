// Executors, method handles, loggers, collections and random numbers against the answers of JDK 25.
import {strict as assert} from "node:assert";
import test from "node:test";
import {gunzipSync} from "node:zlib";
import {jdk} from "./jdk_fixture.mjs";

const api = jdk(), {rt, ctx, make, call, stat, get, text, thrown, bytes} = api, S = "Ljava/lang/String;", O = "Ljava/lang/Object;", U = "java/util/";
// javac --release 25 -g:none of:
//   import java.lang.invoke.*;import java.util.*;import java.util.concurrent.*;
//   public class K extends ThreadPoolExecutor{
//    static StringBuilder o=new StringBuilder();
//    K(){super(1,1,0,TimeUnit.SECONDS,new LinkedBlockingQueue<>());}
//    protected void beforeExecute(Thread t,Runnable r){o.append("before ");}
//    protected void afterExecute(Runnable r,Throwable t){o.append("after ").append(r instanceof FutureTask).append(t).append(' ');}
//    protected void terminated(){o.append("end|");}
//    static String join(String h,Object... r){return h+Arrays.toString(r);}
//    static String run()throws Throwable{
//     K k=new K();k.execute(()->o.append("run "));Future<?> f=k.submit(()->7);k.shutdown();k.awaitTermination(5,TimeUnit.SECONDS);o.append(f.get()).append('|');
//     MethodHandle j=MethodHandles.lookup().findStatic(K.class,"join",MethodType.methodType(String.class,String.class,Object[].class));
//     o.append((String)j.invoke("a",1,"b")).append((String)j.invoke("c")).append((String)j.asFixedArity().invoke("d",new Object[]{2})).append(j.asCollector(Object[].class,2).type()).append('|');
//     return o.append(f.state()).toString();}
//   }
const K = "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";

test("pool hooks, and handles of methods with variable arguments", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(gunzipSync(Buffer.from(K, "base64")))));
    assert.equal(rt.asJsString(stat("K", "run()" + S)), "before run after falsenull before after truenull end|7|a[1, b]c[]d[2](String,Object,Object)String|SUCCESS");
});

test("method types and their words", () => {
    const MT = "java/lang/invoke/MethodType", of = d => stat(MT, `fromMethodDescriptorString(${S}Ljava/lang/ClassLoader;)L${MT};`, d, null);
    const t = of("(I[Ljava/lang/String;[[JLjava/lang/Integer;)V");
    assert.equal(text(t), "(int,String[],long[][],Integer)void");
    assert.equal(text(call(t, `wrap()L${MT};`)), "(Integer,String[],long[][],Integer)Void");
    assert.equal(text(call(t, `unwrap()L${MT};`)), "(int,String[],long[][],int)void");
    assert.equal(thrown(() => of("(Q)V")), "java/lang/IllegalArgumentException: not basic type char: Q");
    assert.equal(thrown(() => of("(Lno/Such;)V")), "java/lang/TypeNotPresentException: Type no.Such not present");
});

test("a logger asks its level and tells its handlers and its parents'", () => {
    const L = U + "logging/", LV = `L${L}Level;`, log = n => stat(L + "Logger", `getLogger(${S})L${L}Logger;`, n), l = log("t.x"), heard = [];
    rt.registerNativeClass("test/Ear", {superName: L + "Handler", methods: {[`publish(L${L}LogRecord;)V`](r) { heard.push(text(call(r, "getLevel()" + LV)) + " " + call(r, "getMessage()" + S)); }}});
    call(l, `addHandler(L${L}Handler;)V`, make("test/Ear()V"));
    call(l, `info(${S})V`, "a"); call(l, `fine(${S})V`, "b");
    assert.equal(call(l, `isLoggable(${LV})Z`, get(L + "Level", "FINE", LV)), 0);
    call(l, `setLevel(${LV})V`, get(L + "Level", "ALL", LV));
    call(l, `fine(${S})V`, "c"); call(l, `entering(${S}${S}${O})V`, "A", "m", "p");
    assert.deepEqual(heard, ["INFO a", "FINE c", "FINER ENTRY {0}"]);
    assert.ok(api.logs.some(x => x.includes("[jul:t.x] a")) && !api.logs.some(x => x.includes("[jul:t.x] c")));
});

test("the generator that splits", () => {
    const R = U + "SplittableRandom", r = make(R + "(J)V", 42n), q = call(r, `split()L${R};`);
    assert.deepEqual([call(r, "nextInt()I"), call(q, "nextLong()J"), call(r, "nextInt(I)I", 7), call(r, "nextInt(II)I", -5, 90), call(q, "nextLong(J)J", 1000n)], [-1877322334, -7511033593127921611n, 1, 61, 790n]);
    assert.equal(thrown(() => call(r, "nextInt(I)I", 0)), "java/lang/IllegalArgumentException: bound must be positive");
});

test("ends of sequenced collections", () => {
    const s = make(U + "LinkedHashSet()V"), SQ = `Ljava/util/SequencedSet;`;
    for (const x of ["a", "b"]) call(s, `add(${O})Z`, x);
    const u = stat(U + "Collections", `unmodifiableSequencedSet(${SQ})${SQ}`, s);
    assert.deepEqual([text(u), call(u, "getLast()" + O), text(call(u, "reversed()" + SQ))], ["[a, b]", "b", "[b, a]"]);
    assert.equal(thrown(() => call(u, `add(${O})Z`, "c")), "java/lang/UnsupportedOperationException: null");
    const d = make(U + "concurrent/ConcurrentLinkedDeque()V");
    for (const x of "aba") call(d, `add(${O})Z`, x);
    assert.equal(call(d, `removeLastOccurrence(${O})Z`, "a"), 1);
    assert.equal(text(d), "[a, b]");
});

test("arrays by reflection, and what a class is called in a descriptor", () => {
    const A = "java/lang/reflect/Array", at = (a, i) => stat(A, `getInt(${O}I)I`, a, i);
    assert.equal(at(bytes(5), 0), 5);
    assert.equal(thrown(() => at("x", 0)), "java/lang/IllegalArgumentException: Argument is not an array");
    assert.equal(thrown(() => at(api.array("java/lang/Integer", null), 0)), "java/lang/IllegalArgumentException: Argument is not an array of primitive type");
    assert.deepEqual(["I", "[J", `[${S}`, S].map(d => call(rt._classForDescriptor(d), "descriptorString()" + S)), ["I", "[J", `[${S}`, S]);
});
