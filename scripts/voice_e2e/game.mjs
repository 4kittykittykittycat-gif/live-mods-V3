#!/usr/bin/env node
// Two players in the real game with Simple Voice Chat, on a real Fabric server: does each of them hear the other?
//   node scripts/voice_e2e/game.mjs --site site --java /jdk25/bin/java --relay /path/to/vex [--out build/voice-game]
//   ... --alone        only Alice, and VoiceEcho.java on the server hears her and plays 660 Hz: one game, for small machines
//   ... --check-server   only starts the server, the relays and a first connection through them: needs no site
// Alice's microphone is a 440 Hz tone and Bob's a 660 Hz tone. Passed means: both joined, the server validated both
// voice connections, Bob's page plays 440 Hz and Alice's page plays 660 Hz. Everything runs on this machine.
import fs from "node:fs"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process";
import { createRelay } from "../voice_relay.mjs";

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; };
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.."), W = path.resolve(opt("out", path.join(REPO, "build/voice-game")));
const SITE = path.resolve(opt("site", path.join(REPO, "site"))), JAVA = opt("java", "java"), VEX = opt("relay", "vex"), GAME = opt("game", "26.3"), LOADER = opt("loader", "0.20.0");
const CHROME = process.env.CHROME_PATH || "google-chrome", FLAGS = (process.env.CHROME_FLAGS || "").split(" ").filter(Boolean);
const LISTEN_S = Number(opt("listen", 40)), DRIVE_S = Number(opt("drive", 0)), ALONE = args.includes("--alone"), SIZE = opt("size", "800x600").split("x").map(Number), JOIN_MS = Number(process.env.WORLD_MS || 600000);
const corpus = Object.values(JSON.parse(fs.readFileSync(path.join(REPO, "build/mod-corpus/corpus.json"), "utf8")).targets);
const jarsOf = (slug) => corpus.find((t) => t.slug === slug).items.map((i) => ({ name: i.filename, file: path.join(REPO, "build/mod-corpus/jars", i.sha1 + ".jar") }));
const mods = jarsOf("simple-voice-chat"), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), children = [];
const t0 = Date.now(), say = (s) => console.log(((Date.now() - t0) / 1000).toFixed(1) + " " + s);
const result = { ok: false, players: {} };

async function until(what, ms, f) {
	for (const end = Date.now() + ms; ;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error("timeout: " + what); await sleep(500); }
}
function start(name, cmd, argv, options) {
	const log = fs.createWriteStream(path.join(W, name + ".log")), p = spawn(cmd, argv, options);
	p.text = ""; p.on("error", (e) => { p.text += "\n" + e; say(name + ": " + e); });
	for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { p.text += d; log.write(d); });
	p.on("exit", (c) => { p.gone = true; say(name + " ended with " + c); });
	children.push(p); return p;
}
function wav(file, hz) {
	const n = 48000 * 30, b = Buffer.alloc(44 + n * 2);
	b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
	b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
	for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(2 * Math.PI * hz * i / 48000)), 44 + i * 2);
	fs.writeFileSync(file, b);
}

