// log4j, SLF4J and text helpers of the JDK against the answers of log4j 2.26.0 and JDK 25 for the same calls.
import assert from "node:assert/strict";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const L4 = "org/apache/logging/log4j/", CORE = L4 + "core/", FILTER = `L${CORE}Filter;`, RESULT = `L${CORE}Filter$Result;`, LOGGER = `L${L4}Logger;`, LEVEL = `L${L4}Level;`, MARKER = `L${L4}Marker;`;
const S = "Ljava/lang/String;", O = "Ljava/lang/Object;", THROW = "Ljava/lang/Throwable;", CS = "Ljava/lang/CharSequence;", SB = "Ljava/lang/StringBuilder;";

function logging() {
    const j = jdk(), {rt} = j, seen = [];
    const ctx = j.stat(L4 + "LogManager", `getContext(Z)L${L4}spi/LoggerContext;`, 0);
    const conf = rt.invokeVirtual(ctx, "getConfiguration", `()L${CORE}config/Configuration;`, []);
    const root = rt.invokeInterface(conf, CORE + "config/Configuration", "getRootLogger", `()L${CORE}config/LoggerConfig;`, []);
    const ask = (e, m, d) => rt.invokeInterface(e, CORE + "LogEvent", m, "()" + d, []);
    const line = e => { const m = ask(e, "getMarker", MARKER); return [ask(e, "getLoggerName", S), j.text(ask(e, "getLevel", LEVEL)), j.text(rt.invokeInterface(ask(e, "getMessage", `L${L4}message/Message;`), L4 + "message/Message", "getFormattedMessage", "()" + S, [])),
        ask(e, "getThrown", THROW)?.detailMessage ?? null, m && j.text(m)].join("|"); };
    rt.registerNativeClass("test/Seen", {superName: CORE + "filter/AbstractFilter", methods: {[`filter(L${CORE}LogEvent;)${RESULT}`](e) {
        const text = line(e);
        seen.push(text);
        return j.get(CORE + "Filter$Result", text.includes("drop") ? "DENY" : "NEUTRAL");
    }}});
    rt.registerNativeClass("test/App", {interfaces: [CORE + "Appender"], methods: {["getName()" + S]: () => "app", [`append(L${CORE}LogEvent;)V`](e) { seen.push(line(e)); }}});
    const logger = n => j.stat(L4 + "LogManager", `getLogger(${S})${LOGGER}`, n);
    const log = (l, m, ...a) => rt.invokeInterface(l, L4 + "Logger", m.slice(0, m.indexOf("(")), m.slice(m.indexOf("(")), a);
    return {...j, seen, ctx, conf, root, logger, log, level: n => j.get(L4 + "Level", n), marker: n => j.stat(L4 + "MarkerManager", `getMarker(${S})${MARKER}`, n), take: () => seen.splice(0)};
}

test("a filter a mod puts on the root logger sees every line as an event and can drop it", () => {
    const j = logging(), g = j.logger("a.b.C"), f = j.make("test/Seen()V");
    j.call(j.root, `addFilter(${FILTER})V`, f);
    j.log(g, `warn(${S}${O})V`, "x {}", "1");
    j.log(g, `error(${S}${THROW})V`, "bad", j.make(`java/lang/Error(${S})V`, "E"));
    j.log(g, `log(${LEVEL}${S}${O}${O})V`, j.level("ERROR"), "lg {} {}", "1", "2");
    j.log(g, `fatal(${S})V`, "ft");
    j.log(g, `error(${MARKER}${S}${O})V`, j.marker("MK"), "mk {}", "5");
    j.logs.length = 0;
    j.log(g, `error(${S})V`, "drop it");
    assert.deepEqual(j.logs, []);
    j.log(g, `error(${S})V`, "keep it");
    assert.deepEqual(j.logs, ["[mod:a.b.C] keep it"]);
    assert.deepEqual(j.take(), ["a.b.C|WARN|x 1||", "a.b.C|ERROR|bad|E|", "a.b.C|ERROR|lg 1 2||", "a.b.C|FATAL|ft||", "a.b.C|ERROR|mk 5||MK", "a.b.C|ERROR|drop it||", "a.b.C|ERROR|keep it||"]);
    j.call(j.root, `removeFilter(${FILTER})V`, f);
    j.log(g, `error(${S})V`, "gone");
    assert.deepEqual(j.take(), []);
});

