#!/usr/bin/env node
// What the corpus mods use of the libraries around the game (LWJGL, Netty, log4j, Mixin, Fabric Loader, ...), and
// which of it the mod runtime has no implementation of.
//
// Reads every jar of the corpus with its nested jars, keeps the classes, methods and fields of those libraries that mod
// code names and that no jar of the mod's own dependency set brings, and asks the runtime for each, with its own lookup:
// in engine mode, which is what players get, and in simple mode (what scripts/mod_parity_harness.mjs runs). A name that
// lands on nothing or on a generated stub is a gap. So is a method that only the library's own class file has, when that
// code goes on to native code or to something missing. The real library jars tell these gaps from names that do not exist
// on a desktop either (listed apart). Mods that never run in a browser do not count.
//
//   node --stack-size=7200 scripts/mod_engine/library_scan.mjs --libraries <dir>... [--jdk <JDK 25 home>]
//        [--packs build/mod-engine] [--corpus build/mod-corpus] [--only slug,slug] [--library Netty] [--no-simple]
//        [--out build/library-scan] [--top 120]
//
// --libraries: folders of library jars, searched with their subfolders: the launcher's libraries, and the ones of Fabric
//   (loader, Mixin, ASM).
// --packs: a folder with the engine's class packs and call table (engine-classes.zip, engine-table.json, mixin-classes.zip,
//   made by prepare.py). Without it the table is read from the port's Java sources, which needs no link and comes close.
// Writes <out>.json and <out>.txt. Uses about 1.3 GB.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const JS = process.env.MOD_HARNESS_JS_DIR ? path.resolve(process.env.MOD_HARNESS_JS_DIR) : path.join(REPO, "target_teavm_263/wasm-gc");

/** The libraries, by the packages that are theirs alone. */
export const LIBRARIES = {
	LWJGL: ["org/lwjgl/"],
	JNA: ["com/sun/jna/"],
	OSHI: ["oshi/"],
	Netty: ["io/netty/"],
	Log4j: ["org/apache/logging/"],
	SLF4J: ["org/slf4j/"],
	Mixin: ["org/spongepowered/asm/", "org/spongepowered/tools/"],
	MixinExtras: ["com/llamalad7/mixinextras/"],
	ASM: ["org/objectweb/asm/"],
	Tracy: ["com/mojang/jtracy/"],
	Narrator: ["com/mojang/text2speech/"],
	Authlib: ["com/mojang/authlib/"],
	"Mojang utilities": ["com/mojang/logging/", "com/mojang/util/", "com/mojang/blocklist/"],
	"Fabric Loader": ["net/fabricmc/loader/", "net/fabricmc/api/"],
	Brigadier: ["com/mojang/brigadier/"],
	DataFixerUpper: ["com/mojang/datafixers/", "com/mojang/serialization/"],
	"JOpt Simple": ["joptsimple/"],
	Commons: ["org/apache/commons/"],
	Guava: ["com/google/common/", "com/google/thirdparty/"],
	Gson: ["com/google/gson/"],
	fastutil: ["it/unimi/dsi/fastutil/"],
	JOML: ["org/joml/"],
	ICU4J: ["com/ibm/icu/"],
	"Sound and compression": ["com/jcraft/", "net/jpountz/"],
};
const byPrefix = Object.entries(LIBRARIES).flatMap(([lib, ps]) => ps.map((p) => [p, lib]));
/** The library a class is of, or null. */
export function libraryOf(name) {
	for (const [p, lib] of byPrefix) if (name.startsWith(p)) return lib;
	return null;
}

// ---------------------------------------------------------------- zip and class files
export function readZip(u8) {
	const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
	let end = -1;
	for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
	if (end < 0) throw new Error("not a zip file");
	let at = dv.getUint32(end + 16, true), n = dv.getUint16(end + 10, true);
	if ((at === 0xffffffff || n === 0xffff) && end >= 20 && dv.getUint32(end - 20, true) === 0x07064b50) {
		const z = Number(dv.getBigUint64(end - 12, true));
		n = Number(dv.getBigUint64(z + 32, true));
		at = Number(dv.getBigUint64(z + 48, true));
	}
	const entries = new Map();
	for (let i = 0; i < n && at + 46 <= u8.length; i++) {
		const nl = dv.getUint16(at + 28, true), xl = dv.getUint16(at + 30, true);
		const name = Buffer.from(u8.buffer, u8.byteOffset + at + 46, nl).toString("utf8");
		entries.set(name, { method: dv.getUint16(at + 10, true), size: dv.getUint32(at + 20, true), at: dv.getUint32(at + 42, true) });
		at += 46 + nl + xl + dv.getUint16(at + 32, true);
	}
	return {
		entries,
		read(name) {
			const e = entries.get(name);
			if (!e) return null;
			const s = e.at + 30 + dv.getUint16(e.at + 26, true) + dv.getUint16(e.at + 28, true);
			const raw = u8.subarray(s, s + e.size);
			return e.method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
		},
	};
}

// Instruction lengths; switches and wide are worked out where they are met.
const LENGTH = new Uint8Array(256).fill(1);
for (const [n, ops] of [[2, [0x10, 0x12, 0x15, 0x16, 0x17, 0x18, 0x19, 0x36, 0x37, 0x38, 0x39, 0x3a, 0xa9, 0xbc]],
	[3, [0x11, 0x13, 0x14, 0x84, 0xbb, 0xbd, 0xc0, 0xc1, 0xc6, 0xc7]], [4, [0xc5]], [5, [0xb9, 0xba, 0xc8, 0xc9]]]) for (const op of ops) LENGTH[op] = n;
for (let op = 0x99; op <= 0xa8; op++) LENGTH[op] = 3;
for (let op = 0xb2; op <= 0xb8; op++) LENGTH[op] = 3;
// How a member is used: S/F static/instance field, s/v/i/p the invoke instructions. By opcode and by method handle kind.
const USE = { 0xb2: "S", 0xb3: "S", 0xb4: "F", 0xb5: "F", 0xb6: "v", 0xb7: "p", 0xb8: "s", 0xb9: "i" };
const HANDLE = [null, "F", "S", "F", "S", "v", "s", "p", "p", "i"];

