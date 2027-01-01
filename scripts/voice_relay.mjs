#!/usr/bin/env node
// Voice relay: carries Simple Voice Chat and Plasmo Voice packets between browsers (WebSocket) and a
// Minecraft server's voice port (UDP), which a page cannot reach by itself. No dependencies.
//
//   node scripts/voice_relay.mjs --allow play.example.com [--allow 203.0.113.7:24454] [--port 8788]
//
//   --allow HOST[:PORT]  a voice server browsers may reach (repeatable, at least one is required). Without
//                        a port, every port of 1024 and up on that host. Only names listed here are resolved.
//   --allow-private      let an allowed name point at this machine or the local network (testing, LAN servers)
//   --origin URL         only accept pages from this origin (repeatable; default: any)
//   --port N, --host H   where to listen (default 8788 on 127.0.0.1; put a TLS proxy or tunnel in front)
//   --max N              open browser sockets in total (default 400), --max-ip N per address (default 40)
//   --trust-proxy        take the browser's address from X-Forwarded-For
//
// It is not a general UDP proxy: it sends only packets that start like one of the two mods' packets, only to
// the allowed servers, within a byte budget per browser, and returns only what those servers answer. Voice
// stays encrypted end to end between the mod and the server, so the relay cannot listen in.
//
// Message, both ways: u8 version (1), u16 port, u8 host length, host, packet.
import http from "node:http";
import dgram from "node:dgram";
import net from "node:net";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { pathToFileURL } from "node:url";

const MAX_PACKET = 4096, MAX_FRAME = MAX_PACKET + 300;
const RATE = 64 * 1024, BURST = 256 * 1024; // bytes a second from one browser; Opus voice needs about 8 KB/s
const MAX_BACKLOG = 128 * 1024; // old voice is useless, so a slow browser loses packets instead of queueing them
const IDLE_MS = 90000;

/** Simple Voice Chat packets start with 0xFF, Plasmo Voice's with its magic number. */
export function isVoicePacket(p) {
	return p.length >= 2 && p.length <= MAX_PACKET && (p[0] === 0xff || (p.length >= 4 && p.readUInt32BE(0) === 0x4e9004e9));
}

export function isPrivate(ip) {
	if (net.isIPv6(ip)) {
		const v = ip.toLowerCase();
		if (v.startsWith("::ffff:")) return !net.isIPv4(v.slice(7)) || isPrivate(v.slice(7));
		return !/^[23]/.test(v); // only global unicast is public
	}
	const [a, b] = ip.split(".").map(Number);
	return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}

export function encode(host, port, packet) {
	const h = Buffer.from(host, "latin1"), out = Buffer.allocUnsafe(4 + h.length + packet.length);
	out[0] = 1; out.writeUInt16BE(port, 1); out[3] = h.length;
	h.copy(out, 4); packet.copy(out, 4 + h.length);
	return out;
}

export function decode(m) {
	if (m.length < 6 || m[0] !== 1 || m.length < 4 + m[3]) return null;
	return { port: m.readUInt16BE(1), host: m.toString("latin1", 4, 4 + m[3]).toLowerCase(), packet: m.subarray(4 + m[3]) };
}

function frame(op, data) {
	const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
	return Buffer.concat([head, data]);
}