test("levels, appenders and additivity go by logger name", () => {
    const j = logging(), z = j.logger("z.q"), a = j.make("test/App()V");
    j.call(z, `addAppender(L${CORE}Appender;)V`, a);
    j.call(z, "setAdditive(Z)V", 0);
    j.call(z, `setLevel(${LEVEL})V`, j.level("DEBUG"));
    j.logs.length = 0;
    j.log(z, `info(${S})V`, "i");
    j.log(z, `debug(${S})V`, "d");
    j.log(j.logger("z.q.r"), `error(${S})V`, "sub");
    assert.deepEqual(j.logs, []);
    j.log(j.logger("z"), `error(${S})V`, "up");
    assert.deepEqual(j.take(), ["z.q|INFO|i||", "z.q|DEBUG|d||", "z.q.r|ERROR|sub||"]);
    assert.equal(j.text(j.call(z, "getAppenders()Ljava/util/Map;")).startsWith("{app="), true);
    j.stat(CORE + "config/Configurator", `setLevel(${S}${LEVEL})V`, "w.x", j.level("ERROR"));
    j.logs.length = 0;
    j.log(j.logger("w.x.y"), `warn(${S})V`, "no");
    j.log(j.logger("w.x"), `error(${S})V`, "yes");
    assert.deepEqual(j.logs, ["[mod:w.x] yes"]);
    assert.equal(j.text(j.call(j.logger("w.x.y"), `getLevel()${LEVEL}`)), "ERROR");
});

test("a marker filter on the context goes by the marker's parents", () => {
    const j = logging(), g = j.logger("m"), R = n => j.get(CORE + "Filter$Result", n), child = j.marker("N2"), parents = j.array(L4 + "Marker", j.marker("N"));
    j.rt.invokeInterface(child, L4 + "Marker", "addParents", `([${MARKER})${MARKER}`, [parents]);
    assert.equal(j.text(child), "N2[ N ]");
    j.call(j.ctx, `addFilter(${FILTER})V`, j.stat(CORE + "filter/MarkerFilter", `createFilter(${S}${RESULT}${RESULT})L${CORE}filter/MarkerFilter;`, "N", R("DENY"), R("NEUTRAL")));
    j.logs.length = 0;
    j.log(g, `error(${MARKER}${S})V`, child, "a");
    j.log(g, `error(${S})V`, "b");
    assert.deepEqual(j.logs, ["[mod:m] b"]);
});

test("a logger of a class has the class's whole name, and StrSubstitutor fills names in once", () => {
    const j = logging(), entry = j.rt.getClassObject("java/util/Map$Entry");
    assert.equal(j.log(j.stat(L4 + "LogManager", `getLogger(Ljava/lang/Class;)${LOGGER}`, entry), "getName()" + S), "java.util.Map.Entry");
    assert.equal(j.rt.invokeInterface(j.stat("org/slf4j/LoggerFactory", "getLogger(Ljava/lang/Class;)Lorg/slf4j/Logger;", entry), "org/slf4j/Logger", "getName", "()" + S, []), "java.util.Map.Entry");
    const map = j.make("java/util/HashMap()V"), sub = j.make(CORE + "lookup/StrSubstitutor()V");
    for (const [k, v] of [["a", "1"], ["b", "<${a}>"]]) j.call(map, `put(${O}${O})${O}`, k, v);
    j.call(sub, `setVariableResolver(L${CORE}lookup/StrLookup;)V`, j.make(CORE + "lookup/MapLookup(Ljava/util/Map;)V", map));
    assert.equal(j.call(sub, `replace(${S})${S}`, "x ${a} ${b} ${c} ${c:-d} $${a} ${a"), "x 1 <${a}> ${c} d ${a} ${a");
});

