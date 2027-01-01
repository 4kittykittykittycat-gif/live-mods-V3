import assert from "node:assert/strict";
import dgram from "node:dgram";
import test from "node:test";
import { createRelay, decode, encode, isPrivate, isVoicePacket } from "./voice_relay.mjs";

const listen = (s, ...a) => new Promise((ok) => s.listen(...a, ok));
async function rig(opts = {}) {
	const echo = dgram.createSocket("udp4"), got = [];
	echo.on("message", (m, r) => { got.push(m); echo.send(Buffer.concat([m, Buffer.from("!")]), r.port, r.address); });
	await new Promise((ok) => echo.bind(0, "127.0.0.1", ok));
	const relay = createRelay({ allow: ["localhost"], allowPrivate: true, ...opts });
	await listen(relay.server, 0, "127.0.0.1");
	const open = () => new Promise((ok, no) => {
		const ws = new WebSocket("ws://127.0.0.1:" + relay.server.address().port);
		ws.binaryType = "arraybuffer"; ws.onopen = () => ok(ws); ws.onerror = () => no(new Error("refused"));
	});
	return { echo, got, relay, open, port: echo.address().port, end() { relay.close(); echo.close(); } };
}
const next = (ws, ms = 1000) => new Promise((ok) => {
	const t = setTimeout(() => ok(null), ms);
	ws.onmessage = (e) => { clearTimeout(t); ok(decode(Buffer.from(e.data))); };
});
const voice = (s) => Buffer.concat([Buffer.from([0xff]), Buffer.from(s)]);

test("a voice packet reaches the server and its answer comes back under the same name", async () => {
	const r = await rig(), ws = await r.open();
	ws.send(encode("localhost", r.port, voice("hi")));
	const m = await next(ws);
	assert.equal(m.host, "localhost"); assert.equal(m.port, r.port); assert.deepEqual(m.packet, voice("hi!"));
	ws.close(); r.end();
});
test("other hosts, privileged ports and packets that are not voice go nowhere", async () => {
	const r = await rig(), ws = await r.open();
	ws.send(encode("127.0.0.1", r.port, voice("x")));
	ws.send(encode("localhost", 53, voice("x")));
	ws.send(encode("localhost", r.port, Buffer.from("plain")));
	ws.send(Buffer.from([1, 2]));
	assert.equal(await next(ws, 300), null);
	assert.equal(r.got.length, 0); assert.equal(r.relay.stats.refused, 4);
	ws.close(); r.end();
});
test("an allowed name may not point into the local network by default", async () => {
	const r = await rig({ allowPrivate: false }), ws = await r.open();
	ws.send(encode("localhost", r.port, voice("x")));
	assert.equal(await next(ws, 300), null); assert.equal(r.got.length, 0);
	ws.close(); r.end();
});
test("one browser cannot flood", async () => {
	const r = await rig(), ws = await r.open(), big = Buffer.alloc(4000, 1); big[0] = 0xff;
	for (let i = 0; i < 300; i++) ws.send(encode("localhost", r.port, big));
	await new Promise((ok) => setTimeout(ok, 500));
	assert.ok(r.relay.stats.toServer >= 60 && r.relay.stats.toServer < 110, String(r.relay.stats.toServer));
	ws.close(); r.end();
});
test("limits on sockets and origin", async () => {
	const r = await rig({ maxIp: 2 }), a = await r.open(), b = await r.open();
	await assert.rejects(r.open()); a.close(); b.close(); r.end();
	const o = await rig({ origins: ["https://game.example"] });
	await assert.rejects(o.open()); o.end();
});
test("address and packet checks", () => {
	for (const ip of ["127.0.0.1", "10.1.1.1", "192.168.0.4", "172.20.0.1", "169.254.169.254", "100.64.0.1", "::1", "fe80::1", "fd00::1", "::ffff:10.0.0.1"]) assert.ok(isPrivate(ip), ip);
	for (const ip of ["203.0.114.7", "8.8.8.8", "2606:4700::1", "::ffff:8.8.8.8"]) assert.ok(!isPrivate(ip), ip);
	assert.ok(isVoicePacket(Buffer.from([0x4e, 0x90, 0x04, 0xe9]))); assert.ok(!isVoicePacket(Buffer.from([0xff])));
	assert.throws(() => createRelay({}));
});