/** The name of a class file, its superclass and interfaces, and through use(kind, owner, name, descriptor, in) what its code
    names, "in" being the method that does. Kinds for classes: X extended or implemented, N made, C cast to, asked for or named. */
export function readClass(b, use, members) {
	if (b.length < 10 || b.readUInt32BE(0) !== 0xcafebabe) return null;
	const n = b.readUInt16BE(8), tag = new Uint8Array(n), x = new Int32Array(n), y = new Int32Array(n), text = new Array(n);
	let p = 10;
	for (let i = 1; i < n; i++) {
		const t = tag[i] = b[p++];
		if (t === 1) { const len = b.readUInt16BE(p); text[i] = b.toString("utf8", p + 2, p + 2 + len); p += 2 + len; }
		else if (t === 7 || t === 8 || t === 16 || t === 19 || t === 20) { x[i] = b.readUInt16BE(p); p += 2; }
		else if (t === 3 || t === 4) p += 4;
		else if (t === 5 || t === 6) { p += 8; i++; }
		else if (t === 15) { x[i] = b[p]; y[i] = b.readUInt16BE(p + 1); p += 3; }
		else if (t >= 9 && t <= 18) { x[i] = b.readUInt16BE(p); y[i] = b.readUInt16BE(p + 2); p += 4; }
		else return null;
	}
	const cls = (i) => { const s = tag[i] === 7 ? text[x[i]] : undefined; if (!s) return null; if (s[0] !== "[") return s; const m = /^\[+L(.+);$/.exec(s); return m ? m[1] : null; };
	const out = { access: b.readUInt16BE(p), name: cls(b.readUInt16BE(p + 2)), superName: cls(b.readUInt16BE(p + 4)), interfaces: [] };
	p += 6;
	let inside = null;
	const classUse = (k, i) => { const c = cls(i); if (c && (c !== out.name || members)) use(k, c, null, null, inside); };
	const memberUse = (k, i) => {
		if (tag[i] < 9 || tag[i] > 11) return;
		const c = cls(x[i]), nt = y[i];
		// A member of an array is Object's.
		if (c && (c !== out.name || members) && text[x[x[i]]][0] !== "[") use(k, c, text[x[nt]], text[y[nt]], inside);
	};
	const handleUse = (i) => { if (tag[i] === 15 && HANDLE[x[i]]) memberUse(HANDLE[x[i]], y[i]); };
	const constant = (i) => { if (tag[i] === 7) classUse("C", i); else handleUse(i); };
	const code = (at) => {
		const len = b.readUInt32BE(at + 4), c0 = at + 8;
		for (let pc = 0; pc < len;) {
			const q = c0 + pc, op = b[q];
			if (USE[op]) memberUse(USE[op], b.readUInt16BE(q + 1));
			else if (op === 0xbb) classUse("N", b.readUInt16BE(q + 1));
			else if (op === 0xbd || op === 0xc0 || op === 0xc1 || op === 0xc5) classUse("C", b.readUInt16BE(q + 1));
			else if (op === 0x12) constant(b[q + 1]);
			else if (op === 0x13) constant(b.readUInt16BE(q + 1));
			if (op === 0xaa) { const t = (pc + 4) & ~3; pc = t + 12 + (b.readInt32BE(c0 + t + 8) - b.readInt32BE(c0 + t + 4) + 1) * 4; }
			else if (op === 0xab) { const t = (pc + 4) & ~3; pc = t + 8 + b.readInt32BE(c0 + t + 4) * 8; }
			else if (op === 0xc4) pc += b[q + 1] === 0x84 ? 6 : 4;
			else pc += LENGTH[op];
		}
		const t = c0 + len;
		for (let k = 0, c = b.readUInt16BE(t); k < c; k++) { const i = b.readUInt16BE(t + 8 + k * 8); if (i) classUse("C", i); }
	};
	for (let c = b.readUInt16BE(p), k = 0; k < c; k++) { const i = cls(b.readUInt16BE(p + 2 + k * 2)); if (i) out.interfaces.push(i); }
	p += 2 + 2 * b.readUInt16BE(p);
	if (use) for (const s of [out.superName, ...out.interfaces]) if (s) use("X", s, null, null, null);
	const attributes = (f) => {
		let c = b.readUInt16BE(p);
		for (p += 2; c > 0; c--) { const len = b.readUInt32BE(p + 2); if (f) f(text[b.readUInt16BE(p)], p + 6); p += 6 + len; }
	};
	for (const what of ["fields", "methods"]) {
		const rows = members ? (out[what] = new Map()) : null;
		let c = b.readUInt16BE(p);
		for (p += 2; c > 0; c--) {
			inside = text[b.readUInt16BE(p + 2)] + " " + text[b.readUInt16BE(p + 4)];
			if (rows) rows.set(inside, b.readUInt16BE(p));
			p += 6;
			attributes(use && what === "methods" ? (a, at) => { if (a === "Code") code(at); } : null);
		}
	}
	inside = null;
	if (use) attributes((a, at) => {
		if (a !== "BootstrapMethods") return;
		for (let c = b.readUInt16BE(at), q = at + 2; c > 0; c--) {
			handleUse(b.readUInt16BE(q));
			const k = b.readUInt16BE(q + 2);
			for (let j = 0; j < k; j++) handleUse(b.readUInt16BE(q + 4 + j * 2));
			q += 4 + k * 2;
		}
	});
	return out;
}

// ---------------------------------------------------------------- the real libraries
function jarsUnder(dir) {
	const out = [];
	for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
		const f = path.join(dir, e.name);
		if (e.isDirectory()) out.push(...jarsUnder(f));
		else if (e.name.endsWith(".jar") && !/-natives-/.test(e.name)) out.push(f);
	}
	return out;
}
/** Class files of the library jars and, for what library classes inherit from there, of the JDK's signature file. */
export class RealLibraries {
	constructor(dirs, jdk) {
		this.files = new Map();
		this.parsed = new Map();
		this.jars = 0;
		const add = (z) => {
			this.jars++;
			for (const n of z.entries.keys()) {
				if (n.endsWith(".class") && !n.startsWith("META-INF/") && !this.files.has(n.slice(0, -6))) this.files.set(n.slice(0, -6), [z, n]);
				// Fabric Loader carries MixinExtras inside.
				else if (/^META-INF\/jars\/[^/]+\.jar$/.test(n)) add(readZip(z.read(n)));
			}
		};
		for (const d of dirs) for (const f of jarsUnder(d)) if (!/^\d[\d.]*\.jar$/.test(path.basename(f))) add(readZip(fs.readFileSync(f)));
		const sym = jdk && path.join(jdk, "lib/ct.sym");
		if (sym && fs.existsSync(sym)) {
			const z = readZip(fs.readFileSync(sym)), newest = [...z.entries.keys()].reduce((m, n) => { const c = n.slice(0, n.indexOf("/")).slice(-1); return c > m ? c : m; }, "9");
			for (const n of z.entries.keys()) {
				const p = n.split("/");
				if (n.endsWith(".sig") && p[0].includes(newest)) this.files.set(p.slice(2).join("/").slice(0, -4), [z, n]);
			}
		}
		this.hasJdk = this.files.has("java/lang/Object");
	}
	bytes(name) { const f = this.files.get(name); return f ? f[0].read(f[1]) : null; }
	get(name) {
		let c = this.parsed.get(name);
		if (c === undefined) { const b = this.bytes(name); this.parsed.set(name, c = b ? readClass(b, null, true) : null); }
		return c;
	}
	/** A member as the JVM finds it from this class: [access flags, class that declares it], null if there is none, undefined if
	    a class above is not here. */
	member(owner, name, desc, field) {
		const seen = new Set(), todo = [owner];
		let unknown = false;
		while (todo.length) {
			const n = todo.shift();
			if (!n || seen.has(n)) continue;
			seen.add(n);
			const c = this.get(n);
			if (!c) { unknown = true; continue; }
			const a = (field ? c.fields : c.methods).get(name + " " + desc);
			if (a !== undefined) return [a, n];
			if (name === "<init>") break;
			todo.push(c.superName, ...c.interfaces, ...((c.access & 0x200) !== 0 ? ["java/lang/Object"] : []));
		}
		return unknown ? undefined : null;
	}
}

