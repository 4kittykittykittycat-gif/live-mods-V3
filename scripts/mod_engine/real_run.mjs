// Starts mods on the REAL game classes without a linked game: the classes in the engine's class pack run translated to
// JavaScript, with real Mixins, the game's own Bootstrap and then the mods' entrypoints. What breaks here breaks for players.
// A pass is necessary, not sufficient: no rendering, no Wasm boundary, files in memory, and it is slow (a minute a mod).
//   node --stack-size=7200 scripts/mod_engine/real_run.mjs --packs build/mod-engine-packs --slugs appleskin --side client
//   node scripts/mod_engine/real_run.mjs --packs build/mod-engine-packs --ranks 1-25 --jobs 4 --out build/real
// The stack must fit --stack-size: ulimit -s 18000 (the second form sees to it).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"; import { join, resolve } from "node:path";
import { spawn } from "node:child_process"; import { fileURLToPath } from "node:url"; import vm from "node:vm"; import { loadData, packFiles } from "./data_load.mjs";

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; };
const repo = fileURLToPath(new URL("../../", import.meta.url));
const packs = resolve(opt("packs", join(repo, "build/mod-engine-packs"))), corpus = resolve(opt("corpus", join(repo, "build/mod-corpus")));
const js = resolve(opt("js", join(repo, "target_teavm_263/wasm-gc"))), side = opt("side", "client");
const targets = Object.values(JSON.parse(readFileSync(join(corpus, "corpus.json"), "utf8")).targets).filter((t) => t.items && t.items.length);

if (args.includes("--ranks")) await many(); else one();

async function many() {
	const [first, last] = opt("ranks").split("-").map(Number), out = resolve(opt("out", join(repo, "build/real"))), jobs = Number(opt("jobs", 2)), limit = Number(opt("timeout", 900));
	const only = opt("slugs") && new Set(opt("slugs").split(",")), sides = opt("sides", "client,server").split(",");
	mkdirSync(out, { recursive: true });
	const queue = []; for (const t of targets) if (t.rank >= first && t.rank <= last && (!only || only.has(t.slug))) for (const s of sides) queue.push([t, s]);
	const rows = [];
	await Promise.all(Array.from({ length: jobs }, async () => {
		for (let next; (next = queue.shift());) {
			const [t, s] = next, file = join(out, t.slug + "." + s + ".json"), began = Date.now();
			const argv = ["--stack-size=7200", "--max-old-space-size=3500", fileURLToPath(import.meta.url), "--packs", packs, "--corpus", corpus, "--js", js, "--slugs", t.slug, "--side", s, "--json", file];
			const code = await new Promise((ok) => {
				const p = spawn("bash", ["-c", 'ulimit -s 18000; exec "$@"', "bash", process.execPath, ...argv], { stdio: ["ignore", "pipe", "pipe"] });
				let text = ""; for (const o of [p.stdout, p.stderr]) o.on("data", (d) => { text = (text + d).slice(-4000); });
				const timer = setTimeout(() => p.kill("SIGKILL"), limit * 1000);
				p.on("exit", (c, signal) => { clearTimeout(timer); if (!existsSync(file)) writeFileSync(file, JSON.stringify({ slug: t.slug, side: s, ok: false, failed: [["process", signal ? "stopped after " + Math.round((Date.now() - began) / 1000) + " s" : "ended with " + c, text]] })); ok(c); });
			});
			const r = JSON.parse(readFileSync(file, "utf8")); rows.push(r);
			console.log(`${r.ok ? "PASS" : "FAIL"} ${t.rank} ${t.slug} ${s} ${Math.round((Date.now() - began) / 1000)}s ${r.ok ? "" : first1(r)}`.slice(0, 300) + (code ? " (exit " + code + ")" : ""));
		}
	}));
	rows.sort((a, b) => a.slug.localeCompare(b.slug) || a.side.localeCompare(b.side));
	writeFileSync(join(out, "summary.json"), JSON.stringify(rows.map((r) => ({ slug: r.slug, side: r.side, ok: r.ok, why: r.ok ? undefined : first1(r) })), null, 1));
	console.log(`${rows.filter((r) => r.ok).length} of ${rows.length} passed`);
}
function first1(r) {
	const f = r.failed && r.failed[0], m = r.mods && r.mods.find((x) => x.errors.length);
	if (r.refused && r.refused.length) return "refused: " + r.refused.map((x) => x.id + ": " + x.reason).join("; ");
	return String(f ? f[0] + ": " + f[1] : m ? m.id + ": " + m.errors[0] : r.problems && r.problems[0] || r.dropped && r.dropped[0] && "mixin " + JSON.stringify(r.dropped[0]) || "").replace(/\s+/g, " ");
}

