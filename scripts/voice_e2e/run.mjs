#!/usr/bin/env node
// A voice mod end to end, Simple Voice Chat or (MOD=plasmo) Plasmo Voice: its own classes in Chrome (microphone, Opus, cipher, packets, socket, OpenAL),
// over scripts/voice_relay.mjs, to a JVM that runs the same mod's classes as the server and talks back.
//   JDK25=/path/jdk SVC_JAR=voicechat.jar MC_CP=classpath MC_PACK=build/mc-classes.zip PLAYWRIGHT=/path/playwright node scripts/voice_e2e/run.mjs
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import { spawn, execFileSync } from "node:child_process";
import { createRelay } from "../voice_relay.mjs";
const plasmo = process.env.MOD === "plasmo", PROBE = plasmo ? "PlasmoProbe" : "VoiceProbe", SERVER = plasmo ? "PlasmoServer" : "VoiceServer";
const HERE = path.dirname(new URL(import.meta.url).pathname), REPO = path.resolve(HERE, "../.."), W = path.join(REPO, "build/voice-e2e");
const env = process.env, jdk = (b) => path.join(env.JDK25, "bin", b), cp = env.MC_CP, clean = { ...env }; delete clean.JAVA_TOOL_OPTIONS; delete clean._JAVA_OPTIONS;
fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W + "/cls/net/fabricmc/api", { recursive: true });
fs.writeFileSync(W + "/ClientModInitializer.java", "package net.fabricmc.api; public interface ClientModInitializer { void onInitializeClient(); }");
execFileSync(jdk("javac"), ["-nowarn", "-d", W + "/cls", "-cp", cp, W + "/ClientModInitializer.java", HERE + `/${PROBE}.java`, HERE + `/${SERVER}.java`], { env: clean, stdio: "inherit" });
// 440 Hz, 30 s, as the microphone
const n = 48000 * 30, wav = Buffer.alloc(44 + n * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(48000, 24); wav.writeUInt32LE(96000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(2 * Math.PI * 440 * i / 48000)), 44 + i * 2);
fs.writeFileSync(W + "/mic.wav", wav);
// The mod asks its loader one thing: whether this is a development environment.
fs.mkdirSync(W + "/srv", { recursive: true });
fs.writeFileSync(W + "/FabricLoader.java", "package net.fabricmc.loader.api; public interface FabricLoader { static FabricLoader getInstance() { return new FabricLoader() {}; } default boolean isDevelopmentEnvironment() { return false; } default java.nio.file.Path getConfigDir() { return java.nio.file.Path.of(\".\"); } }");
execFileSync(jdk("javac"), ["-d", W + "/srv", W + "/FabricLoader.java"], { env: clean });
const srv = spawn(jdk("java"), ["-cp", W + "/srv:" + W + "/cls:" + cp, SERVER, "90000"], { env: clean });
let out = ""; srv.stdout.on("data", (d) => { out += d; }); srv.stderr.on("data", (d) => process.stderr.write("[server] " + d));
while (!/PORT (\d+)/.test(out)) { if (srv.exitCode !== null) throw new Error("server died"); await new Promise((ok) => setTimeout(ok, 100)); }
const port = Number(/PORT (\d+)/.exec(out)[1]);
fs.mkdirSync(W + "/jar");
for (const f of fs.readdirSync(W + "/cls")) if (f.startsWith(PROBE)) fs.copyFileSync(W + "/cls/" + f, W + "/jar/" + f);
fs.writeFileSync(W + "/jar/fabric.mod.json", JSON.stringify({ schemaVersion: 1, id: "voiceprobe", version: "1.0.0", environment: "client", entrypoints: { client: [PROBE] } }));
fs.writeFileSync(W + "/jar/voice-port.txt", String(port));
execFileSync(jdk("jar"), ["cf", W + "/probe.jar", "-C", W + "/jar", "."], { env: clean });
const relay = createRelay({ allow: ["voice-server.localhost"], allowPrivate: true, lookup: async () => ({ address: "127.0.0.1" }) });
await new Promise((ok) => relay.server.listen(0, "127.0.0.1", ok));
const G = path.join(REPO, "target_teavm_263/wasm-gc/"), files = { "/svc.jar": env.SVC_JAR, "/probe.jar": W + "/probe.jar", "/mc.zip": env.MC_PACK };
for (const f of ["minecraft-web-net.js", "minecraft-web-openal.js", "minecraft-web-jvm-translator.js", "minecraft-web-jvm-bridge.js"]) files["/" + f] = G + f;
files["/minecraft-web-opus.js"] = G + "minecraft-web-opus.js";
const page0 = `<!doctype html><meta name="webcraft-voice-relay" content="ws://127.0.0.1:${relay.server.address().port}"><canvas id=game_frame></canvas>` +
	Object.keys(files).filter((f) => f.endsWith(".js") && !f.includes("opus")).map((f) => `<script src="${f}"></script>`).join("");