// ---------------------------------------------------------------- the port's own Java stand-ins, as the engine's table has them
/** Rules of engine.txt: whether the engine has entries for a class. */
function tableRules(text) {
	const rules = text.split(/\r?\n/).map((l) => l.trim().split(/\s+/)).filter((p) => ["table", "skip", "keep"].includes(p[0]));
	const fits = (r, n) => (r.endsWith("/") ? n.startsWith(r) : r.endsWith("*") ? n.startsWith(r.slice(0, -1)) : n === r || n.startsWith(r + "$"));
	return (n) => rules.some((r) => r[0] === "table" && fits(r[1], n)) && (!rules.some((r) => r[0] === "skip" && fits(r[1], n)) || rules.some((r) => r[0] === "keep" && fits(r[1], n)));
}
const PRIMITIVE = { void: "V", boolean: "Z", byte: "B", char: "C", short: "S", int: "I", long: "J", float: "F", double: "D" };
const JAVA_LANG = "AutoCloseable Boolean Byte CharSequence Character Class Comparable Deprecated Double Enum Exception Float Integer Iterable Long Math Number Object Override Process Record Runnable RuntimeException Short String StringBuilder Thread Throwable Void".split(" ");
/** Classes, methods and fields a Java file declares, with descriptors. Enough Java for the port's stand-ins. */
export function javaSignatures(source, exists) {
	// Texts and comments first: nothing in them counts.
	const src = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'/g, (m) => (m[0] === '"' ? '""' : m[0] === "'" ? "0" : " "));
	const pack = /\bpackage\s+([\w.]+)\s*;/.exec(src)[1].replace(/\./g, "/") + "/", imports = new Map(), wild = [pack];
	for (const m of src.matchAll(/\bimport\s+(static\s+)?([\w.]+)(\.\*)?\s*;/g)) {
		const parts = m[2].split("."), at = parts.findIndex((p) => /^[A-Z]/.test(p));
		const full = at < 0 ? m[2].replace(/\./g, "/") : parts.slice(0, at + 1).join("/") + parts.slice(at + 1).map((p) => "$" + p).join("");
		if (m[3]) { if (!m[1]) wild.push(full + "/"); } else if (!m[1]) imports.set(parts.at(-1), full);
	}
	const classes = [];
	const tokens = src.match(/[A-Za-z_$][\w$]*|->|\.\.\.|[0-9][\w.]*|\S/g);
	const nested = new Map();
	let t = tokens.findIndex((v, i) => /^(class|interface|enum|record)$/.test(v) && /^[A-Z]/.test(tokens[i + 1] || ""));
	while (t > 0 && /^(public|final|abstract|static|sealed|non|-)$/.test(tokens[t - 1])) t--;
	const skip = (open, close) => { let d = 0; do { if (tokens[t] === open) d++; else if (tokens[t] === close) d--; t++; } while (d > 0 && t < tokens.length); };
	const annotation = () => { while (tokens[t] === "@" && tokens[t + 1] !== "interface") { t += 2; while (tokens[t] === ".") t += 2; if (tokens[t] === "(") skip("(", ")"); } };
	function type(scope, vars) {
		annotation();
		let name = tokens[t++], dims = 0;
		while (tokens[t] === "." && /^[A-Za-z_]/.test(tokens[t + 1])) { name += "." + tokens[t + 1]; t += 2; }
		if (tokens[t] === "<") skip("<", ">");
		while (tokens[t] === "." && /^[A-Za-z_]/.test(tokens[t + 1])) { name += "." + tokens[t + 1]; t += 2; if (tokens[t] === "<") skip("<", ">"); }
		while (tokens[t] === "[" || tokens[t] === "...") { dims++; t += tokens[t] === "[" ? 2 : 1; }
		return "[".repeat(dims) + (PRIMITIVE[name] || "L" + resolve(name, scope, vars) + ";");
	}
	function resolve(name, scope, vars) {
		if (vars.has(name)) return vars.get(name);
		const p = name.split("."), head = p[0], rest = p.slice(1).map((s) => "$" + s).join("");
		if (/^[a-z]/.test(head)) { const at = p.findIndex((s) => /^[A-Z]/.test(s)); return p.slice(0, at + 1).join("/") + p.slice(at + 1).map((s) => "$" + s).join(""); }
		for (let s = scope; s; s = s.includes("$") ? s.slice(0, s.lastIndexOf("$")) : "") { if (nested.has(s + "$" + head)) return s + "$" + head + rest; if (s.endsWith("/" + head) || s.endsWith("$" + head)) return s + rest; }
		if (imports.has(head)) return imports.get(head) + rest;
		for (const w of wild) if (exists(w + head)) return w + head + rest;
		return (JAVA_LANG.includes(head) ? "java/lang/" : pack) + head + rest;
	}
	/** <T extends A & B, U>: the first bound is what the descriptor has. */
	function typeVars(scope, vars) {
		const out = new Map(vars);
		if (tokens[t] !== "<") return out;
		const from = t;
		skip("<", ">");
		const to = t;
		for (let i = from + 1, d = 0; i < to - 1; i++) {
			if (tokens[i] === "<") d++;
			else if (tokens[i] === ">") d--;
			else if (d === 0 && (i === from + 1 || tokens[i - 1] === ",")) {
				if (tokens[i + 1] === "extends") { t = i + 2; out.set(tokens[i], type(scope, out).slice(1, -1)); } else out.set(tokens[i], "java/lang/Object");
			}
		}
		t = to;
		return out;
	}
	const FLAGS = { public: 1, private: 2, protected: 4, static: 8, final: 16, synchronized: 32, native: 0x100, abstract: 0x400 };
	function modifiers() {
		let a = 0;
		for (;;) {
			annotation();
			if (FLAGS[tokens[t]] !== undefined || ["default", "sealed", "transient", "volatile", "strictfp"].includes(tokens[t])) a |= FLAGS[tokens[t++]] || 0;
			else if (tokens[t] === "non" && tokens[t + 1] === "-") t += 3;
			else return a;
		}
	}
	/** Every class of the file first: a name may be used above its declaration. */
	function names() {
		const stack = [];
		let d = 0;
		for (let i = t; i < tokens.length; i++) {
			if (/^(class|interface|enum|record)$/.test(tokens[i]) && /^[A-Z]/.test(tokens[i + 1] || "") && tokens[i - 1] !== ".") {
				const n = (stack.length ? stack.at(-1)[0] + "$" : pack) + tokens[i + 1];
				nested.set(n, true);
				while (i < tokens.length && tokens[i] !== "{") i++;
				stack.push([n, d++]);
			} else if (tokens[i] === "{") d++;
			else if (tokens[i] === "}") { d--; if (stack.length && stack.at(-1)[1] === d) stack.pop(); }
		}
	}
	function declaration(outer, access, outerVars) {
		const kind = tokens[t++] === "@" ? (t++, "interface") : tokens[t - 1], name = (outer ? outer + "$" : pack) + tokens[t++];
		const itf = kind === "interface", vars = typeVars(name, outerVars);
		const c = { name, superName: kind === "enum" ? "java/lang/Enum" : kind === "record" ? "java/lang/Record" : "java/lang/Object", interfaces: [],
			access: access | (itf ? 0x600 : 0x20) | (kind === "enum" ? 0x4000 : 0), methods: [], fields: [] };
		classes.push(c);
		if (kind === "record") {
			const ds = parameters(name, vars, (n, d) => { c.fields.push([n, d, 0x12]); c.methods.push([n, "()" + d, 1]); });
			c.methods.push(["<init>", "(" + ds.join("") + ")V", 1]);
		}
		while (tokens[t] !== "{") {
			const w = tokens[t++];
			if (w === "permits") { while (tokens[t] !== "{") t++; break; }
			do { const s = type(name, vars).slice(1, -1); if (w === "extends" && !itf) c.superName = s; else c.interfaces.push(s); } while (tokens[t] === "," && ++t);
		}
		t++;
		if (kind === "enum") {
			c.methods.push(["values", "()[L" + name + ";", 9], ["valueOf", "(Ljava/lang/String;)L" + name + ";", 9]);
			while (tokens[t] !== ";" && tokens[t] !== "}") {
				annotation();
				if (/^[A-Za-z_]/.test(tokens[t])) c.fields.push([tokens[t], "L" + name + ";", 0x4019]);
				t++;
				if (tokens[t] === "(") skip("(", ")");
				if (tokens[t] === "{") skip("{", "}");
				if (tokens[t] === ",") t++;
			}
			if (tokens[t] === ";") t++;
		}
		const simple = name.slice(Math.max(name.lastIndexOf("/"), name.lastIndexOf("$")) + 1);
		while (tokens[t] !== "}") {
			if (tokens[t] === ";") { t++; continue; }
			let a = modifiers();
			if (tokens[t] === "{") { skip("{", "}"); continue; }
			if (/^(class|interface|enum|record|@)$/.test(tokens[t]) && (tokens[t] === "@" || /^[A-Z]/.test(tokens[t + 1]))) { declaration(name, a | (itf || tokens[t] !== "class" ? 8 : 0), vars); continue; }
			const isDefault = tokens[t - 1] === "default", mine = typeVars(name, vars);
			if (tokens[t] === simple && (tokens[t + 1] === "(" || tokens[t + 1] === "{")) {
				t++;
				if (tokens[t] === "(") c.methods.push(["<init>", "(" + parameters(name, mine).join("") + ")V", a]);
				while (tokens[t] !== "{") t++;
				skip("{", "}");
				continue;
			}
			const d = type(name, mine), n = tokens[t++];
			if (tokens[t] === "(") {
				const ps = parameters(name, mine);
				while (tokens[t] !== "{" && tokens[t] !== ";") t++;
				if (itf) a |= 1 | (tokens[t] === ";" && !isDefault && (a & 8) === 0 ? 0x400 : 0);
				c.methods.push([n, "(" + ps.join("") + ")" + d, a]);
				if (tokens[t] === "{") skip("{", "}");
				continue;
			}
			if (itf) a |= 0x19;
			for (let f = n; ;) {
				let more = "";
				while (tokens[t] === "[") { more += "["; t += 2; }
				c.fields.push([f, more + d, a]);
				for (let deep = 0; deep > 0 || (tokens[t] !== "," && tokens[t] !== ";"); t++) { if ("({[".includes(tokens[t])) deep++; else if (")}]".includes(tokens[t])) deep--; }
				if (tokens[t++] === ";") break;
				f = tokens[t++];
			}
		}
		t++;
		if ((c.access & 0x200) === 0 && !c.methods.some((m) => m[0] === "<init>")) c.methods.push(["<init>", "()V", c.access & 7]);
	}
	function parameters(scope, vars, each) {
		const out = [];
		for (t++; tokens[t] !== ")";) { modifiers(); const d = type(scope, vars), n = tokens[t++]; out.push(d); if (each) each(n, d); if (tokens[t] === ",") t++; }
		t++;
		return out;
	}
	names();
	while (t < tokens.length) { const a = modifiers(); if (t < tokens.length) declaration(null, a, new Map()); }
	return classes;
}
/** A table like engine-table.json for the library classes: from the port's own sources where it has any, else from the class
    files of the library, which the port compiles as they are. */
