// Checks the translator's AES against OpenSSL (node:crypto) for every mode, key size and many lengths.
import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import test from "node:test"; import crypto from "node:crypto"; import vm from "node:vm";
const src = readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js", import.meta.url), "utf8");
const a = src.indexOf("const aesCore=("), b = src.indexOf("return{expand,gcm,ctr,chain,cfb8};})();", a);
assert.ok(a > 0 && b > a);
const A = vm.runInThisContext("(()=>{" + src.slice(a, b) + "return{expand,gcm,ctr,chain,cfb8};})();return aesCore;})()");
const same = (x, y, m) => assert.equal(Buffer.from(x).toString("hex"), y.toString("hex"), m);
for (const bits of [128, 192, 256]) test("AES-" + bits, () => {
	for (let n = 0; n < 90; n++) {
		const key = crypto.randomBytes(bits / 8), iv = crypto.randomBytes(16), data = crypto.randomBytes(n), k = A.expand(key), u = new Uint8Array(data);
		for (const ivLen of [12, 16, 7]) {
			const giv = crypto.randomBytes(ivLen), aad = crypto.randomBytes(n % 23), c = crypto.createCipheriv("aes-" + bits + "-gcm", key, giv); c.setAAD(aad);
			const want = Buffer.concat([c.update(data), c.final(), c.getAuthTag()]), got = A.gcm(k, giv, aad, u, 16, false);
			same(got, want, "gcm " + n); same(A.gcm(k, giv, aad, got, 16, true), data, "gcm decrypt " + n);
			got[n >> 1] ^= 1; assert.equal(A.gcm(k, giv, aad, got, 16, true), null, "forged message");
		}
		const ref = (mode, d) => { const c = crypto.createCipheriv("aes-" + bits + "-" + mode, key, mode === "ecb" ? null : iv); c.setAutoPadding(false); return Buffer.concat([c.update(d), c.final()]); };
		const wrap = Buffer.from(iv); wrap.fill(255, 4); const w = crypto.createCipheriv("aes-" + bits + "-ctr", key, wrap);
		same(A.ctr(k, iv, u, 0), ref("ctr", data)); same(A.ctr(k, wrap, u, 0), Buffer.concat([w.update(data), w.final()]), "counter carry");
		same(A.cfb8(k, iv, u, false), ref("cfb8", data)); same(A.cfb8(k, iv, ref("cfb8", data), true), data);
		const full = crypto.randomBytes(n * 16), f = new Uint8Array(full);
		for (const m of ["ecb", "cbc"]) { same(A.chain(k, m.toUpperCase(), iv, f, false), ref(m, full), m); same(A.chain(k, m.toUpperCase(), iv, new Uint8Array(ref(m, full)), true), full, m + " decrypt"); }
	}
});
