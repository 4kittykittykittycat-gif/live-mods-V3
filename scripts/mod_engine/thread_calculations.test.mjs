// A background thread runs methods that only calculate compiled: interpreted, a voice mod's loops over samples took more
// time than the samples lasted. One that waits for a field must stay interpreted, or the page would stand still.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* Calc.java, javac --release 21 -g:none
public class Calc implements Runnable {
    static volatile boolean go; static double result; static int rounds;
    static double level(short[] a) { double m = -127; for (short s : a) m = Math.max(m, db(s)); return m; }
    static double db(short s) { return s == 0 ? -127 : 20 * Math.log10(Math.abs(s) / 32768.0); }
    static int spin() { int n = 0; while (!go) n++; return n; }
    static int bad(int[] a) { return a[a.length]; }
    public void run() {
        short[] a = new short[960];
        for (int i = 0; i < a.length; i++) a[i] = (short) (i * 30);
        for (int i = 0; i < 50; i++) { result = level(a); rounds++; }
        try { bad(new int[3]); } catch (ArrayIndexOutOfBoundsException e) { rounds++; }
        spin(); rounds++;
    }
}
*/
const CALC = "yv66vgAAAEEAQgoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBsBfwAAAAAAACgAKAAsHAAwMAA0ADgEABENhbGMBAAJkYgEABChTKUQKABAAEQcAEgwAEwAUAQAOamF2YS9sYW5nL01hdGgBAANtYXgBAAUoREQpRAZANAAAAAAAAAoAEAAYDAAZABoBAANhYnMBAAQoSSlJBkDgAAAAAAAACgAQAB4MAB8AIAEABWxvZzEwAQAEKEQpRAkACgAiDAAjACQBAAJnbwEAAVoKAAoAJgwAJwAoAQAFbGV2ZWwBAAUoW1MpRAkACgAqDAArACwBAAZyZXN1bHQBAAFECQAKAC4MAC8AMAEABnJvdW5kcwEAAUkKAAoAMgwAMwA0AQADYmFkAQAFKFtJKUkHADYBAChqYXZhL2xhbmcvQXJyYXlJbmRleE91dE9mQm91bmRzRXhjZXB0aW9uCgAKADgMADkAOgEABHNwaW4BAAMoKUkHADwBABJqYXZhL2xhbmcvUnVubmFibGUBAARDb2RlAQANU3RhY2tNYXBUYWJsZQcAQAEAAltTAQADcnVuACEACgACAAEAOwADAEgAIwAkAAAACAArACwAAAAIAC8AMAAAAAYAAQAFAAYAAQA9AAAAEQABAAEAAAAFKrcAAbEAAAAAAAgAJwAoAAEAPQAAAFMABAAHAAAALBQAB0gqTi2+NgQDNgUVBRUEogAZLRUFNTYGJxUGuAAJuAAPSIQFAaf/5ievAAAAAQA+AAAAFQAC/wANAAUHAD8DBwA/AQEAAPgAHAAIAA0ADgABAD0AAAAyAAYAAQAAABsamgAJFAAHpwATFAAVGrgAF4cUABtvuAAda68AAAABAD4AAAAFAAIKTwMACAA5ADoAAQA9AAAAKQABAAEAAAAQAzuyACGaAAmEAAGn//carAAAAAEAPgAAAAcAAvwAAgELAAgAMwA0AAEAPQAAABEAAgABAAAABSoqvi6sAAAAAAABAEEABgABAD0AAACLAAQAAwAAAFkRA8C8CUwDPRwrvqIAESscHBAeaJNWhAIBp//vAz0cEDKiABgruAAlswApsgAtBGCzAC2EAgGn/+gGvAq4ADFXpwAMTbIALQRgswAtuAA3V7IALQRgswAtsQABADkAQABDADUAAQA+AAAAGAAG/QAIBwA/AfoAE/wAAQH6ABpJBwA1CAAA";
const {rt, ctx} = jdk();
rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(CALC, "base64"))));
const get = (name, d) => rt.getStatic("Calc", name, d), steps = (n) => { for (let i = 0; i < n; i++) rt.stepBackgroundThreads(50); };

test("loops over samples run compiled in a thread, with Java's results and exceptions", () => {
    const t = rt.newInstance("java/lang/Thread", "(Ljava/lang/Runnable;)V", [rt.newInstance("Calc", "()V", [])]);
    rt.invokeVirtual(t, "start", "()V", []);
    steps(6); // interpreted, the loops alone need about 60
    assert.equal(get("rounds", "I"), 51);
    assert.ok(Math.abs(get("result", "D") - 20 * Math.log10(959 * 30 / 32768)) < 1e-9);
});

test("a loop that waits for a field hands the thread over", () => {
    steps(3);
    assert.equal(get("rounds", "I"), 51);
    rt.putStatic("Calc", "go", "Z", 1);
    steps(6);
    assert.equal(get("rounds", "I"), 52);
});
