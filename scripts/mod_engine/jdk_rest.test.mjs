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

// javac --release 25 -g:none of:
//   import java.beans.*;import java.util.*;import java.util.concurrent.*;import java.util.concurrent.locks.*;import java.util.stream.*;
//   public class Q extends RecursiveTask<Integer>{
//    int a,b;Q(int a,int b){this.a=a;this.b=b;}
//    protected Integer compute(){if(b-a<3){int s=0;for(int i=a;i<b;i++)s+=i;return s;}Q l=new Q(a,(a+b)/2),r=new Q((a+b)/2,b);l.fork();return r.compute()+l.join();}
//    public int getId(){return 1;}public void setId(int i){}public boolean isOn(){return true;}public String getURL(){return "";}public void setBad(long l){}public int getBad(){return 1;}public int getAt(int i){return i;}
//    static String run()throws Exception{
//     StringBuilder o=new StringBuilder();
//     for(PropertyDescriptor d:Introspector.getBeanInfo(Q.class,RecursiveTask.class).getPropertyDescriptors())o.append(d.getName()).append(':').append(d.getPropertyType()).append(d.getReadMethod()==null?"-":"r").append(d.getWriteMethod()==null?"-":"w").append(' ');
//     o.append('|').append(new ForkJoinPool(2).invoke(new Q(0,20))).append(' ').append(new Q(0,5).invoke()).append(ForkJoinTask.getPool());
//     ForkJoinWorkerThread t=ForkJoinPool.defaultForkJoinWorkerThreadFactory.newThread(ForkJoinPool.commonPool());
//     o.append(t.isDaemon()).append(t.getPool()==ForkJoinPool.commonPool()).append('|');
//     Latch l=new Latch(2);o.append(l.tryAcquireSharedNanos(1,5)).append(l.releaseShared(1)).append(l.releaseShared(1)).append(l.releaseShared(1));l.acquireShared(1);
//     o.append('|').append(Arrays.toString(LongStream.of(3,1,2).sorted().toArray())).append(LongStream.of(3,1,2).average()).append(LongStream.empty().average());
//     return o.toString();}
//   }
//   class Latch extends AbstractQueuedSynchronizer{
//    Latch(int n){setState(n);}
//    protected int tryAcquireShared(int a){return getState()==0?1:-1;}
//    protected boolean tryReleaseShared(int d){int c=getState();return c>0&&compareAndSetState(c,c-1)&&c==1;}
//   }
const Q = ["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"];

test("getters and setters, fork and join, a latch of one's own, long streams", () => {
    for (const c of Q) rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(gunzipSync(Buffer.from(c, "base64")))));
    assert.equal(rt.asJsString(stat("Q", "run()" + S)), "URL:class java.lang.Stringr- at:null-- bad:intr- id:intrw on:booleanr- |190 10nulltruetrue|falsefalsetruefalse|[1, 2, 3]OptionalDouble[2.0]OptionalDouble.empty");
});

test("management beans, script engines and distinguished names", () => {
    const M = "javax/management/", ON = M + "ObjectName", srv = stat("java/lang/management/ManagementFactory", `getPlatformMBeanServer()L${M}MBeanServer;`);
    const os = stat(ON, `getInstance(${S})L${ON};`, "java.lang:type=OperatingSystem"), l = call(srv, `getAttributes(L${ON};[${S})L${M}AttributeList;`, os, api.array("java/lang/String", "ProcessCpuLoad", "Nope"));
    assert.equal(call(l, "size()I"), 1);
    assert.equal(thrown(() => call(srv, `getAttribute(L${ON};${S})${O}`, make(`${ON}(${S})V`, "a:type=b"), "x")), M + "InstanceNotFoundException: a:type=b");
    assert.equal(call(make("javax/script/ScriptEngineManager()V"), `getEngineByName(${S})Ljavax/script/ScriptEngine;`, "js"), null);
    const n = make(`javax/naming/ldap/LdapName(${S})V`, 'CN=a\\,b+OU=q, O="x,y",C=US');
    assert.equal(text(call(n, "getRdns()Ljava/util/List;")), "[C=US, O=x\\,y, CN=a\\,b+OU=q]");
    assert.equal(thrown(() => make(`javax/naming/ldap/LdapName(${S})V`, "foo")), "javax/naming/InvalidNameException: Invalid name: foo");
});

test("what needs an operating system is refused", () => {
    const H = "com/sun/net/httpserver/HttpServer";
    assert.equal(thrown(() => stat(H, `create(Ljava/net/InetSocketAddress;I)L${H};`, make("java/net/InetSocketAddress(I)V", 8080), 0)), "java/net/BindException: Permission denied");
    assert.match(thrown(() => make("javax/swing/JFrame()V")), /^java\/awt\/HeadlessException/);
});

test("compact numbers", () => {
    const N = "java/text/NumberFormat", f = stat(N, `getCompactNumberInstance(Ljava/util/Locale;L${N}$Style;)L${N};`, get("java/util/Locale", "US"), get(N + "$Style", "SHORT"));
    assert.deepEqual([1234n, 999n, 1500000n, -2500n, 999999n].map(v => call(f, "format(J)" + S, v)), ["1K", "999", "2M", "-2K", "1M"]);
});