function one() {
	const slugs = opt("slugs").split(","), items = new Map();
	for (const s of slugs) { const t = targets.find((x) => x.slug === s); if (!t) throw new Error("Not in the corpus: " + s); for (const it of t.items) items.set(it.sha1, it); }
	const quiet = /^\[mod:MappedRegistry\]|No data fixer registered|Skipped .*protected auth class|Soft-stubbing unknown class: io\/netty|weak map key|logErrors hook failed/, logs = [];
	const logger = {}; for (const k of ["log", "info", "debug", "warn", "error"]) logger[k] = (...a) => {
		if (k === "debug") return;
		const s = a.map((x) => x && x.stack ? x.stack : String(x)).join(" "); if (quiet.test(s)) return;
		if (logs.length < 4000) logs.push(k + ": " + s.slice(0, 3000)); if (args.includes("--verbose")) console.log("  | " + logs[logs.length - 1].slice(0, 400));
	};
	const ctx = vm.createContext({ console: logger, TextEncoder, TextDecoder, URL, URLSearchParams, performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, atob, btoa, crypto: globalThis.crypto });
	ctx.self = ctx.window = ctx;
	// A site with a voice relay (scripts/voice_relay.mjs): without one the voice mods are turned down before they start.
	ctx.WebcraftUdp = { available: () => true, open: () => { throw new Error("No relay here"); } };
	for (const f of ["minecraft-web-openal.js", "minecraft-web-jvm-translator.js", "minecraft-web-jvm-bridge.js"]) vm.runInContext(readFileSync(join(js, f), "utf8"), ctx, { filename: f });
	const local = (b) => { ctx.buffer = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); try { return vm.runInContext("new Uint8Array(buffer)", ctx); } finally { delete ctx.buffer; } };
	ctx.__minecraftMcClassPack = local(readFileSync(join(packs, "engine-classes.zip")));
	ctx.__minecraftMixinPack = local(readFileSync(join(packs, "mixin-classes.zip")));
	const jars = [...items.values()].map((it) => ({ filename: it.filename, bytes: local(readFileSync(join(corpus, "jars", it.sha1 + ".jar"))) }));
	// The page brings Fabric API itself when a mod counts on it without saying so.
	const api = targets.find((t) => t.slug === "fabric-api");
	if (api && ctx.EaglerJvmTranslator.engineLacksFabric(jars, { side })) for (const it of api.items) if (!items.has(it.sha1)) jars.push({ filename: it.filename, bytes: local(readFileSync(join(corpus, "jars", it.sha1 + ".jar"))) });
	const refused = ctx.EaglerJvmTranslator.planEngineMods(jars, { side }).filter((x) => x.status !== "active" && x.status !== "elsewhere").map((x) => ({ id: x.id, reason: x.reason, needs: x.needs }));
	// An empty call table: no game class is the linked game's, all of them come from the pack.
	const engine = ctx.EaglerJvmTranslator.engineMods({ side, jars, table: { chunk: 256, strings: [], allocs: [], sites: {}, captures: {}, constants: {}, classes: [] } });
	const exports = new Proxy({}, { get: (t, k) => typeof k === "string" && /^(t_|a_|x_|f_)/.test(k) ? () => null : undefined, has: () => true });
	try { engine.attach(exports); } catch { /* the main thread's object is the linked game's */ }
	const rt = engine.runtime, failed = [], began = performance.now(), times = {};
	rt.loopBudgetMs = 1e9; rt.stepLimit = 1e12; // a slow machine is no endless loop
	const show = (e) => { try { return e && e.__cls ? rt._formatThrowable(e) : String(e && e.stack || e); } catch { return String(e); } };
	const step = (name, f) => { const t = performance.now(); try { f(); } catch (e) { const s = show(e); failed.push([name, s.split("\n")[0].slice(0, 400), s.slice(0, 6000)]); } times[name] = Math.round(performance.now() - t); if (args.includes("--verbose")) console.log("## " + name + " " + times[name] + " ms" + (failed.length && failed[failed.length - 1][0] === name ? " FAILED " + failed[failed.length - 1][2] : "")); };
	step("load", () => engine.load());
	const l = rt._modLoader, mixins = l && l.mixins;
	step("version", () => rt.invokeStatic("net/minecraft/SharedConstants", "tryDetectVersion", "()V", []));
	step("bootstrap", () => rt.invokeStatic("net/minecraft/server/Bootstrap", "bootStrap", "()V", []));
	if (side === "client") step("client", () => client(rt));
	let entrypoints = 0;
	const ran = () => l.mods.reduce((n, m) => n + m.ran.length, 0);
	step("start", () => { const before = ran(); rt._engine.options.onStart(side === "server" ? 1 : 0); entrypoints = ran() - before; });
	// What a world loads before it exists: packs, tags, registries, loot tables, recipes, advancements.
	let data = null; const mark = logs.length;
	if (side === "server" && !failed.length) step("data", () => {
		data = loadData(rt, packFiles(readFileSync(join(packs, "engine-classes.zip"))));
		if (!data.ok) throw new Error("World data: " + data.error);
	});
	const dataErrors = logs.slice(mark).filter((s) => /^error/.test(s) || /Couldn't (parse|load)|Failed to (parse|load)|Parsing error/.test(s)).slice(0, 60);
	const r = { slug: slugs.join(","), side, entrypoints, data: data && { packs: data.packs, counts: Object.fromEntries(Object.entries(data.counts || {}).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([n]) => n !== "total" && n !== "minecraft"))]).filter(([, v]) => Object.keys(v).length)) }, dataErrors, times, ms: Math.round(performance.now() - began), failed, problems: (l && l.problems || []).map((x) => String(x).slice(0, 2000)).filter((x) => !/^Mixin: Folded side-effect-free callback/.test(x)), // that one is a note
		mods: (l && l.mods || []).map((m) => ({ id: m.id, errors: m.errors.map((e) => String(e).slice(0, 3000)) })), refused,
		mixins: mixins ? { targets: mixins.targets.size, applied: mixins.applied } : null, dropped: mixins ? JSON.parse(JSON.stringify(mixins.dropped)) : [] };
	r.ok = !!l && !refused.length && !failed.length && !r.problems.length && !r.dropped.length && r.mods.every((m) => !m.errors.length);
	r.logs = logs.filter((s) => r.ok ? /^(warn|error)/.test(s) : true).slice(-400);
	if (opt("json")) writeFileSync(opt("json"), JSON.stringify(r)); else console.log(JSON.stringify({ ...r, logs: r.logs.length, mods: r.mods.filter((m) => m.errors.length) }, null, 1));
	process.exit(0);
}