export function portTable(real, target = path.join(REPO, "target_teavm_263")) {
	const has = tableRules(["engine.txt", "fastutil.txt"].map((f) => fs.readFileSync(path.join(HERE, f), "utf8")).join("\n"));
	const roots = [path.join(target, "vendor/lwjgl"), path.join(target, "src/main/java")], files = new Map();
	const walk = (root, rel) => {
		for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
			const r = rel + e.name;
			if (e.isDirectory()) walk(root, r + "/");
			else if (r.endsWith(".java") && libraryOf(r) && !files.has(r.slice(0, -5))) files.set(r.slice(0, -5), path.join(root, r));
		}
	};
	const own = ["org/lwjgl/", "io/netty/", "com/mojang/jtracy/", "org/slf4j/"];
	for (const r of roots) for (const top of own) if (fs.existsSync(path.join(r, top))) walk(r, top);
	const strings = [], at = new Map(), no = (s) => { let i = at.get(s); if (i === undefined) { at.set(s, i = strings.length); strings.push(s); } return i; };
	const rows = [];
	for (const [name, file] of files) {
		if (!has(name)) continue;
		for (const c of javaSignatures(fs.readFileSync(file, "utf8"), (n) => files.has(n))) {
			rows.push([no(c.name), no(c.superName), c.access, 0, c.interfaces.map(no), c.methods.flatMap(([n, d, a]) => [no(n), no(d), a, 1]), c.fields.flatMap(([n, d, a]) => [no(n), no(d), a, 3])]);
		}
	}
	const split = (m, bits) => [...m].flatMap(([k, a]) => { const [n, d] = k.split(" "); return n === "<clinit>" ? [] : [no(n), no(d), a, bits]; });
	for (const n of real ? real.files.keys() : []) {
		if (!libraryOf(n) || !has(n) || own.some((p) => n.startsWith(p)) || /(module|package)-info$/.test(n)) continue;
		const c = real.get(n);
		rows.push([no(n), no(c.superName), c.access, 0, c.interfaces.map(no), split(c.methods, 1), split(c.fields, 3)]);
	}
	return { chunk: 256, allocs: [], strings, classes: rows };
}