test("images are copied pixel by pixel and scaled", () => {
    const I = "java/awt/image/BufferedImage", R = "Ljava/awt/image/Raster;", img = () => make(`${I}(III)V`, 3, 2, 2), rgb = (i, x, y) => call(i, "getRGB(II)I", x, y) >>> 0;
    const a = img(), b = img();
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) call(a, "setRGB(III)V", x, y, 0xff000000 | (y * 3 + x + 1) * 0x102030);
    call(b, `setData(${R})V`, call(a, "getData(Ljava/awt/Rectangle;)" + R, make("java/awt/Rectangle(IIII)V", 1, 0, 2, 1)));
    assert.deepEqual([0, 1, 2].map(x => rgb(b, x, 0)), [0, 0xff204060, 0xff306090]);
    assert.equal(rgb(b, 1, 1), 0);
    const s = call(a, "getScaledInstance(III)Ljava/awt/Image;", 6, 2, 2);
    assert.deepEqual([0, 1, 2, 5].map(x => rgb(s, x, 0)), [0xff102030, 0xff102030, 0xff204060, 0xff306090]);
});

// javac --release 25 -g:none of:
//   import java.util.*;import java.util.concurrent.locks.LockSupport;
//   public class W implements Runnable{
//    static volatile boolean flag;static String out="";boolean waits;W(boolean w){waits=w;}
//    public void run(){
//     if(waits)Optional.of(this).ifPresent(x->{long n=0;while(!flag){LockSupport.parkNanos(1000000L);n++;}out+="woken ";});
//     else{for(int i=0;i<3;i++)try{Thread.sleep(2);}catch(InterruptedException e){}out+="set ";flag=true;}}
//    static void go(){new Thread(new W(false)).start();new Thread(new W(true)).start();}
//    static String out(){return out;}
//   }
const W = "H4sIAAAAAAAC/7VVbVMbVRR+bhKyybItMVDayrTQCpjE1rS+22BFkAo1FGwwCPh2SW5gyWZ33d1A8d0Zf4T60S98FarA0Bl/gONvcfzsdKzn7oa3Ju04zpiZfTv3Oec857nn3Pz2996vAMbwjYoQwgoiGtoQZUis8FWeNbi5lJ1aXBEljyE6pJu6d50hnEoX44ghrkDV0A6Ngc0ytK1x3XPpfV7FSXQoSGh4AkmGpB+r7ulGdsr2dMvkBkPIqjCkUvmH8+TS+WZ4LkkkuzScQjfx4KWSsIlQb+ootlI3SxKdHbVMt14TTk7SOKPhLJ5kiOuVaUe4wiS/vtRj3dLFNgS/kIrz6FXQp+ECLh4TZWbZEbxMRbuGEDZDJHUzXVTQz3D+EDRhesJx6rYnymN3JGfKI4Ub1PA0UiSkVSc6ySMaFDxHN5eoXIaMhmdwieF0jVcFkStxb1b3liVNj5tS6MFUs2e62SQzPqshK/cpUjH4kkqGq3Kfn5O859NFWeYL0vAipTsa9HbdNPmiIXIB5mUNr8jmaCMGjifDXNOQk5bQktUQjV2K43UMK3hDFjlyTLTCuuuJGsOpIIVuZaeJoUc8Ba/lZLw3pdMYQ1eqRSEq3sK4ggkNN/E2Q2eLIMTNll+Uo5U4jZ3tGBlWMYVpBe9ouC13dvCwIUokdd1xqFOyhlWqutk83Qt127YcChu3uVO9xU3LTdLAZGJ4lwEKZve7/JhsJO+oVaZH2KmbDCcKHi9VJ7k901iscZ3M3amFVlQZ1IOmcRV8tF+wjzpYYdAMXlss835K0X+FpiOVn/W9Y0MlozGwiRHL8lzP4fak8JatspuAeEih/eErdkThN8iyho/BE+AxVElV5gqvLwYSWGFrVlWYfQS0VNj4RIGjwQWJc/Ewnm6uEiqb97lRVl7hJc9y1hnaa0e/fj9KouEUkBznZtkQbn/esqp1O9cs0aMcZ9Zt8d8Wg5SP9003r45ywyjonsiRJKsq1nBHwbqc3k8Z+pvQAftgoG/sy/Dd/y9DA77wyBO3ZUnUXxOmKZxRg7uuoD78gmHgX1FV8NWxw7AVlNo1ANP5GqN5YigijHF5VtGYxuQp6Q9su/+t0EWHFqHeo7duwofoqWZ2wDI9v0DZDA4gzCHawCzJPzV6vpb5Gcr3SGZ2cWIPncA2Tm8gHR7qif6Izi707OLcBiKT3zK28eCPLQzsIQ3cxUDkLi5vUrBzeAqDdDHMU7gEot33wdikQqa/0HaSqOYOkl5FcMoM3MP5uXuIzYV3cGUHz2/jpX1L5MAScJaVjjXcE/SUvwjR+Ml/i2MB71MlcrXXVwno3MWrXRgi3lu4vovRbdwIQn0gXQnyYUKVA9wIeo1sUogL8eEtXP4BiS7kd3GrV+XDGw/+9Asu+AVv+grO+2qH7iMUSRK5xYPakg1y0eRMA0z/kijR/QzFN+kqowIddcKt+HcDn8lNorfP8SW+xtl/AH/dIwhzCAAA";

// SkyHanni's runBlocking in an event handler: the wait lies below a native frame, so the thread cannot be put aside.
test("a thread that waits below a native frame lets the others work", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(gunzipSync(Buffer.from(W, "base64")))));
    stat("W", "go()V");
    for (let i = 0; i < 60; i++) rt.stepBackgroundThreads(5);
    assert.equal(rt.asJsString(stat("W", "out()" + S)), "set woken ");
});
