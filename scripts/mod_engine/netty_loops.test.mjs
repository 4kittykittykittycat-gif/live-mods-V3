// The event loops mods use as a thread of their own hand out Netty's futures. Expected answers: Netty 4.2 on JDK 25.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const {rt, make, call, get, text, thrown} = jdk(), C = "io/netty/channel/", U = "io/netty/util/concurrent/", J = "java/util/concurrent/", UNIT = `L${J}TimeUnit;`, OBJ = "Ljava/lang/Object;";
const SAM = {[U + "GenericFutureListener"]: `operationComplete(L${U}Future;)V`, "java/lang/Runnable": "run()V", [J + "Callable"]: "call()" + OBJ};
const sam = (cls, f) => ({__cls: cls, __interfaces: [cls], __jsCallable: f, __samMethodMap: {[SAM[cls]]: f, [SAM[cls].split("(")[0]]: f, __samArity: f.length}});
const runs = f => sam("java/lang/Runnable", f), calls = f => sam(J + "Callable", f), ms = get(J + "TimeUnit", "MILLISECONDS"), sec = get(J + "TimeUnit", "SECONDS");
const SUBMIT = `submit(Ljava/lang/Runnable;)L${U}Future;`, RATE = `scheduleAtFixedRate(Ljava/lang/Runnable;JJ${UNIT})L${U}ScheduledFuture;`, LISTEN = `addListener(L${U}GenericFutureListener;)L${U}Future;`;
const cause = f => { const c = call(f, "cause()Ljava/lang/Throwable;"); return c && text(c); }, done = f => call(f, "isDone()Z"), won = f => call(f, "isSuccess()Z");
const sync = `sync()L${U}Future;`, now = f => call(f, "getNow()" + OBJ);
const fails = () => { throw rt.makeException("java/lang/IllegalStateException", "no"); };

for (const name of ["DefaultEventLoop", "DefaultEventLoopGroup", "nio/NioEventLoopGroup"]) test(name + " returns futures with listeners", () => {
    const loop = make(C + name + "()V"), ok = call(loop, SUBMIT, runs(() => {}));
    assert.ok(rt.isInstanceOf(loop, C + "EventLoopGroup") && rt.isInstanceOf(ok, U + "Future") && rt.isInstanceOf(ok, J + "Future"));
    assert.equal(call(ok, sync), ok);
    assert.deepEqual([won(ok), cause(ok), now(ok), done(ok)], [1, null, null, 1]);
    const v = call(loop, `submit(L${J}Callable;)L${U}Future;`, calls(() => "x"));
    assert.deepEqual([rt.asJsString(now(v)), rt.asJsString(call(v, "get()" + OBJ))], ["x", "x"]);

    const bad = call(loop, SUBMIT, runs(fails)), heard = [];
    call(bad, `await()L${U}Future;`);
    assert.deepEqual([won(bad), cause(bad), now(bad), done(bad), call(bad, "isCancelled()Z")], [0, "java.lang.IllegalStateException: no", null, 1, 0]);
    assert.equal(thrown(() => call(bad, sync)), "java/lang/IllegalStateException: no");
    assert.match(thrown(() => call(bad, "get()" + OBJ)), /^java\/util\/concurrent\/ExecutionException/);
    assert.equal(call(bad, LISTEN, sam(U + "GenericFutureListener", f => { heard.push(cause(f)); })), bad);
    assert.deepEqual(heard, ["java.lang.IllegalStateException: no"]);
    call(bad, LISTEN, sam(U + "GenericFutureListener", fails)); // what a listener throws stays with it
    assert.equal(thrown(() => call(ok, LISTEN, null)), "java/lang/NullPointerException: listener");
});

test("a repeated task ends for its listeners when it is cancelled", () => {
    const loop = make(`${C}DefaultEventLoop(L${J}ThreadFactory;)V`, null), heard = [], gone = [];
    const s = call(loop, RATE, runs(() => {}), 1000n, 1000n, sec), listener = sam(U + "GenericFutureListener", () => { gone.push(1); });
    assert.ok(rt.isInstanceOf(s, U + "ScheduledFuture") && rt.isInstanceOf(s, J + "ScheduledFuture"));
    call(s, LISTEN, sam(U + "GenericFutureListener", f => { heard.push(call(f, "isCancelled()Z"), cause(f)); }));
    call(s, LISTEN, listener); call(s, `removeListener(L${U}GenericFutureListener;)L${U}Future;`, listener);
    assert.deepEqual([done(s), cause(s), heard.length], [0, null, 0]);
    assert.deepEqual([call(s, "cancel(Z)Z", 0), call(s, "cancel(Z)Z", 0)], [1, 0]);
    assert.deepEqual([done(s), won(s), heard, gone], [1, 0, [1, "java.util.concurrent.CancellationException"], []]);
    assert.equal(thrown(() => call(s, sync)), "java/util/concurrent/CancellationException: null");
    // One that fails ends too.
    const f = call(loop, RATE, runs(fails), 0n, 1n, ms);
    rt._runDueTasks(50);
    assert.deepEqual([done(f), cause(f)], [1, "java.lang.IllegalStateException: no"]);
});