test("text of any CharSequence class goes into builders, join, contains and contentEquals", () => {
    const j = jdk();
    j.rt.registerNativeClass("test/Chars", {interfaces: ["java/lang/CharSequence"], methods: {["toString()" + S]: () => "40x", "length()I": () => 3, "charAt(I)C": i => "40x".charCodeAt(i)}});
    const c = j.make("test/Chars()V"), sb = j.make("java/lang/StringBuilder()V");
    j.call(sb, `append(${CS})${SB}`, c);
    j.call(sb, `append(${CS}II)${SB}`, c, 1, 2);
    j.call(sb, `insert(I${CS})${SB}`, 1, c);
    assert.equal(j.text(sb), "440x0x0");
    assert.equal(j.thrown(() => j.call(sb, `append(${CS}II)${SB}`, c, 1, 5)), "java/lang/IndexOutOfBoundsException: Range [1, 5) out of bounds for length 3");
    assert.equal(j.stat("java/lang/String", `join(${CS}[${CS})${S}`, c, j.array("java/lang/CharSequence", "a", c)), "a40x40x");
    assert.equal(j.rt.invokeVirtual("a40x", "contains", `(${CS})Z`, [c]), 1);
    assert.equal(j.rt.invokeVirtual("40x", "contentEquals", `(${CS})Z`, [c]), 1);
    const joiner = j.make(`java/util/StringJoiner(${CS})V`, c);
    for (const v of ["1", c]) j.call(joiner, `add(${CS})Ljava/util/StringJoiner;`, v);
    assert.equal(j.text(joiner), "140x40x");
});

test("a stack trace printed to a writer has its text", () => {
    const j = jdk(), w = j.make("java/io/StringWriter()V"), e = j.make(`java/lang/Exception(${S}${THROW})V`, "zz", j.make(`java/lang/Error(${S})V`, "yy"));
    j.call(e, "printStackTrace(Ljava/io/PrintWriter;)V", j.make("java/io/PrintWriter(Ljava/io/Writer;)V", w));
    const lines = j.text(w).split("\n").filter(l => !/^\s+(at |\.\.\.)/.test(l));
    assert.deepEqual(lines, ["java.lang.Exception: zz", "Caused by: java.lang.Error: yy", ""]);
});

test("a latch keeps its count, and a bad one is refused", () => {
    const j = jdk(), LATCH = "java/util/concurrent/CountDownLatch", l = j.make(LATCH + "(I)V", 1), unit = j.get("java/util/concurrent/TimeUnit", "MILLISECONDS");
    assert.equal(j.call(l, "await(JLjava/util/concurrent/TimeUnit;)Z", 5n, unit), 0);
    j.call(l, "countDown()V");
    j.call(l, "countDown()V");
    assert.equal(j.call(l, "await(JLjava/util/concurrent/TimeUnit;)Z", 5n, unit), 1);
    assert.equal(Number(j.call(l, "getCount()J")), 0);
    // A task of a scheduler opens it while the caller waits.
    const late = j.make(LATCH + "(I)V", 1), pool = j.stat("java/util/concurrent/Executors", "newScheduledThreadPool(I)Ljava/util/concurrent/ScheduledExecutorService;", 1);
    j.rt.registerNativeClass("test/Down", {interfaces: ["java/lang/Runnable"], methods: {"run()V"() { j.call(late, "countDown()V"); }}});
    j.call(pool, "schedule(Ljava/lang/Runnable;JLjava/util/concurrent/TimeUnit;)Ljava/util/concurrent/ScheduledFuture;", j.make("test/Down()V"), 5n, unit);
    assert.equal(j.call(late, "await(JLjava/util/concurrent/TimeUnit;)Z", 2000n, unit), 1);
    assert.match(j.text(l), /^java\.util\.concurrent\.CountDownLatch@[0-9a-f]+\[Count = 0\]$/);
    assert.equal(j.thrown(() => j.make(LATCH + "(I)V", -1)), "java/lang/IllegalArgumentException: count < 0");
});
