// Which JDK classes, methods and fields do the corpus mods name, and does the runtime have them?
//
//   node --stack-size=7200 scripts/mod_engine/jdk_scan.mjs [--packs build/mod-engine] [--jdk <home>]
//        [--corpus build/mod-corpus] [--out build/jdk-scan] [--mode client,server,simple] [--only slug,slug]
//        [--top 120] [--verify 200]
//
// Reads every class of every corpus jar (nested jars too, no multi-release copies) and asks the runtime itself
// whether each reference lands on something real: the lookups below are the ones a call site makes. client and server
// are the two sides of the mod engine, which is what players get; simple is what the quick harness runs.
// --packs names the folder with the engine's class packs and call table (prepare.py writes them). Without one the
// engine starts with an empty table and build/mc-classes.zip, which gives the same answers for the JDK's classes.
// MOD_HARNESS_JS_DIR picks another translator and bridge. Writes <out>/gaps.json and gaps.txt.
//
// Statuses: class     the runtime makes up an empty class for the name
//           member    the call or read ends in a recorded stub
//           silent    a constructor whose arguments are dropped, an instance field or null constant nobody reports
//           partial   some receivers of the interface or base class have it and others do not
//           made      an abstract method no stand-in implements, of a type the sources make objects of themselves
//           abstract  the same, but all objects of the type come from mods
//           cast      the class lacks a supertype it has in the JDK, so casts and instanceof go wrong
// With a JDK (--jdk, JAVA_HOME, or java on PATH) names it does not have itself are left out: they are no gap.
// Classes nothing in the corpus names, mods the browser refuses and libraries the game brings are counted apart.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "../..");
const JDK = /^(?:java|javax|jdk|sun)\/|^com\/sun\/(?:management|net\/httpserver|nio\/file|jdi|tools\/attach)\/|^org\/w3c\/dom\/|^org\/xml\/sax\//;
const PLATFORM = /^(?:java|javax|jdk|sun|net\/minecraft|com\/mojang|org\/lwjgl)\//;
export const isJdk = name => JDK.test(name);

// ---- zip and class files
export function readZip(u8) {
    const b = Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = b.length - 22;
    while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) throw Error("Not a zip file");
    let p = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10);
    if ((p === 0xffffffff || n === 0xffff) && e >= 20 && b.readUInt32LE(e - 20) === 0x07064b50) {
        const z = Number(b.readBigUInt64LE(e - 12));
        n = Number(b.readBigUInt64LE(z + 32));
        p = Number(b.readBigUInt64LE(z + 48));
    }
    const entries = [];
    for (; n > 0 && p + 46 <= b.length; n--) {
        const names = b.readUInt16LE(p + 28), extra = b.readUInt16LE(p + 30);
        let size = b.readUInt32LE(p + 20), at = b.readUInt32LE(p + 42);
        const raw = b.readUInt32LE(p + 24), q = p + 46 + names;
        if (size === 0xffffffff || at === 0xffffffff) for (let x = q; x + 4 <= q + extra; x += 4 + b.readUInt16LE(x + 2)) {
            if (b.readUInt16LE(x) !== 1) continue;
            let y = x + 4 + (raw === 0xffffffff ? 8 : 0);
            if (size === 0xffffffff) { size = Number(b.readBigUInt64LE(y)); y += 8; }
            if (at === 0xffffffff) at = Number(b.readBigUInt64LE(y));
        }
        entries.push({name: b.toString("utf8", p + 46, q), method: b.readUInt16LE(p + 10), size, raw, at});
        p = q + extra + b.readUInt16LE(p + 32);
    }
    return {entries, read(x) {
        const from = x.at + 30 + b.readUInt16LE(x.at + 26) + b.readUInt16LE(x.at + 28), data = b.subarray(from, from + x.size);
        return x.method === 0 ? data : zlib.inflateRawSync(data);
    }};
}

// Instruction lengths; switches and wide are handled where they come up.
const LENGTH = new Uint8Array(256).fill(1);
for (const [n, ops] of [[2, [0x10, 0x12, 0x15, 0x16, 0x17, 0x18, 0x19, 0x36, 0x37, 0x38, 0x39, 0x3a, 0xa9, 0xbc]],
    [3, [0x11, 0x13, 0x14, 0x84, 0xbb, 0xbd, 0xc0, 0xc1, 0xc6, 0xc7]], [4, [0xc5]], [5, [0xb9, 0xba, 0xc8, 0xc9]]]) for (const op of ops) LENGTH[op] = n;
