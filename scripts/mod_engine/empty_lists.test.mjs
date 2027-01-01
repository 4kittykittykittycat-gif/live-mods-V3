// Collections.emptyList() and singletonList() against what a JVM does: a change that changes nothing is allowed in them, unlike
// in List.of(). Advanced Loot Info calls replaceAll() on empty lists, and its world did not open.
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import vm from "node:vm";
const ctx = vm.createContext({ console: { log() {}, info() {}, warn() {}, error() {} }, TextEncoder, TextDecoder, performance, setTimeout, clearTimeout, atob, btoa, URL });
ctx.window = ctx.self = ctx.globalThis = ctx;
for (const f of ["translator", "bridge"]) vm.runInContext(readFileSync(new URL(`../../target_teavm_263/wasm-gc/minecraft-web-jvm-${f}.js`, import.meta.url), "utf8"), ctx);
const rt = ctx.EaglerJvmTranslator.getSharedRuntime(), LIST = "java/util/List", C = "java/util/Collections";
const call = (l, name, desc, ...a) => rt.invokeInterface(l, LIST, name, desc, a), refused = (f) => assert.throws(f, (e) => /UnsupportedOperationException/.test(e.__cls || e.detailMessage || e));
const f = { __cls: "java/util/function/UnaryOperator", __interfaces: ["java/util/function/UnaryOperator"], __jsCallable: (x) => x, __samMethodMap: { apply: (x) => x } };
const changes = [["sort", "(Ljava/util/Comparator;)V", null], ["replaceAll", "(Ljava/util/function/UnaryOperator;)V", f], ["removeIf", "(Ljava/util/function/Predicate;)Z", f], ["clear", "()V"], ["remove", "(Ljava/lang/Object;)Z", "a"]];
test("an empty list takes changes that change nothing", () => {
	const empty = rt.invokeStatic(C, "emptyList", "()Ljava/util/List;", []);
	for (const [name, desc, ...a] of changes) assert.equal(Number(call(empty, name, desc, ...a) ?? 0), 0);
	assert.equal(Number(call(empty, "addAll", "(Ljava/util/Collection;)Z", empty)), 0); assert.equal(call(empty, "size", "()I"), 0);
	refused(() => call(empty, "add", "(Ljava/lang/Object;)Z", "a")); refused(() => call(empty, "remove", "(I)Ljava/lang/Object;", 0));
	refused(() => call(rt.invokeStatic(LIST, "of", "()Ljava/util/List;", [], true), "replaceAll", "(Ljava/util/function/UnaryOperator;)V", f));
});
test("a single list can be sorted and nothing else", () => {
	const one = rt.invokeStatic(C, "singletonList", "(Ljava/lang/Object;)Ljava/util/List;", ["a"]);
	call(one, ...changes[0]); refused(() => call(one, ...changes[1])); refused(() => call(one, "clear", "()V")); assert.equal(call(one, "get", "(I)Ljava/lang/Object;", 0), "a");
});