/** The client object as it is when mods start: in the middle of its constructor, right before the options exist. */
function client(rt) {
	const MC = "net/minecraft/client/Minecraft", FILE = "Ljava/io/File;", RM = "net/minecraft/server/packs/resources/ReloadableResourceManager", PT = "Lnet/minecraft/server/packs/PackType;";
	const mc = rt.newInstance(MC);
	rt.invokeSpecial(mc, "net/minecraft/util/thread/ReentrantBlockableEventLoop", "<init>", "(Ljava/lang/String;Z)V", ["Client", 1]);
	rt.putStatic(MC, "instance", "L" + MC + ";", mc);
	rt.putField(mc, MC, "gameDirectory", FILE, rt.newInstance("java/io/File", "(Ljava/lang/String;)V", ["."]));
	rt.putField(mc, MC, "fixerUpper", "Lcom/mojang/datafixers/DataFixer;", rt.invokeStatic("net/minecraft/util/datafix/DataFixers", "getDataFixer", "()Lcom/mojang/datafixers/DataFixer;", []));
	rt.putField(mc, MC, "resourceManager", "L" + RM + ";", rt.newInstance(RM, "(" + PT + ")V", [rt.getStatic("net/minecraft/server/packs/PackType", "CLIENT_RESOURCES", PT)]));
	rt.putField(mc, MC, "gameThread", "Ljava/lang/Thread;", rt.invokeStatic("java/lang/Thread", "currentThread", "()Ljava/lang/Thread;", []));
	const PR = "net/minecraft/server/packs/repository/PackRepository", RS = "net/minecraft/server/packs/repository/RepositorySource", PATH = "Ljava/nio/file/Path;", DV = "Lnet/minecraft/world/level/validation/DirectoryValidator;";
	const path = (p) => rt.invokeStatic("java/nio/file/Path", "of", "(Ljava/lang/String;[Ljava/lang/String;)" + PATH, [p, rt._newObjectArray("java/lang/String", 0)]);
	rt.putField(mc, MC, "resourcePackRepository", "L" + PR + ";", rt.newInstance(PR, "([L" + RS + ";)V", [rt._newObjectArray(RS, 0)]));
	rt.putField(mc, MC, "resourcePackDirectory", PATH, path("resourcepacks"));
	rt.putField(mc, MC, "directoryValidator", DV, rt.invokeStatic("net/minecraft/world/level/storage/LevelStorageSource", "parseValidator", "(" + PATH + ")" + DV, [path("allowed_symlinks.txt")]));
	rt.putField(mc, MC, "launchedVersion", "Ljava/lang/String;", "26.3");
	rt.putField(mc, MC, "proxy", "Ljava/net/Proxy;", rt.getStatic("java/net/Proxy", "NO_PROXY", "Ljava/net/Proxy;"));
	const OPT = "Ljava/util/Optional;", none = rt.invokeStatic("java/util/Optional", "empty", "()" + OPT, []), id = rt.newInstance("java/util/UUID", "(JJ)V", [1n, 2n]);
	rt.putField(mc, MC, "user", "Lnet/minecraft/client/User;", rt.newInstance("net/minecraft/client/User", "(Ljava/lang/String;Ljava/util/UUID;Ljava/lang/String;" + OPT + OPT + ")V", ["Player", id, "", none, none]));
}