for (let op = 0x99; op <= 0xa8; op++) LENGTH[op] = 3;
for (let op = 0xb2; op <= 0xb8; op++) LENGTH[op] = 3;
const HANDLE = [0, "F", "S", "F", "S", "v", "s", "p", "p", "i"];
const OWN_BOOTSTRAPS = /^java\/lang\/(?:invoke\/(?:LambdaMetafactory|StringConcatFactory|ConstantBootstraps)|runtime\/(?:ObjectMethods|SwitchBootstraps))$/;
const bare = n => { const m = /^\[+(?:L(.+);)?/.exec(n); return m ? m[1] || null : n; };

/**
 * What a class file names. Kinds: X superclass or interface, N new, K cast, instanceof, class constant or catch, A array;
 * s v i p the four invoke instructions, S a static field, F an instance field. Calls from method handles count too.
 * Bootstrap methods the translator carries out itself (_invokeDynamic, _resolveConstantDynamic) are no references.
 */
export function readClass(b) {
    if (b.length < 10 || b.readUInt32BE(0) !== 0xcafebabe) return null;
    const count = b.readUInt16BE(8), at = new Int32Array(count);
    let p = 10;
    for (let i = 1; i < count; i++) {
        const t = b[at[i] = p];
        if (t === 1) p += 3 + b.readUInt16BE(p + 1);
        else if (t === 3 || t === 4 || t >= 9 && t <= 12 || t === 17 || t === 18) p += 5;
        else if (t === 5 || t === 6) { p += 9; i++; }
        else if (t === 7 || t === 8 || t === 16 || t === 19 || t === 20) p += 3;
        else if (t === 15) p += 4;
        else return null;
    }
    const u2 = x => b.readUInt16BE(x), names = new Array(count);
    const utf = i => b.toString("utf8", at[i] + 3, at[i] + 3 + u2(at[i] + 1));
    const cls = i => names[i] === undefined ? names[i] = bare(utf(u2(at[i] + 1))) : names[i];
    const access = u2(p), name = cls(u2(p + 2)), sup = u2(p + 4), refs = new Map(), named = new Set(), words = new Set();
    let site = "";
    const add = key => { if (!refs.has(key)) refs.set(key, site); };
    const type = (k, i) => { const n = cls(i); if (n && isJdk(n)) add(k + " " + n); };
    const member = (k, i) => {
        const owner = cls(u2(at[i] + 1));
        if (!owner || !isJdk(owner)) return;
        const nt = at[u2(at[i] + 3)];
        add(k + " " + owner + " " + utf(u2(nt + 1)) + " " + utf(u2(nt + 3)));
    };
    const handle = i => { const k = HANDLE[b[at[i] + 1]]; if (k) member(k, u2(at[i] + 2)); };
    const constant = i => { const t = b[at[i]]; if (t === 7) type("K", i); else if (t === 15) handle(i); };
    if (sup) type("X", sup);
    p += 8;
    for (let n = u2(p - 2); n > 0; n--, p += 2) type("X", u2(p));
    const attributes = (x, found) => {
        for (let n = u2(x), q = x + 2; ; n--) {
            if (n === 0) return q;
            const size = b.readUInt32BE(q + 2);
            if (found) found(utf(u2(q)), q + 6, size);
            q += 6 + size;
        }
    };
    const code = (kind, x) => {
        if (kind !== "Code") return;
        const size = b.readUInt32BE(x + 4), from = x + 8;
        for (let pc = 0; pc < size;) {
            const q = from + pc, op = b[q];
            if (op === 0xaa) { const r = (pc + 4) & ~3; pc = r + 12 + (b.readInt32BE(from + r + 8) - b.readInt32BE(from + r + 4) + 1) * 4; continue; }
            if (op === 0xab) { const r = (pc + 4) & ~3; pc = r + 8 + b.readInt32BE(from + r + 4) * 8; continue; }
            if (op === 0xc4) { pc += b[q + 1] === 0x84 ? 6 : 4; continue; }
            if (op === 0x12) constant(b[q + 1]);
            else if (op === 0x13) constant(u2(q + 1));
            else if (op === 0xb2 || op === 0xb3) member("S", u2(q + 1));
            else if (op === 0xb4 || op === 0xb5) member("F", u2(q + 1));
            else if (op >= 0xb6 && op <= 0xb9) member("vpsi"[op - 0xb6], u2(q + 1));
            else if (op === 0xbb) type("N", u2(q + 1));
            else if (op === 0xc0 || op === 0xc1) type("K", u2(q + 1));
            else if (op === 0xbd || op === 0xc5) type("A", u2(q + 1));
            pc += LENGTH[op];
        }
        const table = from + size;
        for (let n = u2(table), q = table + 2; n > 0; n--, q += 8) if (u2(q + 6)) type("K", u2(q + 6));
    };
    for (let n = u2(p), q = p + 2; ; n--) { if (n === 0) { p = q; break; } q = attributes(q + 6); }
    for (let n = u2(p), q = p + 2; ; n--) {
        if (n === 0) { p = q; break; }
        site = utf(u2(q + 2));
        q = attributes(q + 6, code);
    }
    site = "";
    attributes(p, (kind, x) => {
        if (kind !== "BootstrapMethods") return;
        for (let n = u2(x), q = x + 2; n > 0; n--) {
            const m = at[u2(at[u2(q)] + 2)];
            if (!OWN_BOOTSTRAPS.test(cls(u2(m + 1)))) handle(u2(q));
            const args = u2(q + 2);
            for (let i = 0; i < args; i++) constant(u2(q + 4 + i * 2));
            q += 4 + args * 2;
        }
    });
    // For the question whether anything can load a class: classes and types named anywhere, and words of string constants.
    const strings = new Set();
    for (let i = 1; i < count; i++) {
        if (at[i] === 0) continue;
        const t = b[at[i]];
        if (t === 7) { const n = cls(i); if (n && !PLATFORM.test(n)) named.add(n); }
        else if (t === 8) strings.add(u2(at[i] + 1));
    }
    for (let i = 1; i < count; i++) {
        if (at[i] === 0 || b[at[i]] !== 1) continue;
        const from = at[i] + 3, to = from + u2(at[i] + 1);
        if (b.indexOf(59, from) < to && b.indexOf(59, from) >= 0 && b.indexOf(76, from) < to) {
            for (const m of b.toString("latin1", from, to).matchAll(/L([\w$/-]+)[;<]/g)) if (!PLATFORM.test(m[1])) named.add(m[1]);
        }
        if (strings.has(i) && to - from < 200) { const m = /([A-Za-z_]\w*)$/.exec(b.toString("latin1", from, to)); if (m) words.add(m[1]); }
    }
    return {name, access, refs, named, words};
}

// ---- the corpus
const SKIP = /SKIP_JIJ_PATTERNS=\/(.+)\/i;/.exec(fs.readFileSync(path.join(repo, "target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js"), "utf8"));
/** Nested jars of libraries the game brings itself, by the rule the translator has. */
const PROVIDED = new RegExp(SKIP[1], "i");

class Ids {
    list = []; map = new Map();
    of(s) { let i = this.map.get(s); if (i === undefined) { i = this.list.length; this.map.set(s, i); this.list.push(s); } return i; }
}

/** Everything the corpus names, kept as numbers: tens of thousands of names stand for millions of uses. */
export class Corpus {
    names = new Ids(); refs = new Ids(); methods = new Ids();
    units = new Map(); tops = []; words = new Set(); roots = new Set();
    classes = 0; bad = [];

    add(slug, bytes) { this.tops.push({slug, unit: this.unit(bytes, slug, 0)}); }

    unit(bytes, label, depth) {
        const key = createHash("sha1").update(bytes).digest("hex");
        let u = this.units.get(key);
        if (u) return u;
        this.units.set(key, u = {classes: [], children: [], label});
        let zip;
        try { zip = readZip(bytes); } catch (e) { this.bad.push(label + ": " + e.message); return u; }
        for (const e of zip.entries) {
            if (e.name.endsWith(".class")) {
                if (e.name.startsWith("META-INF/versions/") || /(?:^|\/)(?:module|package)-info\.class$/.test(e.name)) continue;
                const c = readClass(zip.read(e));
                if (!c) { this.bad.push(label + "!" + e.name); continue; }
                this.classes++;
                const refs = new Int32Array(c.refs.size * 2), named = new Int32Array(c.named.size);
                let i = 0;
                for (const [r, site] of c.refs) { refs[i++] = this.refs.of(r); refs[i++] = this.methods.of(site); }
                i = 0;
                for (const n of c.named) named[i++] = this.names.of(n);
                for (const w of c.words) this.words.add(w);
                u.classes.push({name: this.names.of(c.name), refs, named});
            } else if (/^META-INF\/jar(?:s|jar)\/.*\.jar$/.test(e.name) && depth < 4) {
                const file = e.name.slice(e.name.lastIndexOf("/") + 1);
                if (!PROVIDED.test(file)) u.children.push(this.unit(zip.read(e), label + "!" + file, depth + 1));
            } else if (!/^(?:assets|data)\//.test(e.name) && e.raw < 1 << 20 && (/\.(?:json5?|toml|txt|properties|cfg|xml|MF|idx)$/.test(e.name) || e.name.startsWith("META-INF/"))) {
                this.text(zip.read(e).toString("utf8"));
            }
        }
        return u;
    }

    /** Class names in a mod's own files: entry points, services, mixin lists (names after a package). */
    text(s) {
        const prefix = /"package"\s*:\s*"([^"]+)"/.exec(s);
        for (const m of s.matchAll(/[A-Za-z_][\w$]*(?:[./][A-Za-z_$][\w$-]*)*/g)) {
            const n = m[0].replaceAll(".", "/");
            this.roots.add(n);
            if (prefix) this.roots.add(prefix[1].replaceAll(".", "/") + "/" + n);
        }
    }

    /** Numbers of the classes that an entry point, a file, a word in some code or another class that counts leads to. */
    reached() {
        const edges = new Map(), seen = new Set(), todo = [];
        const visit = n => { if (edges.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); } };
        for (const u of this.units.values()) for (const c of u.classes) {
            const e = edges.get(c.name);
            if (e) e.push(c.named); else edges.set(c.name, [c.named]);
        }
        for (const n of edges.keys()) {
            const s = this.names.list[n];
            if (this.roots.has(s) || this.words.has(s.slice(Math.max(s.lastIndexOf("/"), s.lastIndexOf("$")) + 1))) visit(n);
        }
        while (todo.length) for (const list of edges.get(todo.pop())) for (const n of list) visit(n);
        return seen;
    }

    /** For each reference: the mods with a class that can run it, and where. */
    uses(refused = () => false) {
        const reached = this.reached(), uses = new Array(this.refs.list.length);
        const use = i => uses[i] ||= {mods: new Set(), dead: new Set(), sites: []};
        for (const top of this.tops) {
            const off = refused(top.slug), seen = new Set(), todo = [top.unit];
            while (todo.length) {
                const u = todo.pop();
                if (seen.has(u)) continue;
                seen.add(u);
                todo.push(...u.children);
                for (const c of u.classes) {
                    const live = !off && reached.has(c.name);
                    for (let i = 0; i < c.refs.length; i += 2) {
                        const x = use(c.refs[i]);
                        if (!live) { x.dead.add(top.slug); continue; }
                        if (!x.mods.has(top.slug) && x.sites.length < 6) x.sites.push(top.slug + ": " + this.names.list[c.name] + "." + this.methods.list[c.refs[i + 1]]);
                        x.mods.add(top.slug);
                    }
                }
            }
        }
        return uses;
    }
}