// ---------------------------------------------------------------- asking the runtime
/** What the engine's class pack has the files of, next to the classes of the table (engine_pack.py). */
const PACKED = ["com/google/common/", "com/google/thirdparty/", "com/google/gson/", "org/apache/commons/lang3/", "org/apache/commons/io/", "org/apache/commons/codec/",
	"org/apache/commons/compress/", "com/mojang/util/", "com/mojang/brigadier/", "joptsimple/", "com/mojang/serialization/", "com/mojang/datafixers/", "it/unimi/dsi/fastutil/", "org/joml/"];
/** Libraries that run from their own class files next to the engine (mixin_pack.py). */
const GENUINE = ["org/spongepowered/", "com/llamalad7/mixinextras/", "org/objectweb/asm/"];

/** Libraries of which the runtime has parts: what runs from their class files may end in native code or a missing class. */
const PARTIAL = new Set(["LWJGL", "JNA", "OSHI", "Netty", "Log4j", "SLF4J", "Authlib", "Narrator", "Mojang utilities", "Tracy", "Sound and compression"]);
const quiet = { log() {}, info() {}, debug() {}, warn() {}, error() {} };

/** The engine's runtime without its Wasm: nothing is called, so an engine whose every function gives nothing will do. */
function engineSandbox(real, packs) {
	const ctx = vm.createContext({ console: quiet, TextEncoder, TextDecoder, URL, URLSearchParams, performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, atob, btoa, crypto: globalThis.crypto });
	ctx.self = ctx.window = ctx;
	// With a voice relay the voice mods run.
	ctx.WebcraftUdp = { available: () => true };
	for (const f of ["openal", "jvm-translator", "jvm-bridge"]) vm.runInContext(fs.readFileSync(path.join(JS, `minecraft-web-${f}.js`), "utf8"), ctx, { filename: f + ".js" });
	let table;
	if (packs) {
		const b = fs.readFileSync(path.join(packs, "engine-classes.zip"));
		ctx.given = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
		ctx.__minecraftMcClassPack = vm.runInContext("new Uint8Array(given)", ctx);
		delete ctx.given;
		table = JSON.parse(fs.readFileSync(path.join(packs, "engine-table.json"), "utf8"));
	}
	const T = ctx.EaglerJvmTranslator;
	let rt;
	if (packs) rt = T.engineMods({ side: "client", jars: [], table }).runtime;
	else {
		ctx.__minecraftEngineMode = { table: portTable(real), ported: {}, log() {}, classBytes: (n) => (PACKED.some((p) => n.startsWith(p)) ? real.bytes(n) : null) };
		rt = T.getSharedRuntime();
	}
	const made = new Map(), none = ["x_fsMount", "x_initializeClass", "teavm.javaException"];
	try { rt._engine.attach(new Proxy({}, { get: (_t, k) => { if (none.includes(k)) return undefined; if (!made.has(k)) made.set(k, () => ({})); return made.get(k); } })); } catch { /* only the thread of a real engine is missing */ }
	return { ctx, T, rt, run: (fn) => fn() };
}
async function simpleSandbox() {
	const H = await import(pathToFileURL(path.join(REPO, "scripts/mod_parity_harness.mjs")).href), sb = H.createClientSandbox();
	return { ctx: sb.g, T: sb.T, rt: sb.T.getSharedRuntime(), run: (fn) => H.runIn(sb, fn, 120000) };
}

