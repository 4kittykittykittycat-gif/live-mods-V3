// java.nio.file.Files and java.io.File against what JDK 25 answered for the same calls (a zip file system for the parts
// that depend on rights, owners and links, which the browser's store does not have either).
import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import test from "node:test"; import vm from "node:vm";
const ctx = vm.createContext({ console, TextEncoder, TextDecoder, URL, performance, setTimeout, clearTimeout, atob, btoa }); ctx.self = ctx.window = ctx;
for (const f of ["translator", "bridge"]) vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-" + f + ".js", import.meta.url), "utf8"), ctx);
const rt = ctx.EaglerJvmTranslator.getSharedRuntime(), F = "java/nio/file/Files", P = "Ljava/nio/file/Path;", LO = "[Ljava/nio/file/LinkOption;", FA = "[Ljava/nio/file/attribute/FileAttribute;", OO = "[Ljava/nio/file/OpenOption;", CO = "[Ljava/nio/file/CopyOption;";
const arr = (c, ...v) => { const a = rt._newObjectArray(c, v.length); v.forEach((x, i) => { a[i] = x; }); return a; };
const path = s => rt.invokeStatic("java/nio/file/Paths", "get", "(Ljava/lang/String;[Ljava/lang/String;)" + P, [s, arr("java/lang/String")]);
const none = { [LO]: arr("java/nio/file/LinkOption"), [FA]: arr("java/nio/file/attribute/FileAttribute"), [OO]: arr("java/nio/file/OpenOption"), [CO]: arr("java/nio/file/CopyOption") };
const call = (n, d, ...a) => { for (const k in none) if (d.includes(k + ")")) a.push(none[k]); return rt.invokeStatic(F, n, d, a); };
const fails = (fn, cls, msg) => { try { fn(); } catch (e) { assert.equal(e.__cls, "java/" + cls); if (msg !== undefined) assert.equal(rt.invokeVirtual(e, "getMessage", "()Ljava/lang/String;", []), msg); return; } assert.fail("no " + cls); };
const text = v => String(rt.invokeVirtual(v, "toString", "()Ljava/lang/String;", []));
const write = (p, s) => call("writeString", "(" + P + "Ljava/lang/CharSequence;" + OO + ")" + P, p, s), read = p => String(call("readString", "(" + P + ")Ljava/lang/String;", p));
const mtime = p => Number(rt.invokeVirtual(call("getLastModifiedTime", "(" + P + LO + ")Ljava/nio/file/attribute/FileTime;", p), "toMillis", "()J", []));
const time = ms => rt.invokeStatic("java/nio/file/attribute/FileTime", "fromMillis", "(J)Ljava/nio/file/attribute/FileTime;", [BigInt(ms)]);
const cls = n => rt.getClassObject("java/nio/file/attribute/" + n);
call("createDirectories", "(" + P + FA + ")" + P, path("fc"));
const f = path("fc/a.txt"), no = path("fc/none"), d = path("fc"), NSF = "nio/file/NoSuchFileException", FAE = "nio/file/FileAlreadyExistsException", UOE = "lang/UnsupportedOperationException";
test("a missing file is not readable, writable or executable, and has no size or time", () => {
	write(f, "hello");
	for (const [p, want] of [[f, [1, 1, 0]], [no, [0, 0, 0]], [d, [1, 1, 1]]]) assert.deepEqual(["isReadable", "isWritable", "isExecutable"].map(n => +call(n, "(" + P + ")Z", p)), want);
	assert.equal(Number(call("size", "(" + P + ")J", f)), 5);
	fails(() => call("size", "(" + P + ")J", no), NSF, "fc/none"); fails(() => mtime(no), NSF, "fc/none"); fails(() => read(no), NSF, "fc/none"); fails(() => read(d), "io/IOException", "Is a directory");
	fails(() => rt.invokeInterface(no, "java/nio/file/Path", "toRealPath", "(" + LO + ")" + P, [none[LO]]), NSF, "fc/none");
});
test("createFile and createDirectory leave what is there alone", () => {
	fails(() => call("createFile", "(" + P + FA + ")" + P, f), FAE, "fc/a.txt"); assert.equal(read(f), "hello");
	fails(() => call("createFile", "(" + P + FA + ")" + P, path("fc/x/y")), NSF, "fc/x/y"); fails(() => call("createDirectory", "(" + P + FA + ")" + P, d), FAE, "fc");
	fails(() => call("createDirectory", "(" + P + FA + ")" + P, path("fc/p/q")), NSF, "fc/p/q"); fails(() => call("createDirectories", "(" + P + FA + ")" + P, f), FAE, "fc/a.txt");
});
test("a file time stays until the file changes, for File and Files alike", () => {
	const file = rt.invokeInterface(f, "java/nio/file/Path", "toFile", "()Ljava/io/File;", []), last = () => Number(rt.invokeVirtual(file, "lastModified", "()J", []));
	assert.equal(mtime(f), last());
	call("setLastModifiedTime", "(" + P + "Ljava/nio/file/attribute/FileTime;)" + P, f, time(1600000000000)); assert.deepEqual([mtime(f), last()], [1600000000000, 1600000000000]);
	assert.equal(+rt.invokeVirtual(file, "setLastModified", "(J)Z", [1500000000000n]), 1); assert.equal(mtime(f), 1500000000000);
	call("move", "(" + P + P + CO + ")" + P, f, path("fc/b.txt")); assert.equal(mtime(path("fc/b.txt")), 1500000000000); call("move", "(" + P + P + CO + ")" + P, path("fc/b.txt"), f);
	write(f, "hello2"); assert.ok(mtime(f) > 1600000000000);
});
test("attributes by name; rights, owners and links as on a file system without them", () => {
	const get = s => call("getAttribute", "(" + P + "Ljava/lang/String;" + LO + ")Ljava/lang/Object;", f, s);
	assert.equal(text(get("size")), "6"); assert.equal(text(get("basic:isDirectory")), "false"); fails(() => get("nope"), "lang/IllegalArgumentException", "'nope' not recognized"); fails(() => get("posix:permissions"), UOE);
	const m = call("readAttributes", "(" + P + "Ljava/lang/String;" + LO + ")Ljava/util/Map;", f, "size,isDirectory"); assert.equal(Number(rt.invokeInterface(m, "java/util/Map", "size", "()I", [])), 2);
	const view = n => call("getFileAttributeView", "(" + P + "Ljava/lang/Class;" + LO + ")Ljava/nio/file/attribute/FileAttributeView;", f, cls(n));
	for (const n of ["PosixFileAttributeView", "FileOwnerAttributeView", "AclFileAttributeView", "DosFileAttributeView"]) assert.equal(view(n), null);
	assert.equal(String(rt.invokeInterface(view("BasicFileAttributeView"), "java/nio/file/attribute/FileAttributeView", "name", "()Ljava/lang/String;", [])), "basic");
	fails(() => call("getPosixFilePermissions", "(" + P + LO + ")Ljava/util/Set;", f), UOE); fails(() => call("getOwner", "(" + P + LO + ")Ljava/nio/file/attribute/UserPrincipal;", f), UOE);
	fails(() => call("createSymbolicLink", "(" + P + P + FA + ")" + P, no, f), UOE); fails(() => call("setAttribute", "(" + P + "Ljava/lang/String;Ljava/lang/Object;" + LO + ")" + P, f, "dos:hidden", null), UOE);
	const fs = rt.invokeInterface(f, "java/nio/file/Path", "getFileSystem", "()Ljava/nio/file/FileSystem;", []); assert.equal(text(rt.invokeVirtual(fs, "supportedFileAttributeViews", "()Ljava/util/Set;", [])), "[basic]");
	const perms = rt.invokeStatic("java/nio/file/attribute/PosixFilePermissions", "fromString", "(Ljava/lang/String;)Ljava/util/Set;", ["rw-r-x--x"]); assert.equal(String(rt.invokeStatic("java/nio/file/attribute/PosixFilePermissions", "toString", "(Ljava/util/Set;)Ljava/lang/String;", [perms])), "rw-r-x--x");
});
test("mismatch, content types and free space", () => {
	const q = path("fc/q"); write(f, "hello"); write(q, "help"); const mm = (a, b) => Number(call("mismatch", "(" + P + P + ")J", a, b));
	assert.deepEqual([mm(f, q), mm(f, f), mm(q, f)], [3, -1, 3]); fails(() => mm(f, no), NSF, "fc/none");
	const type = s => { const r = call("probeContentType", "(" + P + ")Ljava/lang/String;", path(s)); return r === null ? null : String(r); };
	assert.deepEqual(["a.txt", "a.PNG", "x.tar.gz", "a.json", "dir.png/a", "a.nonsense"].map(type), ["text/plain", "image/png", "application/gzip", "application/json", null, null]);
	assert.ok(Number(rt.invokeVirtual(call("getFileStore", "(" + P + ")Ljava/nio/file/FileStore;", f), "getUsableSpace", "()J", [])) > 0);
});