// ---- the real JDK
function java(home) {
    const found = [home, process.env.JAVA_HOME].filter(Boolean).map(h => path.join(h, "bin", process.platform === "win32" ? "java.exe" : "java")).find(f => fs.existsSync(f));
    return found || (home ? null : "java");
}
/** Answers of JdkFacts.java to "C name", "M name desc owner" and "F name desc owner"; null without a JDK. */
export function jdkFacts(home, questions) {
    const env = {...process.env};
    delete env.JAVA_TOOL_OPTIONS;
    delete env._JAVA_OPTIONS;
    const exe = java(home);
    const r = exe && spawnSync(exe, ["-Xmx300m", "-Djava.awt.headless=true", path.join(here, "JdkFacts.java")],
        {input: questions.join("\n") + "\n", env, encoding: "utf8", maxBuffer: 1 << 28});
    if (!r || r.status !== 0) { if (r && r.stderr) console.error(r.stderr.slice(0, 400)); return null; }
    const answers = r.stdout.split(/\r?\n/);
    return new Map(questions.map((q, i) => [q, answers[i] === "-" ? null : answers[i]]));
}
const question = ref => {
    const [k, owner, name, desc] = ref.split(" ");
    return name === undefined ? "C " + owner : (k === "S" || k === "F" ? "F " : "M ") + name + " " + desc + " " + owner;
};