async function server() {
	const dir = path.join(W, "server"); fs.mkdirSync(dir + "/mods", { recursive: true });
	const installer = (await (await fetch("https://meta.fabricmc.net/v2/versions/installer")).json()).find((v) => v.stable).version;
	const r = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${GAME}/${LOADER}/${installer}/server/jar`);
	if (!r.ok) throw new Error("No Fabric server launcher: " + r.status);
	fs.writeFileSync(dir + "/server.jar", Buffer.from(await r.arrayBuffer()));
	fs.writeFileSync(dir + "/eula.txt", "eula=true\n"); // a throwaway server for this test, reachable from this machine only
	fs.writeFileSync(dir + "/server.properties", ["online-mode=false", "white-list=false", "enforce-whitelist=false", "server-ip=127.0.0.1", "server-port=25565", "level-type=minecraft\\:flat", "generate-structures=false", "enforce-secure-profile=false",
		"spawn-protection=0", "view-distance=3", "simulation-distance=3", "gamemode=creative", "difficulty=peaceful", "network-compression-threshold=256", "max-tick-time=-1", ""].join("\n"));
	for (const m of mods) fs.copyFileSync(m.file, path.join(dir, "mods", m.name));
	if (ALONE) {
		const made = path.join(W, "echo"), bin = path.dirname(JAVA), env = { ...process.env }; delete env.JAVA_TOOL_OPTIONS; delete env._JAVA_OPTIONS;
		execFileSync(path.join(bin, "javac"), ["-nowarn", "-d", made, "-cp", mods.map((m) => m.file).join(path.delimiter), path.join(REPO, "scripts/voice_e2e/VoiceEcho.java")], { env, stdio: "inherit" });
		fs.writeFileSync(made + "/fabric.mod.json", JSON.stringify({ schemaVersion: 1, id: "voiceecho", version: "1.0.0", environment: "server", entrypoints: { voicechat: ["VoiceEcho"] } }));
		execFileSync(path.join(bin, "jar"), ["cf", path.join(dir, "mods/voiceecho.jar"), "-C", made, "."], { env });
	}
	const p = start("server", JAVA, ["-Xmx1500m", "-jar", "server.jar", "nogui"], { cwd: dir });
	await until("the server", 300000, () => { if (p.gone) throw new Error("The server ended"); return /Done \(/.test(p.text); });
	p.stdin.write("gamerule minecraft:respawn_radius 0\ngamerule minecraft:spawn_mobs false\n");
	return p;
}

// Nothing but voices is to be heard. Cheap pictures: this is about sound, and the two games may have to share a small machine without a graphics card.
const OPTIONS = ["version:5023", "maxFps:20", "renderDistance:2", "simulationDistance:5", "renderClouds:\"false\"", "tutorialStep:none",
	...["music", "record", "weather", "block", "hostile", "neutral", "player", "ambient", "ui"].map((c) => `soundCategory_${c}:0.0`), ""].join("\n");
const TAP = `(() => { // hears what the page plays
	// The microphones are steady tones here: noise and echo suppression exist to remove just that.
	const ask = navigator.mediaDevices && navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
	if (ask) navigator.mediaDevices.getUserMedia = (c) => ask({ ...c, audio: { ...c.audio, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
	const connect = AudioNode.prototype.connect, taps = globalThis.__taps = [];
	AudioNode.prototype.connect = function (to, ...rest) {
		if (to === this.context.destination) {
			let tap = taps.find((t) => t.context === this.context);
			if (!tap) { tap = this.context.createAnalyser(); tap.fftSize = 8192; taps.push(tap); }
			connect.call(this, tap);
		}
		return connect.call(this, to, ...rest);
	};
})()`;
const LISTEN = (S) => `(async (seconds) => {
	const heard = {}, began = performance.now(), end = began + seconds * 1000, frames = []; let samples = 0, silent = 0, on = true, before = began;
	const frame = () => { const t = performance.now(); frames.push(t - before); before = t; if (on) requestAnimationFrame(frame); }; requestAnimationFrame(frame);
	while (performance.now() < end) {
		for (const tap of globalThis.__taps) {
			const bins = new Float32Array(tap.frequencyBinCount); tap.getFloatFrequencyData(bins);
			const at = (hz) => Math.round(hz * tap.fftSize / tap.context.sampleRate);
			let best = at(200); for (let i = best; i < at(2000); i++) if (bins[i] > bins[best]) best = i;
			if (bins[best] > -80) { const hz = Math.round(best * tap.context.sampleRate / tap.fftSize / 20) * 20; heard[hz] = (heard[hz] || 0) + 1; }
			const wave = new Float32Array(1024); tap.getFloatTimeDomainData(wave); if (wave.every((v) => Math.abs(v) < 0.002)) silent++;
		}
		samples++; await new Promise((ok) => setTimeout(ok, 50));
	}
	on = false; frames.sort((a, b) => a - b);
	return { samples, heard, silent: silent / samples, fps: frames.length * 1000 / (before - began), longestFrame: Math.round(frames[frames.length - 1]), contexts: globalThis.__taps.map((t) => t.context.state) };
})(${S})`;

async function player(name, hz, relays) {
	const dir = path.join(W, name); fs.mkdirSync(dir, { recursive: true }); wav(path.join(W, name + ".wav"), hz);
	const p = start("chrome-" + name, CHROME, ["--user-data-dir=" + dir, "--remote-debugging-port=0", "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--window-size=" + SIZE.join(),
		"--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + path.join(W, name + ".wav"), "--autoplay-policy=no-user-gesture-required",
		"--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", ...FLAGS, "about:blank"], {});
	const port = await until("Chrome", 60000, () => { try { return fs.readFileSync(dir + "/DevToolsActivePort", "utf8").split("\n")[0]; } catch { return 0; } });
	const target = await until("a tab", 30000, async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"));
	const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
	const lines = [], log = fs.createWriteStream(path.join(W, name + ".log")), pending = new Map(); let next = 1;
	const note = (s) => { lines.push(s); log.write(((Date.now() - t0) / 1000).toFixed(1) + " " + s + "\n"); };
	const send = (method, params = {}) => new Promise((ok, no) => { if (crashed) { no(crashed); return; } const id = next++; pending.set(id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
	let crashed = null; // a page that is out of memory answers nothing any more
	const fall = (why) => { crashed = new Error(name + "'s page is gone: " + why); note("[test] " + crashed.message); for (const q of pending.values()) q[1](crashed); pending.clear(); };
	ws.onclose = () => fall("connection closed");
	ws.onmessage = (m) => {
		m = JSON.parse(m.data);
		if (m.method === "Inspector.targetCrashed") fall("the renderer crashed");
		if (m.id) { const q = pending.get(m.id); pending.delete(m.id); if (m.error) q[1](new Error(m.error.message)); else q[0](m.result); return; }
		if (m.method === "Runtime.consoleAPICalled") note("[" + m.params.type + "] " + m.params.args.map((a) => a.value !== undefined ? a.value : a.description || a.type).join(" ").slice(0, 4000));
		if (m.method === "Runtime.exceptionThrown") note("[exception] " + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text));
		if (m.method === "Page.javascriptDialogOpening") { note("[dialog] " + m.params.message); send("Page.handleJavaScriptDialog", { accept: true }); }
	};
	const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text); return r.result.value; };
	const shot = async (what) => fs.writeFileSync(path.join(W, name + "-" + what + ".jpg"), Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 80 })).data, "base64"));
	await send("Inspector.enable"); await send("Runtime.enable"); await send("Page.enable"); await send("DOM.enable");
	await send("Emulation.setDeviceMetricsOverride", { width: SIZE[0], height: SIZE[1], deviceScaleFactor: 1, mobile: false }); await send("Emulation.setFocusEmulationEnabled", { enabled: true });
	await send("Page.addScriptToEvaluateOnNewDocument", { source: TAP });
	const url = "http://127.0.0.1:8264/";
	await send("Page.navigate", { url: url + "webcraft-version.json" }); await until("the site", 20000, () => ev("location.origin==='http://127.0.0.1:8264'&&!!document.body").catch(() => false));
	await ev(`(() => { const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.id = "f"; document.body.appendChild(i); return 1; })()`);
	const named = path.join(W, name + "-mods"); fs.mkdirSync(named, { recursive: true }); for (const m of mods) fs.copyFileSync(m.file, path.join(named, m.name));
	const root = await send("DOM.getDocument", { depth: 0 }), node = await send("DOM.querySelector", { nodeId: root.root.nodeId, selector: "#f" });
	await send("DOM.setFileInputFiles", { nodeId: node.nodeId, files: mods.map((m) => path.join(named, m.name)) });
	const settings = { "voicechat/voicechat-client.properties": "config_version=1\nonboarding_finished=true\nmicrophone_activation_type=VOICE\nvoice_activity_detection=false\nvoice_activation_threshold=-50.0\nautomatic_gain_control=false\ndenoiser=false\nmuted=false\ndisabled=false\n" };
	await ev(`(async () => {
		const db = await new Promise((ok, bad) => { const r = indexedDB.open("minecraft_web263", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
		const files = []; for (const f of document.getElementById("f").files) files.push([f.name, await f.arrayBuffer()]);
		const tx = db.transaction("files", "readwrite"), os = tx.objectStore("files"); for (const [n, b] of files) os.put(b, "/config/mods/" + n);
		for (const [k, v] of ${JSON.stringify(Object.entries(settings))}) os.put(new TextEncoder().encode(v).buffer, "/config/" + k);
		os.put(new TextEncoder().encode(${JSON.stringify(OPTIONS)}).buffer, "/options.txt");
		await new Promise((ok, bad) => { tx.oncomplete = ok; tx.onerror = () => bad(tx.error); }); db.close();
		for (const [k, v] of ${JSON.stringify(Object.entries({ "minecraft.webmods.hasJavaMods": "1", "minecraft_web:username": name, "minecraft_web:relays.custom": relays.tcp, "minecraft_web:relay.selected": relays.tcp, "webcraft.voiceRelay": relays.udp }))}) localStorage.setItem(k, v);
		return files.length; })()`);
	await send("Page.navigate", { url: url + "?webgl&server=127.0.0.1:25565" });
	say(name + " starts the game");
	const inWorld = "(() => { const s = window.EaglerMods && EaglerMods.getState && EaglerMods.getState(); return !!(s && s.inWorld && s.player); })()";
	let last = "";
	const join = until(name + " in the world", JOIN_MS, async () => {
		if (p.gone) throw new Error("Chrome ended"); if (crashed) throw crashed;
		const s = await ev("(() => { const s = window.EaglerMods && EaglerMods.getState && EaglerMods.getState(); return s ? String(s.screenName || s.screen || '-') + ' ' + !!s.inWorld : 'loading'; })()").catch(() => "-");
		if (s !== last) { last = s; note("[test] screen " + s); say(name + ": " + s); }
		// On a busy machine the game can miss the time it gives the relay. Only that is tried again, and result.retries says so.
		if (/^DisconnectedScreen/.test(s) && lines.slice(-40).some((l) => /relay socket connect timed out/.test(l)) && (result.retries = (result.retries || 0) + 1) <= 3) {
			say(name + " missed the relay's time, joins again"); lines.length = 0; await send("Page.navigate", { url: url + "?webgl&server=127.0.0.1:25565" }); await sleep(5000); return false;
		}
		return ev(inWorld).catch(() => false);
	}).catch(async (e) => { await shot("failed").catch(() => {}); throw e; });
	const key = async (key, code, vk, ms = 90) => {
		await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk }); await sleep(ms);
		await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }); await sleep(90);
	};
	const click = async (x, y) => {
		await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await sleep(250);
		for (const type of ["mousePressed", "mouseReleased"]) { await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); await sleep(90); }
	};
	const screen = () => ev("(() => { const s = EaglerMods.getState(); return String(s.screenName || s.screen || ''); })()");
	return { name, hz, lines, ev, shot, join, inWorld, send, key, click, screen };
}

let failure = null, udp;
try {
	fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true });
	const srv = await server(); say("server ready");
	start("relay", VEX, [], { env: { ...process.env, BIND: "127.0.0.1:8080", ALLOW_ORIGIN: "*", LAN_DISABLE: "true" } });
	await until("the relay", 30000, async () => { try { return (await fetch("http://127.0.0.1:8080/")).status > 0; } catch { return false; } });
	udp = createRelay({ allow: ["127.0.0.1", "localhost"], allowPrivate: true }); await new Promise((ok) => udp.server.listen(8090, "127.0.0.1", ok));
	if (args.includes("--check-server")) {
		// The game reaches the server through a Wisp stream: packet = type u8, stream u32, payload; connect = TCP u8, port u16, host.
		const ws = new WebSocket("ws://127.0.0.1:8080/socket/", "socket-v1"); ws.binaryType = "arraybuffer"; const got = [];
		await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("The relay refused the connection")); }); ws.onmessage = (m) => got.push(Buffer.from(m.data));
		const send = (type, body) => { const b = Buffer.alloc(5 + body.length); b[0] = type; b.writeUInt32LE(1, 1); body.copy(b, 5); ws.send(b); };
		send(1, Buffer.concat([Buffer.from([1, 25565 & 255, 25565 >> 8]), Buffer.from("127.0.0.1")]));
		const str = (t) => Buffer.concat([Buffer.from([t.length]), Buffer.from(t)]), packet = (b) => Buffer.concat([Buffer.from([b.length]), b]);
		send(2, Buffer.concat([packet(Buffer.concat([Buffer.from([0, 0]), str("127.0.0.1"), Buffer.from([25565 >> 8, 25565 & 255, 1])])), packet(Buffer.from([0]))]));
		const status = await until("the server's status through the relay", 20000, () => /"version".*"protocol"/s.exec(Buffer.concat(got.filter((b) => b[0] === 2).map((b) => b.subarray(5))).toString("latin1")));
		say("status: " + status[0].slice(0, 300)); ws.close();
		await until("the voice server", 20000, () => /voice chat server|Voice server/i.test(srv.text));
		console.log(srv.text.split("\n").filter((l) => /voice/i.test(l)).join("\n")); result.ok = true;
		for (const p of children) p.kill("SIGKILL"); console.log("VOICE_SERVER PASS"); process.exit(0);
	}
	start("site", "python3", [path.join(REPO, "scripts/serve_minecraft_web.py"), "--web", SITE, "--port", "8264"], {});
	await until("the site's server", 60000, async () => { try { return (await fetch("http://127.0.0.1:8264/webcraft-version.json")).ok; } catch { return false; } });
	const relays = { tcp: "ws://127.0.0.1:8080/socket/", udp: "ws://127.0.0.1:8090" }, players = [];
	for (const [name, hz] of ALONE ? [["Alice", 440]] : [["Alice", 440], ["Bob", 660]]) { const p = await player(name, hz, relays); players.push(p); await p.join; say(name + " is in the world");
		await p.key("Shift", "ShiftLeft", 16); } // browsers play nothing before the player has touched the page, so the game waits for it
	await sleep(5000); for (const p of players) await p.shot("world");
	srv.stdin.write(ALONE ? "list\n" : "list\ntp Bob Alice\n");
	await until("both voice connections", 120000, () => (srv.text.match(/Successfully validated connection of player/g) || srv.text.match(/Successfully connected/g) || []).length >= players.length).catch((e) => { say(String(e)); });
	result.server = srv.text.split("\n").filter((l) => /voicechat|Alice|Bob/i.test(l)).slice(-40);
	say("listening for " + LISTEN_S + " s");
	const was = { ...udp.stats }, from = Date.now();
	const heard = await Promise.all(players.map((p) => p.ev(LISTEN(LISTEN_S))));
	const s = (Date.now() - from) / 1000;
	// Each voice is 50 packets a second.
	result.packetsPerSecond = { fromEachPage: (udp.stats.toServer - was.toServer) / s / players.length, toEachPage: (udp.stats.toBrowser - was.toBrowser) / s / players.length };
	players.forEach((p, i) => {
		const other = players[1 - i] || { hz: 660 }, h = heard[i], all = Object.values(h.heard).reduce((a, b) => a + b, 0), right = h.heard[other.hz] || 0;
		result.players[p.name] = { ...h, expected: other.hz, share: all ? right / all : 0, of: right / h.samples, voice: p.lines.filter((l) => /voicechat|voice chat/i.test(l)).slice(0, 30) };
	});
	const valid = (srv.text.match(/Successfully validated connection of player/g) || srv.text.match(/Successfully connected/g) || []).length;
	for (const p of players) await p.shot("end");
	result.relay = udp.stats;
	result.echo = [...srv.text.matchAll(/ECHO packets=(\d+) tone=(\d+)Hz level=(\d+)/g)].map((m) => m.slice(1).map(Number)).slice(-20);
	result.ok = valid >= players.length && Object.values(result.players).every((p) => p.of > 0.5 && p.share > 0.6);
	if (ALONE) result.ok = result.ok && result.echo.length > 2 && result.echo.every((e) => Math.abs(e[1] - 440) < 15);
	if (DRIVE_S) { // steps by hand: put the body of an async function into drive.js, the answer comes as drive.out
		say("result so far: " + result.ok); const file = path.join(W, "drive.js"), F = (async () => {}).constructor;
		for (const end = Date.now() + DRIVE_S * 1000; Date.now() < end; await sleep(500)) {
			if (!fs.existsSync(file)) continue;
			const body = fs.readFileSync(file, "utf8"); fs.rmSync(file); let out;
			try { out = await new F("A", "B", "srv", "sleep", "LISTEN", body)(players[0], players[1], srv, sleep, LISTEN); } catch (e) { out = "ERROR " + (e && e.stack || e); }
			fs.writeFileSync(path.join(W, "drive.tmp"), typeof out === "string" ? out : JSON.stringify(out, null, 1) + "\n"); fs.renameSync(path.join(W, "drive.tmp"), path.join(W, "drive.out"));
			if (out === "stop") break;
		}
	}
} catch (e) { failure = e; result.error = String(e && e.stack || e); }
fs.writeFileSync(path.join(W, "result.json"), JSON.stringify(result, null, 1)); console.log(JSON.stringify(result, null, 1).slice(0, 6000));
for (const p of children) p.kill("SIGKILL"); if (udp) udp.close();
console.log(result.ok ? ALONE ? "VOICE_GAME ALONE PASS (one game and a server plugin, not two players)" : "VOICE_GAME PASS" : "VOICE_GAME FAIL" + (failure ? ": " + failure.message : "")); process.exit(result.ok ? 0 : 1);