/** A runtime and how it answers for a name: null if it has it, else what is missing. */
export async function runtime(mode, real, packs) {
	const engine = mode === "engine", box = engine ? engineSandbox(real, packs) : await simpleSandbox(), { rt } = box;
	const mixins = engine && packs ? readZip(fs.readFileSync(path.join(packs, "mixin-classes.zip"))).entries : null;
	const classes = new Map(), answers = new Map();
	const cls = (n) => {
		let c = classes.get(n);
		if (c === undefined) { try { c = rt._resolveClassNoInit(n); } catch { c = null; } classes.set(n, c && !c.isStub ? c : (c = null)); }
		return c;
	};
	const look = (c, name, desc, virtual) => {
		let hit = null;
		try {
			const r = rt.resolveMemberAliasInHierarchy(c.name, name, desc);
			hit = name === "<init>" ? rt._getCompiledOrNativeMethod(c, name, desc, null, null)
				: rt._lookupMethodHierarchy(c, r, desc, virtual) || (r !== name ? rt._lookupMethodHierarchy(c, name, desc, virtual) : null)
				|| (virtual ? rt._shadowInstanceMethod(c, r, desc) : rt._shadowStaticMethod(c, r, desc));
		} catch { return null; }
		return hit && !(hit.owner && hit.owner.isStub) && !(hit.fn && hit.fn.name === "trackedStubInvoker") ? hit : null;
	};
	// Calls go to the object's own class, and what the runtime hands out is often a class below the one named.
	let below = null;
	const belowOf = (owner) => {
		if (!below) {
			below = new Map();
			for (const n of [...rt.nativeClasses.keys()]) {
				const seen = new Set(), todo = [n];
				while (todo.length) {
					const k = todo.pop();
					if (!k || seen.has(k)) continue;
					seen.add(k);
					const c = cls(k);
					if (k !== n) { if (!below.has(k)) below.set(k, []); below.get(k).push(n); }
					if (c) todo.push(c.superName, ...(c.interfaces || []));
				}
			}
		}
		return below.get(owner) || [];
	};
	const field = (c, name) => {
		for (let k = c, d = 0; k && d < 64; d++, k = k.superName ? rt._resolveClassNoInit(k.superName) : null) {
			if ((k.instanceFieldDefs || []).some((f) => f.name === name)) return true;
			if (k.fields && name in k.fields || k.fieldDescriptors && name in k.fieldDescriptors) return true;
		}
		return false;
	};
	// What the methods of a library's class file use. It is the same file the runtime has.
	const files = new Map(), bodies = new Map();
	const bodyOf = (owner) => {
		let f = files.get(owner);
		if (f === undefined) {
			const b = real.bytes(owner), uses = new Map();
			f = b ? readClass(b, (kind, o, n, d, inside) => { if (inside && libraryOf(o)) { if (!uses.has(inside)) uses.set(inside, []); uses.get(inside).push([kind, o, n, d]); } }, true) : null;
			if (f) f.uses = uses;
			files.set(owner, f);
		}
		return f;
	};
	/** What stops a method that runs from the library's class file, or null. */
	const stops = (owner, name, desc) => {
		const k = owner + "." + name + desc;
		if (bodies.has(k)) return bodies.get(k);
		bodies.set(k, null);
		const f = bodyOf(owner), key = name + " " + desc;
		if (!f || !f.methods.has(key)) return null;
		let why = (f.methods.get(key) & 0x100) !== 0 ? "native code" : null;
		for (const [kind, o, n, d] of why ? [] : f.uses.get(key) || []) {
			// Casts and class tests of something missing do no harm.
			if (kind === "C") continue;
			const found = n === null ? null : real.member(o, n, d, d[0] !== "("), m = ask(o, n, d, found ? (found[0] & 8) !== 0 : /[Ss]/.test(kind), !!found && (found[0] & 0x400) !== 0);
			if (m) { why = m === "native code" || m.startsWith("needs ") ? m : "needs " + o.slice(o.lastIndexOf("/") + 1) + (m === "class" || n === null ? "" : "." + n); break; }
		}
		bodies.set(k, why);
		return why;
	};
	const ask = (owner, name, desc, isStatic, isAbstract) => {
		if (engine && GENUINE.some((p) => owner.startsWith(p))) return (mixins ? mixins.has(owner + ".class") : real.get(owner)) ? null : "class";
		const c = cls(owner);
		if (!c) return "class";
		if (name === null) return null;
		if (desc[0] !== "(") return (isStatic ? !!rt._resolveStaticFieldOwner(owner, name, desc) : field(c, name)) ? null : "field";
		const hit = look(c, name, desc, name === "<init>" || !isStatic);
		if (hit && !hit.isAbstract) {
			const body = hit.owner && !hit.owner.isNative && hit.fn && !hit.fn.__engine && hit.fn.__methodDef ? hit.owner.name : null;
			return body && PARTIAL.has(libraryOf(body)) ? stops(body, name, desc) || (isStatic && hit.owner._eng === undefined ? stops(body, "<clinit>", "()V") : null) : null;
		}
		if (name === "<init>") return c.isNative && (c.ctor || desc === "()V") ? null : "constructor";
		if (isStatic) return "method";
		// The engine answers for its own objects what its table lists.
		if (c._eng !== undefined) for (const todo = [owner], seen = new Set(); todo.length;) {
			const n = todo.pop(), k = n && !seen.has(n) ? cls(n) : null;
			seen.add(n);
			if (!k) continue;
			if (k._eng !== undefined ? rt._engine.keysOf(k._eng).has(name + desc) : /^java/.test(n) && look(k, name, desc, true)) return null;
			todo.push(k.superName, ...(k.interfaces || []));
		}
		for (const b of belowOf(owner)) { const k = cls(b), h = k && look(k, name, desc, true); if (h && !h.isAbstract) return null; }
		// An abstract method is there when the class file is: mods implement it, or get objects that do.
		if (isAbstract && c._eng === undefined && !c.isNative) return null;
		return isAbstract ? "abstract method" : "method";
	};
	return {
		rt, api: box.T,
		missing(owner, name, desc, isStatic, isAbstract) {
			const k = owner + "\0" + name + "\0" + desc;
			let a = answers.get(k);
			if (a === undefined) answers.set(k, a = box.run(() => ask(owner, name, desc, isStatic, isAbstract)));
			return a;
		},
		/** Whether a stand-in takes the place of the class a mod brings itself. */
		shadows(name) { const c = rt.nativeClasses.get(name); return !!c && !c.fallbackOnly; },
	};
}