// ---- the runtime
/**
 * A runtime as the page (client) or the worker of the integrated server (server) has it, or the harness's simple one.
 * With the engine's packs every export of the game answers null: enough to ask what resolves, and to run JDK code.
 */
export async function startRuntime(mode, packs) {
    const {createClientSandbox, createServerSandbox} = await import("../mod_parity_harness.mjs");
    const server = mode === "server", sb = server ? createServerSandbox() : createClientSandbox(), T = sb.T;
    const read = f => new Uint8Array(fs.readFileSync(path.join(packs, f)));
    let rt;
    sb.provided = new Set();
    if (mode === "simple") rt = T.getSharedRuntime();
    else if (packs) {
        sb.g.__minecraftMcClassPack = read("engine-classes.zip");
        const engine = T.engineMods({side: mode, jars: [], table: JSON.parse(fs.readFileSync(path.join(packs, "engine-table.json"), "utf8"))});
        const none = new Proxy({}, {get: (t, k) => typeof k === "string" && /^[taxf]_/.test(k) ? () => null : undefined, has: () => true});
        try { engine.attach(none); } catch { /* without the game's own thread object */ }
        rt = engine.runtime;
        // The annotation processing API comes as class files with Mixin.
        for (const e of readZip(read("mixin-classes.zip")).entries) if (e.name.startsWith("javax/")) sb.provided.add(e.name.slice(0, -6));
    } else {
        sb.g.__minecraftEngineMode = {table: {classes: [], allocs: [], strings: []}, ported: {}};
        rt = server ? T.getServerRuntime({}) : T.getSharedRuntime();
    }
    if ((mode === "simple") !== (rt._engine === null)) throw Error("Wrong kind of runtime");
    return {sb, rt};
}

