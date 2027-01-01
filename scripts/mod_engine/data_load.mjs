// After the mods started: registry freeze plus what WorldLoader.load does for a new world on the server side, with the real
// game classes. Packs (vanilla and mods'), static tags, dynamic registries, dimensions, loot tables, recipes, advancements,
// functions, commands. Nothing of a world is made.
//   const files = packFiles(readFileSync(packs + "/engine-classes.zip"));
//   const r = loadData(rt, files);   // {ok, error, ms, packs, counts: {"minecraft:worldgen/biome": {total, <namespace>: n}}, ...}
// What the game logs about broken files of a pack ("Couldn't parse data file", "Failed to load ...") goes to the logger, not here.
import zlib from "node:zlib";
/** The vanilla data and assets in the engine's class pack: {read(path), list(prefix)}. */
export function packFiles(b) {
	let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
	const at = new Map(); let p = b.readUInt32LE(e + 16); const n = b.readUInt16LE(e + 10), zip64 = n === 0xffff || p === 0xffffffff;
	let count = n; if (zip64) { let q = e - 20; while (b.readUInt32LE(q) !== 0x07064b50) q--; const r = Number(b.readBigUInt64LE(q + 8)); count = Number(b.readBigUInt64LE(r + 32)); p = Number(b.readBigUInt64LE(r + 48)); }
	for (let i = 0; i < count; i++) { const nl = b.readUInt16LE(p + 28), name = b.toString("utf8", p + 46, p + 46 + nl); if (/^(data|assets)\//.test(name) && !name.endsWith("/")) at.set(name, [b.readUInt32LE(p + 42), b.readUInt16LE(p + 10), b.readUInt32LE(p + 20)]); p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); }
	const names = [...at.keys()].sort();
	return {
		read(path) { const m = at.get(path); if (!m) return null; const s = m[0] + 30 + b.readUInt16LE(m[0] + 26) + b.readUInt16LE(m[0] + 28), d = b.subarray(s, s + m[2]); return m[1] === 8 ? zlib.inflateRawSync(d) : d; },
		list(prefix) { return names.filter(x => x.startsWith(prefix)); } };
}
export function loadData(rt, files, { maxMs = 900000 } = {}) {
	const N = "net/minecraft/", S = N + "server/", PK = S + "packs/", DS = "Ljava/lang/String;", ID = N + "resources/Identifier", WL = S + "WorldLoader", web = N + "client/web/WebPackResources", EX = "java/util/concurrent/Executor", SUP = PK + "resources/IoSupplier";
	const iv = (o, n, d, ...a) => rt.invokeVirtual(o, n, d, a), is = (c, n, d, ...a) => rt.invokeStatic(c, n, d, a), str = o => String(iv(o, "toString", "()" + DS));
	const sam = (iface, name, desc, fn) => ({ __cls: iface, __interfaces: [iface], __jsCallable: fn, __samMethodMap: { [name + desc]: true, [name]: true } });
	const bytes = b => { const a = rt._newPrimitiveArray(8, b.length); a.set(new Int8Array(b.buffer, b.byteOffset, b.length)); return a; };
	const supplier = path => { const b = files.read(path); return b === null ? null : sam(SUP, "get", "()Ljava/lang/Object;", () => rt.newInstance("java/io/ByteArrayInputStream", "([B)V", [bytes(b)])); };
	const dir = t => String(iv(t, "getDirectory", "()" + DS));
	// The port's vanilla pack reads the page's asset bundle. Here it reads the files given.
	if (!rt.nativeClasses.has(web)) rt.registerNativeClass(web, { engine: true, superName: "java/lang/Object", interfaces: [PK + "PackResources"], methods: {
		["<init>(L" + PK + "PackLocationInfo;L" + PK + "resources/ResourceMetadata;Ljava/util/Set;)V"](loc, meta, ns) { this._loc = loc; this._meta = meta; this._ns = ns; },
		["getRootResource([" + DS + ")L" + SUP + ";"]() { return null; },
		["getResource(L" + PK + "PackType;L" + ID + ";)L" + SUP + ";"](t, id) { return supplier(dir(t) + "/" + str(id).replace(":", "/")); },
		["listResources(L" + PK + "PackType;" + DS + DS + "L" + PK + "PackResources$ResourceOutput;)V"](t, ns, path, out) {
			const root = dir(t) + "/" + ns + "/";
			for (const f of files.list(root + path + "/")) rt.invokeInterface(out, "java/util/function/BiConsumer", "accept", "(Ljava/lang/Object;Ljava/lang/Object;)V", [is(ID, "fromNamespaceAndPath", "(" + DS + DS + ")L" + ID + ";", String(ns), f.slice(root.length)), supplier(f)]); },
		["getNamespaces(L" + PK + "PackType;)Ljava/util/Set;"]() { return this._ns; },
		["getMetadataSection(L" + PK + "metadata/MetadataSectionType;)Ljava/lang/Object;"](t) { return iv(rt.invokeInterface(this._meta, PK + "resources/ResourceMetadata", "getSection", "(L" + PK + "metadata/MetadataSectionType;)Ljava/util/Optional;", [t]), "orElse", "(Ljava/lang/Object;)Ljava/lang/Object;", null); },
		["location()L" + PK + "PackLocationInfo;"]() { return this._loc; }, "close()V"() {} } });
	const t0 = performance.now(), out = { ok: false, error: null, ms: 0, packs: [], counts: {} };
	// As for a world with no packs of its own. Fabric adds the mods' packs where it sees a folder source, so the plain
	// vanilla repository would load none of them.
	const DV = N + "world/level/validation/DirectoryValidator", PM = "java/nio/file/PathMatcher", P = "Ljava/nio/file/Path;";
	const allow = rt.newInstance(DV, "(L" + PM + ";)V", [sam(PM, "matches", "(" + P + ")Z", () => 1)]);
	const repo = is(PK + "repository/ServerPacksSource", "createPackRepository", "(" + P + "L" + DV + ";)L" + PK + "repository/PackRepository;", is("java/nio/file/Paths", "get", "(" + DS + "[" + DS + ")" + P, "/saves/real_run/datapacks", rt._newObjectArray("java/lang/String", 0)), allow);
	const conf = rt.getStatic(N + "world/level/WorldDataConfiguration", "DEFAULT", "L" + N + "world/level/WorldDataConfiguration;");
	const packConfig = rt.newInstance(WL + "$PackConfig", "(L" + PK + "repository/PackRepository;L" + N + "world/level/WorldDataConfiguration;ZZ)V", [repo, conf, 0, 1]);
	const init = rt.newInstance(WL + "$InitConfig", "(L" + WL + "$PackConfig;L" + N + "commands/Commands$CommandSelection;L" + S + "permissions/PermissionSet;)V", [packConfig, rt.getStatic(N + "commands/Commands$CommandSelection", "INTEGRATED", "L" + N + "commands/Commands$CommandSelection;"), rt.getStatic(S + "permissions/LevelBasedPermissionSet", "GAMEMASTER", "L" + S + "permissions/LevelBasedPermissionSet;")]);
	const direct = sam(EX, "execute", "(Ljava/lang/Runnable;)V", r => rt.invokeInterface(r, "java/lang/Runnable", "run", "()V", []));
	const data = sam(WL + "$WorldDataSupplier", "get", "(L" + WL + "$DataLoadContext;)L" + WL + "$DataLoadOutput;", c => rt.newInstance(WL + "$DataLoadOutput", "(Ljava/lang/Object;L" + N + "core/RegistryAccess$Frozen;)V", [null, iv(c, "datapackDimensions", "()L" + N + "core/RegistryAccess$Frozen;")]));
	const result = sam(WL + "$ResultFactory", "create", "(L" + PK + "resources/CloseableResourceManager;L" + S + "ReloadableServerResources;L" + N + "core/LayeredRegistryAccess;Ljava/lang/Object;)Ljava/lang/Object;", (rm, res, reg) => { out.resources = res; out.registries = reg; out.manager = rm; return res; });
	const CF = "java/util/concurrent/CompletableFuture", f = is(WL, "load", "(L" + WL + "$InitConfig;L" + WL + "$WorldDataSupplier;L" + WL + "$ResultFactory;L" + EX + ";L" + EX + ";)L" + CF + ";", init, data, result, direct, direct);
	while (!iv(f, "isDone", "()Z") && performance.now() - t0 < maxMs) rt.stepBackgroundThreads(64);
	out.ms = Math.round(performance.now() - t0);
	if (!iv(f, "isDone", "()Z")) { out.error = "not done after " + maxMs + " ms"; return out; }
	try { iv(f, "join", "()Ljava/lang/Object;"); } catch (e) { out.error = e && e.__cls ? rt._formatThrowable(e) : String(e && e.stack || e); return out; }
	const each = (it, fn) => { const i = rt.invokeInterface(it, "java/lang/Iterable", "iterator", "()Ljava/util/Iterator;", []); while (rt.invokeInterface(i, "java/util/Iterator", "hasNext", "()Z", [])) fn(rt.invokeInterface(i, "java/util/Iterator", "next", "()Ljava/lang/Object;", [])); };
	const count = (name, keys) => { const c = out.counts[name] = { total: 0 }; each(keys, k => { const ns = str(k).split(":")[0]; c.total++; c[ns] = (c[ns] || 0) + 1; }); };
	each(rt.invokeVirtual(repo, "getSelectedIds", "()Ljava/util/Collection;", []), x => out.packs.push(String(x)));
	const access = iv(out.registries, "compositeAccess", "()L" + N + "core/RegistryAccess$Frozen;");
	const stream = rt.invokeInterface(access, N + "core/RegistryAccess", "registries", "()Ljava/util/stream/Stream;", []);
	each(rt.invokeInterface(stream, "java/util/stream/Stream", "toList", "()Ljava/util/List;", []), e => { const k = str(iv(iv(e, "key", "()L" + N + "resources/ResourceKey;"), "identifier", "()L" + ID + ";")); count(k, rt.invokeInterface(iv(e, "value", "()L" + N + "core/Registry;"), N + "core/Registry", "keySet", "()Ljava/util/Set;", [])); });
	const recipes = []; each(iv(iv(out.resources, "getRecipeManager", "()L" + N + "world/item/crafting/RecipeManager;"), "getRecipes", "()Ljava/util/Collection;"), r => recipes.push(str(iv(iv(r, "id", "()L" + N + "resources/ResourceKey;"), "identifier", "()L" + ID + ";"))));
	const rc = out.counts["(recipes)"] = { total: recipes.length }; for (const r of recipes) { const ns = r.split(":")[0]; rc[ns] = (rc[ns] || 0) + 1; }
	const ac = out.counts["(advancements)"] = { total: 0 }; each(iv(iv(out.resources, "getAdvancements", "()L" + S + "ServerAdvancementManager;"), "getAllAdvancements", "()Ljava/util/Collection;"), a => { const ns = str(iv(a, "id", "()L" + ID + ";")).split(":")[0]; ac.total++; ac[ns] = (ac[ns] || 0) + 1; });
	out.ok = true; return out;
}