// ---------------------------------------------------------------- the corpus
/** Nested jars the runtime of simple mode does not read, because it has the library itself. */
function skippedJars() {
	const src = fs.readFileSync(path.join(JS, "minecraft-web-jvm-translator.js"), "utf8");
	const m = /const SKIP_JIJ_PATTERNS=\/(.+?)\/i;/.exec(src);
	return new RegExp(m[1], "i");
}
/** What one jar names of the libraries and which library classes it brings. why(id, names): a reason why it never runs, or "".
    As in the loader, native code in a nested jar counts for the mod that brings it, unless that one is known to do without. */
export function scanJar(bytes, skip, refs, why) {
	const out = { defined: new Set(), skipped: new Set(), uses: new Set(), never: "" };
	let top = "";
	const jar = (u8, depth, skipped) => {
		let z;
		try { z = readZip(u8); } catch { return; }
		if (why && !out.never) {
			const json = z.read("fabric.mod.json"), names = [...z.entries.keys()];
			let id = "";
			try { id = JSON.parse(json).id || ""; } catch { id = (/"id"\s*:\s*"([^"]+)"/.exec(json || "") || ["", ""])[1]; }
			if (depth === 0) top = id;
			out.never = why(top, names);
			if (!out.never && depth > 0 && id && why(id, names)) return;
		}
		for (const name of z.entries.keys()) {
			if (name.endsWith(".class") && !/^META-INF\/|module-info|package-info/.test(name)) {
				let b;
				try { b = z.read(name); } catch { continue; }
				const c = readClass(b, (kind, owner, member, desc) => {
					if (libraryOf(owner) === null) return;
					const k = member === null ? owner : owner + " " + member + " " + desc;
					let r = refs.get(k);
					if (r === undefined) refs.set(k, r = { no: refs.size, owner, member, desc, kinds: new Set() });
					r.kinds.add(kind);
					out.uses.add(r);
				}, false);
				if (c && c.name && libraryOf(c.name)) (skipped ? out.skipped : out.defined).add(c.name);
			} else if (depth < 4 && /^META-INF\/(jars|jarjar)\/.+\.jar$/.test(name)) {
				try { jar(z.read(name), depth + 1, skipped || skip.test(name.slice(name.lastIndexOf("/") + 1))); } catch { /* not readable here either */ }
			}
		}
	};
	jar(bytes, 0, false);
	return out;
}

/** Puts the references of the corpus, the real libraries and the runtimes together. */
export function collect({ targets, jars, real, modes }) {
	const count = new Map(), shadowed = new Map();
	for (const t of targets) {
		const mine = t.items.map((i) => jars.get(i.sha1));
		if (mine.at(-1).never) continue;
		const brings = (n) => mine.some((j) => j.defined.has(n)), nested = (n) => mine.some((j) => j.skipped.has(n));
		for (let k = 0; k < mine.length; k++) {
			if (mine[k].never) continue;
			for (const r of mine[k].uses) {
				if (brings(r.owner)) { if (modes.engine.shadows(r.owner)) { if (!shadowed.has(r.owner)) shadowed.set(r.owner, new Set()); shadowed.get(r.owner).add(t.slug); } continue; }
				let c = count.get(r);
				if (!c) count.set(r, c = { owners: new Set(), targets: new Set(), nested: false });
				c.targets.add(t.slug);
				c.owners.add(t.items[k].slug || t.slug);
				if (nested(r.owner)) c.nested = true;
			}
		}
	}
	const gaps = [], unreal = [];
	let total = 0;
	for (const [r, c] of count) {
		total++;
		const there = real.get(r.owner), found = there && (r.member === null ? [0, r.owner] : real.member(r.owner, r.member, r.desc, r.desc[0] !== "("));
		const access = found ? found[0] : 0, kinds = [...r.kinds].sort().join(""), isStatic = found ? (access & 8) !== 0 : /[Ss]/.test(kinds);
		const row = { library: libraryOf(r.owner), owner: r.owner, member: r.member, desc: r.desc, kinds, targets: [...c.targets], mods: [...c.owners].sort(), simple: null, engine: null };
		if (c.nested) row.nested = true;
		for (const m of ["engine", "simple"]) if (modes[m]) row[m] = modes[m].missing(r.owner, r.member, r.desc, isStatic, (access & 0x400) !== 0);
		if (found === null) { unreal.push(row); continue; }
		// What a library interface only inherits from the JDK: the abstract ones are the receiver's, the others the JDK's own gaps.
		if (found && /^javax?\//.test(found[1]) && r.owner !== found[1]) {
			if ((access & 0x400) !== 0) for (const m of ["simple", "engine"]) if (row[m] && row[m] !== "class") row[m] = null;
			row.inherited = found[1];
		}
		if (row.simple || row.engine) gaps.push(row);
	}
	// Classes the game does not have at all, with everything named of them.
	const classes = new Map();
	for (const g of gaps) {
		if (g.engine !== "class") continue;
		let c = classes.get(g.owner);
		if (!c) classes.set(g.owner, c = { owner: g.owner, library: g.library, simple: g.simple, targets: new Set(), mods: new Set(), members: [] });
		for (const t of g.targets) c.targets.add(t);
		for (const m of g.mods) c.mods.add(m);
		if (g.member !== null) c.members.push([g.targets.length, g.member + (g.desc[0] === "(" ? "" : " : ") + g.desc]);
	}
	const order = (a, b) => b.targets - a.targets || b.mods.length - a.mods.length || (a.owner + a.member + a.desc < b.owner + b.member + b.desc ? -1 : 1);
	for (const g of [...gaps, ...unreal]) g.targets = g.targets.length;
	const missing = [...classes.values()].map((c) => ({ ...c, targets: c.targets.size, mods: [...c.mods].sort(), members: c.members.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)).map((m) => m[1]) }));
	return { total, classes: missing.sort(order), gaps: gaps.sort(order), unreal: unreal.sort(order), shadowed: [...shadowed].map(([owner, s]) => ({ owner, targets: s.size, examples: [...s].slice(0, 5) })).sort((a, b) => b.targets - a.targets || (a.owner < b.owner ? -1 : 1)) };
}