/** Names of types the translator and the bridge make objects of without a class of their own: {__cls:"..."} and the like. */
export function madeTypes(dir) {
    const text = ["minecraft-web-jvm-translator.js", "minecraft-web-jvm-bridge.js"].map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    const named = new Map(), made = new Set();
    for (const m of text.matchAll(/\b([A-Za-z_]\w*)=(?:[\w$]+\+)?"([\w$/]*[A-Z][\w$]*)"/g)) if (named.has(m[1])) named.get(m[1]).add(m[2]); else named.set(m[1], new Set([m[2]]));
    for (const m of text.matchAll(/(?:__cls:|\b_O\(|makeObj\(|newInstance\()(?:[\w$]+\+)?(?:"([\w$/]+)"|([A-Za-z_]\w*))/g)) for (const n of m[1] ? [m[1]] : named.get(m[2]) || []) made.add(n);
    return name => { for (let i = -1; (i = name.indexOf("/", i + 1)) >= 0;) if (made.has(name.slice(i + 1))) return true; return made.has(name); };
}

/** Asks one runtime about references, with the lookups its call sites make. */
export class Oracle {
    constructor(rt, facts) { this.rt = rt; this.facts = facts; this.heirs = null; this.known = new Map(); }

    cls(name) {
        let c = this.known.get(name);
        if (c === undefined) {
            try { c = this.rt._resolveClassNoInit(name); } catch { c = null; }
            if (c && c.isStub) c = null;
            this.known.set(name, c);
        }
        return c;
    }
    fact(q) { return this.facts ? this.facts.get(q) : undefined; }

    /** Stand-ins that extend or implement the named one, abstract ones left out where the JDK says so. */
    heirsOf(owner) {
        if (!this.heirs) {
            this.heirs = new Map();
            for (const n of this.rt.nativeClasses.keys()) {
                const seen = new Set([n]), todo = [n];
                while (todo.length) {
                    const c = this.cls(todo.pop());
                    for (const s of c ? [c.superName, ...c.interfaces || []] : []) if (s && !seen.has(s)) { seen.add(s); todo.push(s); }
                }
                seen.delete(n);
                if (!this.cls(n) || this.cls(n).isInterface) continue;
                for (const s of seen) { const l = this.heirs.get(s); if (l) l.push(n); else this.heirs.set(s, [n]); }
            }
        }
        return this.heirs.get(owner) || [];
    }

    virtual(c, owner, name, desc, iface) {
        const rt = this.rt, rName = rt.resolveMemberAliasInHierarchy(owner, name, desc);
        let f = rt._lookupMethodHierarchy(c, rName, desc, true, null, owner, false, iface, null)
            || rName !== name && rt._lookupMethodHierarchy(c, name, desc, true, null, owner, false, iface, null);
        if (!f && iface) f = rt._lookupMethodHierarchy(this.cls(owner), rName, desc, true, null, owner, false, true, null);
        if (f && f.fn && f.fn.__abstractMethodTrap) f = null;
        return f || rt._shadowInstanceMethod(c, rName, desc) || null;
    }

    /** null when the reference is fine, or {status, note}. */
    ask(ref) {
        const [k, owner, name, desc] = ref.split(" "), rt = this.rt, c = this.cls(owner);
        if (!c) return {status: "class"};
        if (name === undefined) return null;
        if (k === "S") {
            const f = rt._resolveStaticFieldOwner(owner, name, desc);
            if (!f) return {status: "member"};
            if (f.owner.initState === 0) rt._ensureInitialized(f.owner);
            return f.owner.staticFields[f.key] === undefined ? {status: "silent", note: "no value"} : null;
        }
        if (k === "F") {
            for (let x = c, n = 0; x && n < 64; n++, x = x.superName ? this.cls(x.superName) : null) {
                if (x.fields && name in x.fields || x.fieldDescriptors && name in x.fieldDescriptors || (x.instanceFieldDefs || []).some(f => f.name === name)) return null;
            }
            return {status: "silent", note: "field"};
        }
        if (k === "s") {
            const rName = rt.resolveMemberAliasInHierarchy(owner, name, desc);
            return rt._lookupMethodHierarchy(c, rName, desc, false) || rt._shadowStaticMethod(c, rName, desc) ? null : {status: "member"};
        }
        if (name === "<init>") {
            if (rt._getCompiledOrNativeMethod(c, name, desc, null, null) || c.ctor) return null;
            return desc === "()V" ? null : {status: "silent", note: "constructor drops its arguments"};
        }
        if (k === "p") return rt._lookupMethodHierarchy(c, name, desc, true, null, null, true) || rt._shadowInstanceMethod(c, name, desc) ? null : {status: "member"};
        if (this.virtual(c, owner, name, desc, k === "i")) return null;
        // The receiver is often a subclass. What the JDK implements in the named class itself is missing there all the same.
        const heirs = this.heirsOf(owner), lacking = heirs.filter(h => !this.virtual(this.cls(h), owner, name, desc, k === "i"));
        const own = this.fact(question(ref)), open = own === undefined ? c.isInterface : own !== null && own.split(" ")[0].includes("a");
        if (!heirs.length) return {status: open ? "abstract" : "member"};
        if (!lacking.length) return open ? null : {status: "partial", note: "only its subclasses have it"};
        return {status: lacking.length === heirs.length ? open ? "abstract" : "member" : "partial", lacking};
    }

    /** Supertypes the class has in the JDK and not here. */
    casts(name) {
        const c = this.cls(name);
        if (!c || !this.facts) return [];
        const want = new Set(), todo = [name];
        while (todo.length) {
            const f = this.fact("C " + todo.pop());
            if (!f) continue;
            const [, sup, itf] = f.split(" ");
            for (const s of [sup, ...(itf || "").split(",")]) if (s && s !== "-" && s !== "java/lang/Object" && !want.has(s)) { want.add(s); todo.push(s); }
        }
        return [...want].filter(s => !this.rt._isAssignableFrom(name, s));
    }
}

// ---- what really happens: small classes with one call each, run by the translator
class Pool {
    n = 1; parts = []; seen = new Map();
    put(key, ...bytes) { let i = this.seen.get(key); if (i === undefined) { i = this.n++; this.seen.set(key, i); this.parts.push(Buffer.concat(bytes)); } return i; }
    u2(v) { return Buffer.from([v >> 8, v & 255]); }
    utf(s) { const b = Buffer.from(s, "utf8"); return this.put("u" + s, Buffer.from([1]), this.u2(b.length), b); }
    cls(s) { const u = this.utf(s); return this.put("c" + s, Buffer.from([7]), this.u2(u)); }
    ref(tag, owner, name, desc) {
        const c = this.cls(owner), a = this.utf(name), d = this.utf(desc), nt = this.put("n" + name + " " + desc, Buffer.from([12]), this.u2(a), this.u2(d));
        return this.put("m" + tag + owner + " " + name + " " + desc, Buffer.from([tag]), this.u2(c), this.u2(nt));
    }
}
const params = desc => desc.slice(1, desc.indexOf(")")).match(/\[*(?:L[^;]+;|[BCDFIJSZ])/g) || [];
/** A class with "static void run(Object receiver)" that makes the one reference, null and zero for every argument. */
export function callClass(name, ref, itf) {
    const [k, owner, member, desc] = ref.split(" "), pool = new Pool(), code = [];
    const op = (o, i) => code.push(o, i >> 8, i & 255), args = k === "S" ? [] : params(desc);
    const zero = t => code.push(t === "J" ? 9 : t === "D" ? 14 : t === "F" ? 11 : t.length > 1 ? 1 : 3);
    if (member === "<init>") { op(0xbb, pool.cls(owner)); code.push(0x59); }
    else if (k === "v" || k === "i" || k === "p") code.push(0x2a);
    for (const a of args) zero(a);
    const id = pool.ref(k === "S" ? 9 : itf ? 11 : 10, owner, member, desc);
    if (k === "i") { op(0xb9, id); code.push(1 + args.reduce((n, a) => n + (a === "J" || a === "D" ? 2 : 1), 0), 0); }
    else op(k === "S" ? 0xb2 : k === "s" ? 0xb8 : k === "v" ? 0xb6 : 0xb7, id);
    const ret = k === "S" ? desc : desc.slice(desc.indexOf(")") + 1);
    if (member === "<init>") code.push(0x57); else if (ret !== "V") code.push(ret === "J" || ret === "D" ? 0x58 : 0x57);
    code.push(0xb1);
    const u2 = pool.u2, u4 = v => Buffer.concat([u2(v >>> 16), u2(v & 65535)]), body = Buffer.from(code), from = pool.cls(name), sup = pool.cls("java/lang/Object");
    const attr = pool.utf("Code"), run = pool.utf("run"), type = pool.utf("(Ljava/lang/Object;)V");
    return Buffer.concat([u4(0xcafebabe), u4(49), u2(pool.n), ...pool.parts, u2(0x21), u2(from), u2(sup), u2(0), u2(0), u2(1),
        u2(9), u2(run), u2(type), u2(1), u2(attr), u4(12 + body.length), u2(260), u2(1), u4(body.length), body, u2(0), u2(0), u2(0)]);
}
/** Runs the reference and says whether the runtime recorded a stub for it. Only for what the lookups call missing. */
export function runs(T, rt, ref, n, receiver) {
    const name = "jdkscan/Call" + n, owner = rt._resolveClassNoInit(ref.split(" ")[1]);
    rt.defineClass(T.parseClass(new Uint8Array(callClass(name, ref, owner.isInterface))), true);
    const counts = rt._globalStubStats._missingCounts;
    counts.clear();
    let error = "";
    try { rt.invokeStatic(name, "run", "(Ljava/lang/Object;)V", [receiver === undefined ? null : receiver]); }
    catch (e) { error = e && e.__cls ? e.__cls + ": " + e.detailMessage : String(e); }
    return {stub: counts.size > 0, error};
}

// ---- the report
function main() {
    const {values: v} = parseArgs({options: {
        corpus: {type: "string", default: "build/mod-corpus"}, out: {type: "string", default: "build/jdk-scan"}, jdk: {type: "string", default: ""},
        only: {type: "string", default: ""}, mode: {type: "string", default: "client,server"}, packs: {type: "string", default: ""}, top: {type: "string", default: "120"}, verify: {type: "string", default: "0"}}});
    return scan(v);
}

async function scan(v) {
    const started = Date.now(), list = JSON.parse(fs.readFileSync(path.join(v.corpus, "corpus.json"), "utf8"));
    const wanted = v.only ? new Set(v.only.split(",")) : null, jars = new Map(), loadedBy = new Map();
    for (const t of Object.values(list.targets)) for (const it of t.items || []) {
        if (wanted && !wanted.has(it.slug)) continue;
        jars.set(it.sha1, it.slug);
        loadedBy.set(it.slug, (loadedBy.get(it.slug) || new Set()).add(t.slug));
    }
    const corpus = new Corpus(), ids = new Map();
    for (const [sha1, slug] of jars) {
        const bytes = fs.readFileSync(path.join(v.corpus, "jars", sha1 + ".jar"));
        try {
            const z = readZip(bytes), e = z.entries.find(x => x.name === "fabric.mod.json");
            if (e) ids.set(slug, /"id"\s*:\s*"([^"]+)"/.exec(z.read(e).toString("utf8"))?.[1]);
        } catch { /* said below */ }
        corpus.add(slug, bytes);
    }
    console.log(`${jars.size} jars, ${corpus.classes} classes, ${corpus.refs.list.length} JDK references, ${Date.now() - started} ms` + (corpus.bad.length ? `; unreadable: ${corpus.bad.slice(0, 5)}` : ""));
    const refs = corpus.refs.list, questions = new Set(refs.map(question));
    for (const r of refs) questions.add("C " + r.split(" ")[1]);
    let facts = jdkFacts(v.jdk, [...questions]);
    // Supertypes of the named classes, for the casts.
    for (let more = facts; more;) {
        const next = new Set();
        for (const [q, a] of more) if (a && q[0] === "C") for (const s of a.split(" ").slice(1).join(",").split(",")) if (s && s !== "-" && !facts.has("C " + s)) next.add("C " + s);
        more = next.size ? jdkFacts(v.jdk, [...next]) : null;
        if (more) for (const [q, a] of more) facts.set(q, a);
    }
    if (!facts) console.log("No JDK found: names the JDK lacks are listed too, and casts are not checked");

    const report = {generated: new Date().toISOString(), jars: jars.size, classes: corpus.classes, references: refs.length, modes: {}};
    const text = [], made = madeTypes(process.env.MOD_HARNESS_JS_DIR || path.join(repo, "target_teavm_263/wasm-gc"));
    for (const mode of v.mode.split(",")) {
        const {sb, rt} = await startRuntime(mode, v.packs);
        const oracle = new Oracle(rt, facts), uses = corpus.uses(slug => sb.T.isImpossibleModId(ids.get(slug) || slug) || sb.T.isImpossibleModId(slug));
        const gaps = [], classes = new Map(), seen = new Set();
        let fine = 0, dead = 0, foreign = 0;
        const row = (ref, status, note, u) => ({ref, status, note, mods: [...u.mods].sort((a, b) => loadedBy.get(b).size - loadedBy.get(a).size),
            loads: new Set([...u.mods].flatMap(m => [...loadedBy.get(m)])).size, sites: u.sites});
        refs.forEach((ref, i) => {
            const u = uses[i], owner = ref.split(" ")[1];
            if (!u.mods.size) { dead++; return; }
            if (facts && (!facts.get("C " + owner) || !facts.get(question(ref)))) { foreign++; return; }
            const a = sb.provided.has(owner) ? null : oracle.ask(ref);
            if (!a) fine++;
            else if (a.status === "class") {
                let c = classes.get(owner);
                if (!c) classes.set(owner, c = {mods: new Set(), sites: [], members: [], kinds: new Set()});
                for (const m of u.mods) c.mods.add(m);
                for (const s of u.sites) if (c.sites.length < 6) c.sites.push(s);
                c.kinds.add(ref[0]);
                if (ref.split(" ").length > 2) c.members.push(ref + " x" + u.mods.size);
            } else gaps.push({...row(ref, a.status, a.note, u), lacking: a.lacking});
            if (!seen.has(owner)) {
                seen.add(owner);
                const lacks = oracle.casts(owner);
                if (lacks.length) gaps.push(row("T " + owner, "cast", lacks.join(" "), u));
            }
        });
        for (const [owner, c] of classes) gaps.push({...row("C " + owner, "class", [...c.kinds].join(""), c), members: c.members.sort((a, b) => b.slice(b.lastIndexOf("x") + 1) - a.slice(a.lastIndexOf("x") + 1))});
        // Subclasses that are abstract there in the JDK as well, or are no business of the JDK's, lack nothing.
        const ask = new Set(), heir = (g, h) => question(g.ref).replace(/\S+$/, h);
        for (const g of gaps) if (g.status === "partial" && g.lacking) for (const h of g.lacking) if (isJdk(h)) ask.add(heir(g, h)).add("C " + h);
        const more = facts && ask.size ? jdkFacts(v.jdk, [...ask]) : null;
        for (const g of gaps.filter(x => x.lacking)) {
            if (g.status === "partial") g.lacking = g.lacking.filter(h => isJdk(h) && !(more && (more.get(heir(g, h)) || "").split(" ")[0].includes("a")));
            g.note = "missing in " + g.lacking.slice(0, 5).join(" ") + (g.lacking.length > 5 ? " ..." : "");
            if (g.status === "partial" && !g.lacking.length) { gaps.splice(gaps.indexOf(g), 1); fine++; }
        }
        for (const g of gaps) {
            const owner = g.ref.split(" ")[1];
            if (g.status === "abstract" && made(owner) && !(facts && facts.get("C " + owner).split(" ")[0].includes("1"))) g.status = "made";
        }
        gaps.sort((a, b) => b.mods.length - a.mods.length || b.loads - a.loads || (a.ref < b.ref ? -1 : 1));
        // Run a part of what the lookups call missing, and as many that they call present, and compare.
        const check = {run: 0, wrong: []}, wantRuns = Number(v.verify);
        if (wantRuns > 0) for (const g of gaps.filter(x => x.status === "member" && /^[svp] /.test(x.ref)).slice(0, wantRuns)) {
            const [k, owner] = g.ref.split(" "), c = rt._resolveClassNoInit(owner);
            const receiver = k === "s" ? null : c.isInterface ? null : rt.newInstance(owner);
            if (k !== "s" && receiver === null) continue;
            check.run++;
            const r = runs(sb.T, rt, g.ref, check.run, receiver);
            if (!r.stub) check.wrong.push(g.ref + " -> " + (r.error || "ran"));
        }
        const count = s => gaps.filter(g => g.status === s).length;
        const head = `${mode}: ${fine} references fine; gaps: ${["class", "member", "silent", "partial", "made", "abstract", "cast"].map(s => count(s) + " " + s).join(", ")}; ${dead} only in code nothing loads, ${foreign} not in the JDK`
            + (check.run ? `; ${check.run} of the missing ones run, ${check.wrong.length} did not end in a stub` : "");
        console.log(head);
        report.modes[mode] = {fine, dead, foreign, check, gaps};
        text.push("== " + head, "");
        for (const s of ["class", "member", "silent", "made", "partial", "cast", "abstract"]) {
            const l = gaps.filter(g => g.status === s);
            if (!l.length) continue;
            text.push(`-- ${s} (${l.length})`, " mods loads  reference");
            for (const g of l.slice(0, Number(v.top))) {
                text.push(String(g.mods.length).padStart(5) + String(g.loads).padStart(6) + "  " + g.ref + (g.note ? "  (" + g.note + ")" : "") + "  [" + g.mods.slice(0, 4).join(", ") + "]");
                if (g.members) for (const m of g.members.slice(0, 4)) text.push(" ".repeat(15) + m);
            }
            text.push("");
        }
    }
    fs.mkdirSync(v.out, {recursive: true});
    fs.writeFileSync(path.join(v.out, "gaps.json"), JSON.stringify(report, null, 1));
    fs.writeFileSync(path.join(v.out, "gaps.txt"), text.join("\n") + "\n");
    console.log(`report: ${path.join(v.out, "gaps.txt")}, ${Math.round((Date.now() - started) / 1000)} s, ${Math.round(process.resourceUsage().maxRSS / 1024)} MB at most`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