const web = http.createServer((q, r) => { if (q.url === "/") { r.setHeader("content-type", "text/html"); return r.end(page0); } const f = files[q.url]; if (!f) { r.statusCode = 404; return r.end(); } if (q.url.endsWith(".js")) r.setHeader("content-type", "text/javascript"); fs.createReadStream(f).pipe(r); });
await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
const { chromium } = await import(env.PLAYWRIGHT || "playwright");
const browser = await chromium.launch({ executablePath: env.CHROME || undefined, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + W + "/mic.wav", "--autoplay-policy=no-user-gesture-required"] });
const page = await (await browser.newContext({ permissions: ["microphone"] })).newPage();
const lines = [];
page.on("console", (m) => { const t = m.text(); lines.push(t); if (/PROBE (DONE|FAIL)/.test(t)) setTimeout(() => page.evaluate("globalThis.__done=1").catch(() => {}), 300); if (env.VERBOSE || /PROBE|FIBER|webcraft-voice|Exception|Error/.test(t)) console.log("[page] " + t.slice(0, 400)); });
page.on("pageerror", (e) => { lines.push("PAGEERROR " + e); console.log("[page] PAGEERROR " + e.stack); });
await page.goto("http://127.0.0.1:" + web.address().port + "/");
const heard = await page.evaluate(async ([modId, debug]) => {
	const get = async (u) => new Uint8Array(await (await fetch(u)).arrayBuffer());
	globalThis.__minecraftMcClassPack = await get("/mc.zip");
	// hear what the game would play
	const ac = new AudioContext(), tap = ac.createAnalyser(); tap.fftSize = 4096; await ac.resume();
	const dest = ac.destination, connect = AudioNode.prototype.connect;
	AudioNode.prototype.connect = function (to, ...r) { if (to === dest) connect.call(this, tap); return connect.call(this, to, ...r); };
	WebcraftOpenAL.setContext(ac);
	const T = EaglerJvmTranslator, jars = [[modId + ".jar", "/svc.jar", modId], ["probe.jar", "/probe.jar", "voiceprobe"]];
	const batch = []; for (const [filename, u, id] of jars) batch.push({ filename, bytes: await get(u), opts: { id, filename } });
	T.loadJarBatch(batch, { side: "client" });
	const spectrum = [], bins = new Float32Array(tap.frequencyBinCount), end = performance.now() + 60000;
	let worst = 0, peak = -200, tick = 0;
	while (performance.now() < end && !globalThis.__done) {
		const t = performance.now();
		T.stepBackgroundThreads(8);
		if (t - tick >= 50) { tick = t; const rt = T.getSharedRuntime(); if (rt._runDueTasks) rt._runDueTasks(); } // the game does this every tick
		worst = Math.max(worst, performance.now() - t);
		tap.getFloatFrequencyData(bins);
		let best = 1; for (let i = 2; i < bins.length; i++) if (bins[i] > bins[best]) best = i;
		peak = Math.max(peak, bins[best]);
		if (bins[best] > -75) spectrum.push(Math.round(best * ac.sampleRate / tap.fftSize));
		if (debug && !globalThis.__dumped && performance.now() > end - 60000 + debug) { globalThis.__dumped = 1; const rt = T.getSharedRuntime(); for (const f of rt._bgThreads || []) console.log("FIBER " + (f.threadObj && f.threadObj._name) + " " + f.state + " " + (f.wakeAtMs ? Math.round(f.wakeAtMs - Date.now()) : "") + " " + (f.waitObj && f.waitObj.__cls || "") + " " + f.frames.map((x) => (x.cls && x.cls.name || "") + "." + (x.method && x.method.name || "") + "@" + x.idx).join(" < ")); }
		await new Promise((ok) => setTimeout(ok, 8));
	}
	spectrum.sort((a, b) => a - b);
	return { loud: spectrum.length, hz: spectrum[spectrum.length >> 1] || 0, worst: Math.round(worst), peak: Math.round(peak), ctx: ac.state, mic: WebcraftVoiceAudio.micState };
}, [plasmo ? "plasmovoice" : "voicechat", Number(env.DUMP_AT || 0)]).catch((e) => ({ error: String(e) }));
console.log("[heard] " + JSON.stringify(heard));
await new Promise((ok) => setTimeout(ok, 3500));
console.log(out.trim()); console.log("[relay] " + JSON.stringify(relay.stats));
if (env.VERBOSE) fs.writeFileSync(W + "/page.log", lines.join("\n"));
await browser.close(); relay.close(); web.close(); srv.kill();
const m = /packets=(\d+) gaps=(\d+) tone=(\d+)Hz/.exec(out), ok = m && m[1] >= 240 && Math.abs(m[3] - 440) < 15 && Math.abs(heard.hz - 440) < 15 && lines.some((l) => /PROBE DONE/.test(l));
console.log(ok ? "VOICE_E2E PASS" : "VOICE_E2E FAIL"); process.exit(ok ? 0 : 1);