export function createRelay(opts) {
	const allow = (opts.allow || []).map((a) => {
		const m = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(String(a).trim().toLowerCase());
		if (!m) throw new Error("bad --allow " + a);
		return { host: m[1].replace(/^\[|\]$/g, ""), port: m[2] ? Number(m[2]) : 0 };
	});
	if (!allow.length) throw new Error("name at least one voice server with --allow");
	const origins = new Set(opts.origins || []), perIp = new Map(), live = new Set();
	const max = opts.max || 400, maxIp = opts.maxIp || 40, dns = new Map();
	const stats = { sockets: 0, toServer: 0, toBrowser: 0, refused: 0 };
	const allowed = (host, port) => port > 0 && allow.some((a) => a.host === host && (a.port ? a.port === port : port >= 1024));

	function resolve(host) {
		const hit = dns.get(host);
		if (hit && hit.until > Date.now()) return hit.ip;
		const ip = (net.isIP(host) ? Promise.resolve(host) : (opts.lookup || lookup)(host).then((r) => r.address))
			.then((v) => (isPrivate(v) && !opts.allowPrivate ? null : v)).catch(() => null);
		dns.set(host, { ip, until: Date.now() + 60000 });
		return ip;
	}

	const server = http.createServer((req, res) => {
		const ok = req.url === "/health";
		res.writeHead(ok ? 200 : 404, { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" });
		res.end(ok ? JSON.stringify({ ok: true, voice: 1, sockets: live.size }) : "{}");
	});

	server.on("upgrade", (req, sock) => {
		const ip = (opts.trustProxy && String(req.headers["x-forwarded-for"] || "").split(",").pop().trim()) || req.socket.remoteAddress || "?";
		const key = req.headers["sec-websocket-key"], count = perIp.get(ip) || 0;
		const refuse = (code) => { stats.refused++; sock.end("HTTP/1.1 " + code + "\r\nConnection: close\r\n\r\n"); };
		sock.on("error", () => sock.destroy());
		if (!key || String(req.headers.upgrade).toLowerCase() !== "websocket") return refuse("400 Bad Request");
		if (origins.size && !origins.has(req.headers.origin)) return refuse("403 Forbidden");
		if (live.size >= max || count >= maxIp) return refuse("503 Service Unavailable");
		sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " +
			createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64") + "\r\n\r\n");
		sock.setNoDelay(true);
		perIp.set(ip, count + 1); live.add(sock); stats.sockets++;

		const udp = {}, peers = new Map(); // "ip:port" -> the name the browser used
		let buf = Buffer.alloc(0), tokens = BURST, last = Date.now(), seen = Date.now(), closed = false;
		const close = () => {
			if (closed) return;
			closed = true;
			clearInterval(timer); live.delete(sock);
			const n = (perIp.get(ip) || 1) - 1;
			if (n > 0) perIp.set(ip, n); else perIp.delete(ip);
			for (const u of Object.values(udp)) u.close();
			sock.destroy();
		};
		const timer = setInterval(() => {
			if (Date.now() - seen > IDLE_MS) return close();
			sock.write(frame(9, Buffer.alloc(0)));
		}, 30000);
		const udpFor = (family) => {
			if (udp[family]) return udp[family];
			const u = udp[family] = dgram.createSocket(family === 6 ? "udp6" : "udp4");
			u.on("error", () => {});
			u.on("message", (p, r) => {
				const name = peers.get(r.address + ":" + r.port);
				if (closed || name === undefined || p.length > MAX_PACKET || sock.writableLength > MAX_BACKLOG) return;
				stats.toBrowser++;
				sock.write(frame(2, encode(name, r.port, p)));
			});
			return u;
		};
		const message = async (m) => {
			const d = decode(m);
			if (!d || !isVoicePacket(d.packet) || !allowed(d.host, d.port)) { stats.refused++; return; }
			const now = Date.now();
			tokens = Math.min(BURST, tokens + (now - last) * RATE / 1000); last = now;
			if (tokens < d.packet.length) { stats.refused++; return; }
			tokens -= d.packet.length;
			const packet = Buffer.from(d.packet), to = await resolve(d.host);
			if (!to || closed) { stats.refused++; return; }
			if (peers.size < 16) peers.set(to + ":" + d.port, d.host);
			stats.toServer++;
			udpFor(net.isIP(to)).send(packet, d.port, to);
		};
		sock.on("data", (chunk) => {
			seen = Date.now();
			buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
			while (!closed && buf.length >= 2) {
				const op = buf[0] & 15;
				let n = buf[1] & 127, at = 2;
				if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; }
				// One message is one frame: browsers never split one this small, and every browser frame is masked.
				if (n === 127 || n > MAX_FRAME || !(buf[0] & 128) || !(buf[1] & 128)) return close();
				if (buf.length < at + 4 + n) return;
				const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n));
				buf = buf.subarray(at + 4 + n);
				for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
				if (op === 8) return close();
				if (op === 9) sock.write(frame(10, data.subarray(0, 125)));
				else if (op === 2) message(data);
			}
		});
		sock.on("close", close); sock.on("end", close);
	});
	return { server, stats, close: () => { for (const s of live) s.destroy(); server.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const a = process.argv.slice(2), all = (n) => a.flatMap((v, i) => (v === n && a[i + 1] ? [a[i + 1]] : []));
	const one = (n, d) => all(n)[0] || d;
	try {
		const relay = createRelay({ allow: all("--allow"), origins: all("--origin"), allowPrivate: a.includes("--allow-private"),
			trustProxy: a.includes("--trust-proxy"), max: Number(one("--max", 400)), maxIp: Number(one("--max-ip", 40)) });
		const port = Number(one("--port", 8788)), host = one("--host", "127.0.0.1");
		relay.server.listen(port, host, () => console.log("voice relay on ws://" + host + ":" + port + " for " + all("--allow").join(", ")));
	} catch (e) { console.error("voice relay: " + e.message); process.exit(1); }
}