const show = (r) => r.owner.replace(/\//g, ".") + (r.member === null ? "" : "." + r.member + (r.desc[0] === "(" ? r.desc : " : " + r.desc)) + (r.inherited ? " (of " + r.inherited.replace(/\//g, ".") + ")" : "");
const row = (r) => String(r.targets).padStart(4) + String(r.mods.length).padStart(5) + "  " + String(r.engine || "ok").padEnd(30) + " " + String(r.simple || "ok").padEnd(15) + " " + show(r) + "  [" + r.mods.slice(0, 5).join(", ") + (r.mods.length > 5 ? ", ..." : "") + "]";
/** The text table: most used first, missing classes before members of classes that are there. */
export function report(res, top) {
	const { classes, gaps, unreal, shadowed } = res, lines = [];
	const inEngine = gaps.filter((r) => r.engine), members = inEngine.filter((r) => r.engine !== "class");
	const only = gaps.filter((r) => !r.engine);
	lines.push(`${res.total} names of libraries in the corpus; ${inEngine.length} without an implementation in engine mode, ${gaps.filter((r) => r.simple).length} in simple mode; ${unreal.length} that the real libraries do not have either`);
	const per = new Map();
	for (const r of gaps) { const p = per.get(r.library) || per.set(r.library, [0, 0, 0]).get(r.library); if (r.engine) p[0]++; if (r.simple) p[1]++; }
	for (const r of unreal) { const p = per.get(r.library) || per.set(r.library, [0, 0, 0]).get(r.library); p[2]++; }
	lines.push("", "library                 engine simple  not in the library either");
	for (const [lib, p] of [...per].sort((a, b) => b[1][0] - a[1][0])) lines.push(lib.padEnd(22) + String(p[0]).padStart(8) + String(p[1]).padStart(7) + String(p[2]).padStart(8));
	const head = "mods jars  engine mode                    simple mode     reference  [jars that name it]";
	const part = (title, rows) => { lines.push("", `== ${title} (${rows.length})`, head, ...rows.slice(0, top).map(row)); if (rows.length > top) lines.push(`     ... ${rows.length - top} more in the JSON file`); };
	lines.push("", `== Classes that are missing in the game (${classes.length})`, "mods jars  class  [jars that name it]  members named");
	for (const c of classes.slice(0, top)) {
		lines.push(String(c.targets).padStart(4) + String(c.mods.length).padStart(5) + "  " + c.owner.replace(/\//g, ".") + "  [" + c.mods.slice(0, 6).join(", ") + (c.mods.length > 6 ? ", ..." : "") + "]  " +
			[...new Set(c.members.map((m) => m.replace(/\(.*/, "()").replace(/ : .*/, "")))].slice(0, 8).join(" ") + (c.members.length > 8 ? ` and ${c.members.length - 8} more` : ""));
	}
	part("Members missing from classes that are there", members);
	part("Missing only in simple mode (the quick harness)", only);
	part("Names the real library does not have: these fail on a desktop too", unreal);
	lines.push("", `== Classes mods bring themselves but a stand-in replaces (${shadowed.length})`, ...shadowed.slice(0, top).map((s) => String(s.targets).padStart(4) + "  " + s.owner.replace(/\//g, ".") + "  [" + s.examples.join(", ") + "]"));
	return lines.join("\n") + "\n";
}

async function main() {
	const args = process.argv.slice(2), all = (n) => args.flatMap((a, i) => (a === n && args[i + 1] ? [args[i + 1]] : [])), one = (n, d) => all(n)[0] ?? d;
	const corpusDir = path.resolve(REPO, one("--corpus", "build/mod-corpus")), out = path.resolve(REPO, one("--out", "build/library-scan"));
	const dirs = all("--libraries").map((d) => path.resolve(d));
	if (!dirs.length) { console.error("Give the folders of the real library jars with --libraries"); process.exitCode = 2; return; }
	const only = new Set(one("--only", "").split(",").filter(Boolean)), lib = one("--library", "");
	const real = new RealLibraries(dirs, one("--jdk", process.env.JAVA_HOME));
	if (!real.hasJdk) console.error("No JDK signatures (--jdk): what library classes inherit from the JDK counts as unknown");
	const targets = Object.values(JSON.parse(fs.readFileSync(path.join(corpusDir, "corpus.json"), "utf8")).targets).filter((t) => t.items?.length && (!only.size || only.has(t.slug)));
	const packs = one("--packs", ""), skip = skippedJars(), refs = new Map(), jars = new Map(), start = Date.now();
	const modes = { engine: await runtime("engine", real, packs && path.resolve(packs)) };
	const { api } = modes.engine, why = (id, names) => (id && api.getImpossibleModReason(id)) || api.detectUnsupportedNativePayload(names, id);
	for (const t of targets) for (const i of t.items) {
		if (jars.has(i.sha1)) continue;
		jars.set(i.sha1, scanJar(fs.readFileSync(path.join(corpusDir, "jars", i.sha1 + ".jar")), skip, refs, why));
		if (jars.size % 100 === 0) console.error(`${jars.size} jars, ${refs.size} names, ${Math.round((Date.now() - start) / 1000)} s`);
	}
	if (lib) for (const j of jars.values()) for (const r of j.uses) if (libraryOf(r.owner) !== lib) j.uses.delete(r);
	if (!args.includes("--no-simple")) modes.simple = await runtime("simple", real);
	const res = collect({ targets, jars, real, modes });
	fs.mkdirSync(path.dirname(out), { recursive: true });
	const never = targets.flatMap((t) => { const j = jars.get(t.items.at(-1).sha1); return j.never ? [[t.slug, j.never]] : []; });
	fs.writeFileSync(out + ".json", JSON.stringify({ targets: targets.length, jars: jars.size, table: packs || "from the port's sources", never: Object.fromEntries(never), ...res }, null, 1));
	fs.writeFileSync(out + ".txt", report(res, Number(one("--top", "120"))));
	console.log(report(res, 0).split("\n\n== ")[0]);
	console.log(`\nNot counted: ${never.length} mods that never run in a browser (${never.map((n) => n[0]).join(", ")})`);
	console.log(`\n${out}.txt, ${out}.json (${Math.round((Date.now() - start) / 1000)} s, ${Math.round(process.memoryUsage().rss / 1e6)} MB)`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
