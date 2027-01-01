// A background thread runs methods that only calculate compiled: interpreted, a voice mod's loops over samples took more
// time than the samples lasted. One that waits for a field must stay interpreted, or the page would stand still.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

/* Calc.java, javac --release 21 -g:none
public class Calc implements Runnable {
    static class Other { static int made = 1; static double db(short s) { return s == 0 ? -127 : 20 * Math.log10(Math.abs(s) / 32768.0); } }
    static volatile boolean go; static double result; static int rounds;
    int seen; boolean last;
    double level(short[] a) { double m = -127; for (short s : a) { m = Math.max(m, Other.db(s)); seen++; } return m; }
    static int spin() { int n = 0; while (!go) n++; return n; }
    static int bad(int[] a) { return a[a.length]; }
    public void run() {
        short[] a = new short[960];
        for (int i = 0; i < a.length; i++) a[i] = (short) (i * 30);
        for (int i = 0; i < 50; i++) { result = level(a); rounds++; }
        try { bad(new int[3]); } catch (ArrayIndexOutOfBoundsException e) { rounds++; }
        spin(); rounds += seen - 47999;
    }
}
*/
const CLASSES = ["yv66vgAAAEEAJwoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBsBfwAAAAAAABkA0AAAAAAAACgAMAA0HAA4MAA8AEAEADmphdmEvbGFuZy9NYXRoAQADYWJzAQAEKEkpSQZA4AAAAAAAAAoADAAUDAAVABYBAAVsb2cxMAEABChEKUQJABgAGQcAGgwAGwAcAQAKQ2FsYyRPdGhlcgEABG1hZGUBAAFJAQAEQ29kZQEAAmRiAQAEKFMpRAEADVN0YWNrTWFwVGFibGUBAAg8Y2xpbml0PgEACE5lc3RIb3N0BwAkAQAEQ2FsYwEADElubmVyQ2xhc3NlcwEABU90aGVyACAAGAACAAAAAQAIABsAHAAAAAMAAAAFAAYAAQAdAAAAEQABAAEAAAAFKrcAAbEAAAAAAAgAHgAfAAEAHQAAADIABgABAAAAGxqaAAkUAAenABMUAAkauAALhxQAEW+4ABNrrwAAAAEAIAAAAAUAAgpPAwAIACEABgABAB0AAAARAAEAAAAAAAUEswAXsQAAAAAAAgAiAAAAAgAjACUAAAAKAAEAGAAjACYACA==",
	"yv66vgAAAEEAQAoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBsBfwAAAAAAACgAKAAsHAAwMAA0ADgEACkNhbGMkT3RoZXIBAAJkYgEABChTKUQKABAAEQcAEgwAEwAUAQAOamF2YS9sYW5nL01hdGgBAANtYXgBAAUoREQpRAkAFgAXBwAYDAAZABoBAARDYWxjAQAEc2VlbgEAAUkJABYAHAwAHQAeAQACZ28BAAFaCgAWACAMACEAIgEABWxldmVsAQAFKFtTKUQJABYAJAwAJQAmAQAGcmVzdWx0AQABRAkAFgAoDAApABoBAAZyb3VuZHMKABYAKwwALAAtAQADYmFkAQAFKFtJKUkHAC8BAChqYXZhL2xhbmcvQXJyYXlJbmRleE91dE9mQm91bmRzRXhjZXB0aW9uCgAWADEMADIAMwEABHNwaW4BAAMoKUkDAAC7fwcANgEAEmphdmEvbGFuZy9SdW5uYWJsZQEABGxhc3QBAARDb2RlAQANU3RhY2tNYXBUYWJsZQcAOwEAAltTAQADcnVuAQALTmVzdE1lbWJlcnMBAAxJbm5lckNsYXNzZXMBAAVPdGhlcgAhABYAAgABADUABQBIAB0AHgAAAAgAJQAmAAAACAApABoAAAAAABkAGgAAAAAANwAeAAAABQABAAUABgABADgAAAARAAEAAQAAAAUqtwABsQAAAAAAAAAhACIAAQA4AAAAYwAEAAgAAAA5FAAHSSs6BBkEvjYFAzYGFQYVBaIAJBkEFQY1NgcoFQe4AAm4AA9JKlm0ABUEYLUAFYQGAaf/2yivAAAAAQA5AAAAGAAC/wAPAAYHABYHADoDBwA6AQEAAPgAJwAIADIAMwABADgAAAApAAEAAQAAABADO7IAG5oACYQAAaf/9xqsAAAAAQA5AAAABwAC/AACAQsACAAsAC0AAQA4AAAAEQACAAEAAAAFKiq+LqwAAAAAAAEAPAAGAAEAOAAAAJIABAADAAAAYBEDwLwJTAM9HCu+ogARKxwcEB5ok1aEAgGn/+8DPRwQMqIAGSortgAfswAjsgAnBGCzACeEAgGn/+cGvAq4ACpXpwAMTbIAJwRgswAnuAAwV7IAJyq0ABUSNGRgswAnsQABADoAQQBEAC4AAQA5AAAAGAAG/QAIBwA6AfoAE/wAAQH6ABtJBwAuCAACAD0AAAAEAAEACgA+AAAACgABAAoAFgA/AAg="];
const {rt, ctx} = jdk();
for (const c of CLASSES) rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from(c, "base64"))));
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
