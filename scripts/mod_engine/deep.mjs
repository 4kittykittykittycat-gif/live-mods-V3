// A deeper look at a mod than "it starts": what it adds is used once. Items are handed out and read back from the
// player's inventory, blocks are set, creatures are summoned, every key of a mod is pressed, its settings screen is
// opened through Mod Menu, the resource packs inside its jar are switched on, and the world is left and entered again.
//   problems  something a player would notice; fails the run
//   notes     what may be as the mod wants it (a block that needs ground, a creature that is not for /summon)
import {reopenWorld} from "./storage.mjs";
import {screenProbe} from "./screen_probe.mjs";
import {writeFileSync} from "node:fs";
import {join} from "node:path";

/** What some mods are for, tried once. Each gives back problems. Keyed by mod id. */
const TRIALS = {
    // The Far Lands begin 12,550,824 blocks out: a wall of land up to the old build height, full of holes.
    async classicfarlands({ev, chat, sleep, shot, waitEv}, out) {
        const edge = 12550824, look = async (name, x, z, yaw, y = 150, pitch = 20) => {
            await chat(`/execute in minecraft:overworld run tp @s ${x} ${y} ${z} ${yaw} ${pitch}`);
            await waitEv(`(s => !!s && Math.abs(s.x - ${x}) < 3 && Math.abs(s.z - ${z}) < 3)(EaglerMods.getState())`, 120000, "arriving at " + name);
            // The heights of the land around, once it is there.
            const heights = () => ev(`(() => { const r = globalThis.__minecraftEngineSite.engine.runtime, mc = "net/minecraft/client/Minecraft", L = "net/minecraft/client/multiplayer/ClientLevel", T = "net/minecraft/world/level/levelgen/Heightmap$Types";
                const level = r.getField(r.invokeStatic(mc, "getInstance", "()L" + mc + ";", []), mc, "level", "L" + L + ";"), type = r.getStatic(T, "MOTION_BLOCKING", "L" + T + ";"), a = [];
                for (let dx = -40; dx <= 40; dx += 8) for (let dz = -40; dz <= 40; dz += 8) a.push(r.invokeVirtual(level, "getHeight", "(L" + T + ";II)I", [type, ${x} + dx, ${z} + dz]) | 0); return a; })()`);
            let h = [];
            for (let i = 0; i < 60; i++) { await sleep(3000); h = await heights(); if (h.every(y => y > -60)) break; }
            await sleep(6000); await shot("deep-" + name);
            // Where there is something and where there is air, at some heights: the shape of the land without its trees.
            const air = await ev(`(() => { const r = globalThis.__minecraftEngineSite.engine.runtime, mc = "net/minecraft/client/Minecraft", L = "net/minecraft/client/multiplayer/ClientLevel", P = "net/minecraft/core/BlockPos", S = "net/minecraft/world/level/block/state/BlockState";
                const level = r.getField(r.invokeStatic(mc, "getInstance", "()L" + mc + ";", []), mc, "level", "L" + L + ";"); let a = "";
                for (let dx = -40; dx <= 40; dx += 8) for (let dz = -40; dz <= 40; dz += 8) for (const y of [-40, 0, 40, 60, 110, 150, 190, 230]) a += r.invokeVirtual(r.invokeVirtual(level, "getBlockState", "(L" + P + ";)L" + S + ";", [r.newInstance(P, "(III)V", [${x} + dx, y, ${z} + dz])]), "isAir", "()Z", []) ? "." : "#"; return a; })()`);
            const grid = [...h]; h.sort((a, b) => a - b); return {x, z, grid, air, lowest:h[0], middle:h[h.length >> 1], highest:h.at(-1), loaded:h.filter(y => y > -60).length + " of " + h.length};
        };
        await chat("/gamemode spectator"); await sleep(600); await chat("/seed"); await sleep(1500);
        out.near = await look("before-farlands", edge - 1200, 0, -90);
        out.wall = await look("farlands-wall", edge - 75, 0, -90, 130, 0);
        out.edge = await look("farlands", edge + 300, 0, -90);
        out.corner = await look("farlands-corner", edge + 300, edge + 300, -45, 330, 50);
        await chat("/execute in minecraft:overworld run tp @s 0 150 0"); await sleep(3000); await chat("/gamemode survival");
        return out.edge.middle > out.near.middle + 25 && out.edge.highest >= 115 ? [] : ["no Far Lands: land at " + out.edge.middle + " beyond the edge, " + out.near.middle + " before it"];
    },
    // A mace hit on a mob must show the frames, drawn with the chosen pack.
    async "impact-frames"({ev, chat, sleep, press, page, shot, outDir, name}, out) {
        const handler = "fox/impact_frames/client/ImpactFramesHandler", trigger = "fox/impact_frames/client/ImpactFrameTrigger";
        await page("choose", [...(await page("packs")).chosen, "impact-frames:black_flash"]);
        await out.reload();
        await chat("/gamemode survival"); await chat("/difficulty easy"); await sleep(500);
        // A flat place above the trees.
        await chat("/execute at @s run fill ~-4 180 ~-4 ~4 180 ~8 minecraft:stone"); await sleep(600);
        await chat("/execute at @s run tp @s ~ 181 ~ 0 12"); await chat("/clear @s"); await chat("/give @s minecraft:mace"); await sleep(2500);
        // What the mod is set to, and with "all hits" from its settings screen in the second round.
        const state = set => ev(`(() => { const r = globalThis.__minecraftEngineSite.engine.runtime, H = "${handler}", T = "${trigger}", B = "Ljava/lang/Boolean;";
            const P = "fox/impact_frames/client/Preset", preset = r.getStatic(H, "currentPreset", "L" + P + ";");
            if (!preset) return {preset:null};
            const t = r.invokeVirtual(r.getField(preset, P, "triggers", "Ljava/util/ArrayList;"), "get", "(I)Ljava/lang/Object;", [0]), yes = r.getField(t, T, "enabled", B);
            if (${!!set}) { for (const f of ["acceptAllHit", "acceptAllItems", "acceptAllEntities"]) r.putField(t, T, f, B, yes); r.putField(t, T, "length", "F", 1500); }
            return {enabled:r.getStatic(H, "globalEnabled", "Z"), length:r.getField(t, T, "length", "F"), frames:r.getField(t, T, "frameCount", "I"), last:r.getStatic(H, "lastImpactFramesTimestamp", "F"),
                accepts:["enabled", "acceptAllHit", "acceptFullHit", "acceptCritHit", "acceptMace", "acceptKill", "acceptHostileMobs", "acceptSpecialWeapons"].filter(f => { const v = r.getField(t, T, f, B); return v === true || v === 1 || !!(v && typeof v === "object" && (v.value ?? v._value ?? v.v)) ; })}; })()`);
        out.rounds = [];
        const pictures = [];
        for (const all of [false, true]) {
            const round = {before:await state(all)}; out.rounds.push(round);
            await ev(`(() => { const r = globalThis.__minecraftEngineSite.engine.runtime, w = globalThis.__frames = {played:0, shots:[], last:false}; const c = document.querySelector("canvas");
                const f = () => { const on = !!r.getStatic("${handler}", "playing", "Z"); if (on && !w.last) w.played++; w.last = on;
                    if (on && w.shots.length < 8) w.shots.push(c.toDataURL("image/jpeg", 0.7)); if (!w.stop) requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
            for (let i = 0; i < 3; i++) {
                await chat("/execute at @s run summon minecraft:husk ~ ~ ~2 {NoAI:1b,Silent:1b" + (all ? "" : ",Health:2f") + "}"); await sleep(3000);
                if (!i) await shot("deep-target" + (all ? 2 : 1));
                await press("left", 120); await sleep(2500);
                await chat("/data get entity @e[type=minecraft:husk,limit=1] Health"); await sleep(600);
                await chat("/kill @e[type=minecraft:husk]"); await sleep(600);
            }
            const seen = await ev("(() => { const w = globalThis.__frames; w.stop = true; return w; })()", 60000);
            round.played = seen.played; round.after = await state(false); pictures.push(...seen.shots);
        }
        writeFileSync(join(outDir, name + "-impact.json"), JSON.stringify(pictures));
        return out.rounds.flatMap((r, i) => r.played ? [] : [i ? "with All hits on, hits show no impact frame" : "kills show no impact frame"]);
    }
};
const VANILLA_KEYS = new Set(["key.advancements","key.attack","key.back","key.chat","key.command","key.debug.clearChat","key.debug.copyLocation","key.debug.copyRecreateCommand","key.debug.crash","key.debug.debugOptions","key.debug.dumpDynamicTextures","key.debug.dumpVersion","key.debug.focusPause","key.debug.fpsCharts","key.debug.improvedTransparency","key.debug.lightmapTexture","key.debug.modifier","key.debug.networkCharts","key.debug.overlay","key.debug.profiling","key.debug.profilingChart","key.debug.reloadChunk","key.debug.reloadResourcePacks","key.debug.showAdvancedTooltips","key.debug.showChunkBorders","key.debug.showHitboxes","key.debug.spectate","key.debug.switchGameMode","key.drop","key.forward","key.friends","key.fullscreen","key.hotbar.1","key.hotbar.2","key.hotbar.3","key.hotbar.4","key.hotbar.5","key.hotbar.6","key.hotbar.7","key.hotbar.8","key.hotbar.9","key.inventory","key.jump","key.left","key.loadToolbarActivator","key.mouse","key.pickItem","key.playerlist","key.quickActions","key.right","key.saveToolbarActivator","key.screenshot","key.smoothCamera","key.sneak","key.socialInteractions","key.spectatorHotbar","key.spectatorOutlines","key.sprint","key.swapOffhand","key.toggleGui","key.togglePerspective","key.toggleSpectatorShaderEffects","key.use"]);

/** At most n of a list, spread over all of it. */
export function spread(list, n) {
    return list.length <= n ? [...list] : Array.from({length:n}, (_, i) => list[Math.floor(i * list.length / n)]);
}

// Runs in the page.
export function deepPage(what, arg, r = globalThis.__minecraftEngineSite.engine.runtime) {
    try { return deepWork(what, arg, r); }
    catch (e) {
        if (!e?.__cls) throw e;
        const chain = [];
        for (let x = e; x && chain.length < 5; x = x.cause === x ? null : x.cause) chain.push(x.__cls + ": " + String(x.detailMessage ?? x.message ?? ""));
        throw Error(chain.join(" <- "));
    }
function deepWork(what, arg, r) {
    const mc = "net/minecraft/client/Minecraft", repoType = "net/minecraft/server/packs/repository/PackRepository", packType = "net/minecraft/server/packs/repository/Pack";
    const key = "net/minecraft/client/KeyMapping", options = "net/minecraft/client/Options", screenType = "net/minecraft/client/gui/screens/Screen";
    const client = r.invokeStatic(mc, "getInstance", "()L" + mc + ";", []);
    const call = (o, name, desc, a = []) => r.invokeVirtual(o, name, desc, a);
    const list = c => Array.from(r.invokeInterface(c, "java/util/Collection", "toArray", "()[Ljava/lang/Object;", []));
    const text = c => c ? String(r.invokeInterface(c, "net/minecraft/network/chat/Component", "getString", "()Ljava/lang/String;", [])) : "";
    const javaList = xs => { const l = r.newInstance("java/util/ArrayList", "()V", []); for (const x of xs) r.invokeInterface(l, "java/util/List", "add", "(Ljava/lang/Object;)Z", [x]); return l; };
    const opts = () => r.getField(client, mc, "options", "L" + options + ";");
    const gui = () => r.getField(client, mc, "gui", "Lnet/minecraft/client/gui/Gui;");
    if (what === "packs") {
        const repo = call(client, "getResourcePackRepository", "()L" + repoType + ";");
        const chosen = list(call(repo, "getSelectedIds", "()Ljava/util/Collection;")).map(String);
        return {chosen, all:list(call(repo, "getAvailablePacks", "()Ljava/util/Collection;")).map(p => ({id:String(call(p, "getId", "()Ljava/lang/String;")),
            title:text(call(p, "getTitle", "()Lnet/minecraft/network/chat/Component;")), required:!!call(p, "isRequired", "()Z")}))};
    }
    if (what === "choose") {
        const repo = call(client, "getResourcePackRepository", "()L" + repoType + ";");
        call(repo, "setSelected", "(Ljava/util/Collection;)V", [javaList(arg)]);
        return list(call(repo, "getSelectedIds", "()Ljava/util/Collection;")).map(String);
    }
    if (what === "busy") return !!call(gui(), "overlay", "()Lnet/minecraft/client/gui/screens/Overlay;");
    if (what === "sources") {
        // Which pack each of these files comes from now.
        const rm = call(client, "getResourceManager", "()Lnet/minecraft/server/packs/resources/ResourceManager;"), out = {};
        for (const [ns, path] of arg) {
            const id = r.invokeStatic("net/minecraft/resources/Identifier", "fromNamespaceAndPath", "(Ljava/lang/String;Ljava/lang/String;)Lnet/minecraft/resources/Identifier;", [ns, path]);
            const found = r.invokeInterface(rm, "net/minecraft/server/packs/resources/ResourceProvider", "getResource", "(Lnet/minecraft/resources/Identifier;)Ljava/util/Optional;", [id]);
            const one = call(found, "orElse", "(Ljava/lang/Object;)Ljava/lang/Object;", [null]);
            out[ns + ":" + path] = one ? String(call(one, "sourcePackId", "()Ljava/lang/String;")) : null;
        }
        return out;
    }
    if (what === "inventory") {
        const player = r.getField(client, mc, "player", "Lnet/minecraft/client/player/LocalPlayer;");
        const bag = call(player, "getInventory", "()Lnet/minecraft/world/entity/player/Inventory;"), out = [];
        for (let i = 0; i < 36; i++) {
            const s = call(bag, "getItem", "(I)Lnet/minecraft/world/item/ItemStack;", [i]);
            if (!call(s, "isEmpty", "()Z")) out.push(String(call(call(s, "getItem", "()Lnet/minecraft/world/item/Item;"), "toString", "()Ljava/lang/String;")));
        }
        return out;
    }
    if (what === "entities") {
        const reg = r.getStatic("net/minecraft/core/registries/BuiltInRegistries", "ENTITY_TYPE", "Lnet/minecraft/core/DefaultedRegistry;");
        const ids = r.invokeInterface(reg, "net/minecraft/core/Registry", "keySet", "()Ljava/util/Set;", []);
        return list(ids).map(id => String(call(id, "toString", "()Ljava/lang/String;"))).filter(x => !x.startsWith("minecraft:")).sort();
    }
    if (what === "keys" || what === "press" || what === "release") {
        const all = Array.from(r.getField(opts(), options, "keyMappings", "[L" + key + ";")).filter(Boolean);
        const name = k => String(call(k, "getName", "()Ljava/lang/String;"));
        if (what === "keys") return all.map(name);
        const k = all.find(k => name(k) === arg);
        if (!k) throw Error("No key " + arg);
        call(k, "setDown", "(Z)V", [what === "press" ? 1 : 0]);
        if (what === "press") r.putField(k, key, "clickCount", "I", 1);
        return true;
    }
    if (what === "mods") return (r._modLoader?.mods || []).filter(m => !m.parent).map(m => ({id:m.id, file:m.file, menu:!!m.json?.entrypoints?.modmenu}));
    if (what === "config") {
        const back = call(gui(), "screen", "()L" + screenType + ";");
        const s = r.invokeStatic("com/terraformersmc/modmenu/ModMenu", "getConfigScreen", "(Ljava/lang/String;L" + screenType + ";)L" + screenType + ";", [arg, back]);
        if (!s) return null;
        call(gui(), "setScreen", "(L" + screenType + ";)V", [s]);
        return r._getClassName(s).split("/").pop();
    }
    if (what === "close") { call(gui(), "setScreen", "(L" + screenType + ";)V", [null]); return true; }
    if (what === "screen") { const s = call(gui(), "screen", "()L" + screenType + ";"); return s ? r._getClassName(s).split("/").pop() : ""; }
    if (what === "tabs" || what === "tab") {
        const T = "net/minecraft/world/item/CreativeModeTab", reg = r.getStatic("net/minecraft/core/registries/BuiltInRegistries", "CREATIVE_MODE_TAB", "Lnet/minecraft/core/Registry;");
        const id = x => r.invokeStatic("net/minecraft/resources/Identifier", "parse", "(Ljava/lang/String;)Lnet/minecraft/resources/Identifier;", [x]);
        const tab = x => r.invokeInterface(reg, "net/minecraft/core/Registry", "getValue", "(Lnet/minecraft/resources/Identifier;)Ljava/lang/Object;", [id(x)]);
        if (what === "tabs") return list(r.invokeInterface(reg, "net/minecraft/core/Registry", "keySet", "()Ljava/util/Set;", [])).map(i => String(call(i, "toString", "()Ljava/lang/String;")))
            .filter(x => !x.startsWith("minecraft:")).filter(x => call(tab(x), "shouldDisplay", "()Z")).sort();
        const C = "net/minecraft/client/gui/screens/inventory/CreativeModeInventoryScreen", s = call(gui(), "screen", "()L" + screenType + ";");
        if (!s || !r.isInstanceOf(s, C)) return false;
        r.invokeSpecial(s, C, "selectTab", "(L" + T + ";)V", [tab(arg)]);
        return true;
    }
    if (what === "biomes") {
        const level = r.getField(client, mc, "level", "Lnet/minecraft/client/multiplayer/ClientLevel;");
        const key = r.getStatic("net/minecraft/core/registries/Registries", "BIOME", "Lnet/minecraft/resources/ResourceKey;");
        const reg = r.invokeInterface(call(level, "registryAccess", "()Lnet/minecraft/core/RegistryAccess;"), "net/minecraft/core/RegistryAccess", "lookupOrThrow", "(Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/core/Registry;", [key]);
        return list(r.invokeInterface(reg, "net/minecraft/core/Registry", "keySet", "()Ljava/util/Set;", [])).map(i => String(call(i, "toString", "()Ljava/lang/String;"))).filter(x => !x.startsWith("minecraft:")).sort();
    }
    if (what === "biomeAt") {   // the stored cell itself: the game blurs the borders between cells for everything else
        const level = r.getField(client, mc, "level", "Lnet/minecraft/client/multiplayer/ClientLevel;");
        const chunks = call(level, "getChunkSource", "()Lnet/minecraft/client/multiplayer/ClientChunkCache;");   // level.hasChunk always says yes here
        if (!call(chunks, "getChunkNow", "(II)Lnet/minecraft/world/level/chunk/LevelChunk;", [arg[0] >> 4, arg[2] >> 4])) return null;
        const holder = r.invokeInterface(level, "net/minecraft/world/level/LevelReader", "getNoiseBiome", "(III)Lnet/minecraft/core/Holder;", arg.map(v => v >> 2));
        return String(r.invokeInterface(holder, "net/minecraft/core/Holder", "getRegisteredName", "()Ljava/lang/String;", []));
    }
    if (what === "worlds") {
        const c = call(client, "getConnection", "()Lnet/minecraft/client/multiplayer/ClientPacketListener;");
        return list(call(c, "levels", "()Ljava/util/Set;")).map(k => String(call(call(k, "identifier", "()Lnet/minecraft/resources/Identifier;"), "toString", "()Ljava/lang/String;")));
    }
    throw Error("Unknown " + what);
}
}

/** The packs inside a jar with the files each would replace, as {dir: [[namespace, path]]}. names = entries of the jar. */
export function bundledPacks(names) {
    const out = {};
    for (const n of names) if (/.\/pack\.mcmeta$/.test(n)) out[n.slice(0, -"pack.mcmeta".length)] = [];
    for (const n of names) for (const dir of Object.keys(out)) {
        const m = n.startsWith(dir) && n.slice(dir.length).match(/^assets\/([a-z0-9_.-]+)\/(.+[^/])$/);
        if (m) out[dir].push([m[1], m[2]]);
    }
    for (const dir of Object.keys(out)) if (!out[dir].length) delete out[dir];
    return out;
}

export async function deepChecks(driver, {items, blocks, packs, modIds}, out) {
    const {ev, chat, ask, key, click, shot, sleep, waitEv, inWorld, log, worldMs} = driver;
    const page = (what, arg, ms = 60000) => ev(`(${deepPage})(${JSON.stringify(what)}, ${JSON.stringify(arg ?? null)})`, ms);
    const problems = out.problems = [], notes = out.notes = [];
    const only = process.env.DEEP_STEPS ? process.env.DEEP_STEPS.split(",") : null;
    const step = async (name, run) => {
        if (only && !only.includes(name)) return;
        const from = Date.now(), mark = log.length;
        try { await run(); } catch (e) { problems.push(name + ": " + String(e?.message || e).slice(0, 300)); }
        // Whatever went wrong, the next step starts in the world.
        if (!await ev(inWorld).catch(() => false)) {
            const left = await page("screen").catch(() => "?");
            // Something the step brought killed the player: that is play, not a fault. He respawns.
            if (left === "DeathScreen" && name !== "death") {
                notes.push("died during " + name);
                const again = (await ev(`(${screenProbe})("destinations")`).catch(() => null))?.buttons.find(b => b?.active && /Respawn/.test(b.label));
                if (again) { await click(...again.point); await waitEv(inWorld, 60000, "respawn").catch(() => {}); await sleep(1500); }
            }
            await page("close").catch(() => {}); await waitEv(inWorld, 15000, "the world").catch(() => {});
            if (!await ev(inWorld).catch(() => false)) { problems.push(name + ": not back in the world (" + left + ")"); }
        }
        (out.ms ||= {})[name] = Date.now() - from;
        (out.logLines ||= {})[name] = [mark, log.length];
    };
    const shots = {n:0}, picture = name => shots.n++ < 22 ? shot("deep-" + name) : null;
    await chat("/gamerule advance_time false"); await chat("/time set day"); await chat("/gamerule spawn_mobs false"); await chat("/difficulty easy"); await sleep(800);

    await chat("/gamemode creative"); await sleep(500);
    await step("items", async () => {
        const some = spread(items, 27);
        out.items = {all:items.length, given:some.length};
        if (!some.length) return;
        await chat("/clear @s"); await sleep(700);
        for (const id of some) { await chat("/give @s " + id + " 1"); await sleep(120); }
        let missing = some;
        for (let i = 0; i < 20 && missing.length; i++) { await sleep(700); const have = new Set((await page("inventory")).map(x => x.replace(/^\d+ /, ""))); missing = some.filter(x => !have.has(x)); }
        if (missing.length) { out.items.missing = missing; (missing.length > some.length / 4 ? problems : notes).push("items not in the inventory: " + missing.slice(0, 6).join(" ")); }
        await key("e", "KeyE", 69); await sleep(2500); await picture("items"); await key("Escape", "Escape", 27); await sleep(700);
        for (let i = 1; i <= Math.min(9, some.length); i++) {
            await key(String(i), "Digit" + i, 48 + i); await sleep(300);
            await driver.press("right", 150).catch(() => {});
            await sleep(300);
            const s = await page("screen");
            if (s) { (out.items.screens ||= []).push(s); await key("Escape", "Escape", 27); await sleep(500); if (await page("screen")) await page("close"); }
        }
    });
    await step("blocks", async () => {
        const some = spread([...blocks], 24);
        out.blocks = {all:blocks.length, set:some.length};
        if (!some.length) return;
        // By fixed places: an animal that pushes the player would move the ones it asks for, but not the blocks.
        const [px, py, pz] = (await ev("(s=>[s.x,s.y,s.z])(EaglerMods.getState())")).map(Math.floor), place = (x, y, z) => `${px + x} ${py + y} ${pz + z}`;
        await chat(`/fill ${place(-7, 4, 4)} ${place(7, 4, 12)} minecraft:stone`); await sleep(600);
        const stays = []; let at = 0;
        for (const id of some) {
            const x = (at % 8) * 2 - 7, z = 5 + Math.floor(at / 8) * 3; at++;
            await chat(`/setblock ${place(x, 5, z)} ${id}`); await sleep(180);
            stays.push([id, `block ${place(x, 5, z)} ${id}`]);
        }
        await sleep(1500); await picture("blocks");
        const gone = [];
        for (const [id, where] of stays) if (!await ask(where)) gone.push(id);
        out.blocks.stayed = some.length - gone.length;
        if (gone.length) { out.blocks.gone = gone; (gone.length > some.length * 0.6 && some.length > 3 ? problems : notes).push("blocks that did not stay: " + gone.slice(0, 6).join(" ")); }
        await chat(`/fill ${place(-7, 4, 4)} ${place(7, 6, 12)} minecraft:air`); await sleep(500);
    });
    await step("creatures", async () => {
        const all = await page("entities"), some = spread(all, 14);
        out.creatures = {all:all.length, summoned:0};
        if (!some.length) return;
        const mark = log.length;
        // Paintings and frames ask for the block they hang on; others ignore the tag.
        const at = (await ev("(s => [s.x, s.y, s.z])(EaglerMods.getState())")).map(Math.floor), hang = `{Pos:[${at[0] + 3}.5d,${at[1] + 1}d,${at[2] + 4}.5d],block_pos:[I;${at[0] + 3},${at[1] + 1},${at[2] + 4}]}`;
        for (const id of some) { await chat(`/summon ${id} ~3 ~1 ~4 ${hang}`); await sleep(350); }
        await sleep(3500); await picture("creatures");
        out.creatures.summoned = log.slice(mark).filter(l => /\[CHAT\].*Summoned new/.test(l)).length;
        if (out.creatures.summoned < some.length) notes.push(`${some.length - out.creatures.summoned} of ${some.length} creatures not summoned`);
        if (!out.creatures.summoned && some.length > 2) problems.push("no creature could be summoned");
        await chat("/kill @e[type=!minecraft:player]"); await sleep(1000);
    });
    await step("packs", async () => {
        const before = await page("packs"), ids = before.all.map(p => p.id);
        out.packs = {listed:before.all, used:{}};
        if (!packs.length) return;
        // The pack a folder became: its id names the folder.
        for (const {dir, files} of packs.slice(0, +(process.env.DEEP_PACKS || 10))) {
            const last = dir.replace(/\/$/, "").split("/").pop();
            const id = ids.find(x => x === last || x.endsWith(":" + last) || x.endsWith("/" + last)) || ids.find(x => x.includes(last));
            if (!id) { (out.packs.unlisted ||= []).push(last); continue; }
            if (before.chosen.includes(id)) { out.packs.used[id] = "already on"; continue; }
            await page("choose", [...before.chosen.filter(x => !packs.some(p => x.includes(p.dir.replace(/\/$/, "").split("/").pop()))), id]);
            await reload();
            const from = await page("sources", files.filter(f => !/\.(mcmeta|json|fsh|vsh|glsl)$/.test(f[1])).slice(0, 8).concat(files.slice(0, 2)));
            const own = Object.values(from).filter(x => x === id).length;
            out.packs.used[id] = own + " of " + Object.keys(from).length + " files";
            if (!own) problems.push("pack " + id + " is on, but the game does not use its files");
            await picture("pack-" + last.replace(/[^a-z0-9_-]/gi, ""));
        }
        if (Object.keys(out.packs.used).length) { await page("choose", before.chosen); await reload(); await listScreen(); }
    });
    async function reload() {
        await page("choose", (await page("packs")).chosen);
        await driver.rawKey("rawKeyDown", "F3", "F3", 114); await sleep(150); await key("t", "KeyT", 84); await driver.rawKey("keyUp", "F3", "F3", 114);
        for (let i = 0; i < 20 && !await page("busy"); i++) await sleep(150);
        await waitEv(`!(${deepPage})("busy")`, 120000, "the packs to load");
        await sleep(1200);
    }
    // What a player sees: Escape, Options, Resource Packs.
    async function listScreen() {
        const button = async label => { const s = await ev(`(${screenProbe})("destinations")`); return s?.buttons.find(b => b && b.active && b.label.startsWith(label)); };
        await key("Escape", "Escape", 27); await sleep(1200);
        for (const label of ["Options", "Resource Packs"]) { const b = await button(label); if (!b) { notes.push("no button " + label); break; } await click(...b.point); await sleep(1500); }
        out.packs.screen = await page("screen");
        await shot("deep-pack-screen");
        await page("close"); await sleep(800);
    }
    await step("keys", async () => {
        if (modIds.includes("voicechat")) {
            // Its setup guide opens on every key until it is answered.
            await page("press", "key.voice_chat"); await sleep(500); await page("release", "key.voice_chat"); await sleep(1500);
            for (let i = 0; i < 3; i++) { const b = (await ev(`(${screenProbe})("destinations")`))?.buttons.find(b => b?.active && /Skip|Finish/.test(b.label)); if (!b) break; await click(...b.point); await sleep(1500); }
            if (await page("screen")) { await key("Escape", "Escape", 27); await sleep(800); }
        }
        const mine = (await page("keys")).filter(k => !VANILLA_KEYS.has(k));
        out.keys = {names:mine, screens:{}};
        for (const k of mine.slice(0, 25)) {
            for (let again = 0; again < 2; again++) {
                await page("press", k); await sleep(350); await page("release", k); await sleep(450);
                const s = await page("screen");
                if (!s) continue;
                out.keys.screens[k] = s;
                await sleep(900); await picture("key-" + k.replace(/[^a-z0-9]+/gi, "-").slice(-30));
                await key("Escape", "Escape", 27); await sleep(700);
                if (await page("screen")) { await key("Escape", "Escape", 27); await sleep(700); }
                if (await page("screen")) { notes.push("Escape does not close " + s); await page("close"); await sleep(500); }
                break;
            }
            if (!await ev(inWorld)) throw Error("left the world after key " + k);
        }
    });
    await step("settings", async () => {
        out.settings = {};
        for (const m of (await page("mods")).filter(m => m.menu && modIds.includes(m.id)).slice(0, 4)) {
            let s;
            // From the pause menu: a settings screen may ask the screen behind it for things.
            await key("Escape", "Escape", 27); await sleep(900);
            try { s = await page("config", m.id); } catch (e) { problems.push("settings of " + m.id + ": " + e.message.slice(0, 250)); await page("close"); await sleep(500); continue; }
            out.settings[m.id] = s;
            if (!s) { notes.push(m.id + " has no settings screen without another mod"); await page("close"); await sleep(500); continue; }
            await sleep(2500); await picture("settings-" + m.id);
            const open = await page("screen");
            if (!open || open === "PauseScreen") problems.push("the settings screen of " + m.id + " closed by itself");
            await key("Escape", "Escape", 27); await sleep(900);
            if (await page("screen")) { await page("close"); await sleep(600); }
        }
    });
    await step("moving", async () => {
        await chat("/gamemode survival"); await chat("/effect give @s minecraft:resistance 60 4 true"); await sleep(400);
        const a = await ev("(s=>[s.x,s.y,s.z])(EaglerMods.getState())");
        for (const [k, c, v] of [["w", "KeyW", 87], ["d", "KeyD", 68], ["s", "KeyS", 83], ["a", "KeyA", 65]]) {
            await driver.rawKey("rawKeyDown", k, c, v); await sleep(1500); await driver.rawKey("keyUp", k, c, v); await sleep(200);
        }
        const b = await ev("(s=>[s.x,s.y,s.z])(EaglerMods.getState())");
        out.moved = {from:a, to:b};
        for (let i = 0; i < 4; i++) { await driver.press("left", 200); }
    });
    await chat("/gamerule keep_inventory true"); await sleep(300);
    await step("creative", async () => {
        // The tabs are filled when the inventory opens the first time.
        await chat("/gamemode creative"); await sleep(1200);
        await key("e", "KeyE", 69); await sleep(2500);
        const all = await page("tabs"); out.tabs = {all:all.length, opened:0};
        for (const t of all.slice(0, 12)) {
            if (!await page("tab", t)) { notes.push("no creative inventory, but " + await page("screen")); break; }
            await sleep(900); out.tabs.opened++;
            // Over the items, for their tooltips.
            for (const [x, y] of [[330, 260], [460, 260], [560, 330]]) { await driver.move(x, y); await sleep(200); }
            await picture("tab-" + t.replace(/[^a-z0-9]+/g, "-"));
        }
        await key("Escape", "Escape", 27); await sleep(700);
    });
    const where = () => ev("(s => [s.x, s.y, s.z, s.dimension])(EaglerMods.getState())");
    await step("worlds", async () => {
        const worlds = await page("worlds"), home = await where(); out.worlds = {all:worlds, been:[]};
        await chat("/gamemode spectator"); await sleep(600);
        const mine = worlds.filter(w => !w.startsWith("minecraft:")).slice(0, 3);
        for (const w of ["minecraft:overworld", "minecraft:the_nether", "minecraft:the_end", ...mine]) {
            await chat(`/execute in ${w} run tp @s ${w === "minecraft:the_end" ? "0 90 0" : w === "minecraft:overworld" ? "2500 130 -1800" : "300 80 300"}`);
            const short = w.slice(w.indexOf(":") + 1);
            await waitEv(`(s => !!s && s.inWorld && !!s.player && !(s.screenName || s.screen) && String(s.dimension).includes(${JSON.stringify(short)}))(EaglerMods.getState())`, 90000, "arriving in " + w);
            await sleep(7000); out.worlds.been.push(w); await picture("world-" + short.replace(/[^a-z0-9]+/g, "-"));
        }
        await chat(`/execute in minecraft:overworld run tp @s ${home.slice(0, 3).map(n => n.toFixed(2)).join(" ")}`);
        await waitEv('String(EaglerMods.getState().dimension).includes("overworld")', 90000, "coming home"); await sleep(3000);
        await chat("/gamemode survival"); await sleep(500);
    });
    // Land of the mod's own: some of its biomes are looked for, and the player goes there.
    await step("biomes", async () => {
        const all = await page("biomes"); out.biomes = {all:all.length, found:{}};
        if (!all.length) return;
        await chat("/gamemode spectator"); await sleep(600);
        for (const id of spread(all, 5)) {
            let at = null, dim = "";
            for (dim of ["overworld", "the_nether", "the_end"]) {
                const from = log.length;
                await chat(`/execute in minecraft:${dim} positioned 0 80 0 run locate biome ${id}`);
                let line = null;
                for (let i = 0; i < 400 && !line; i++) { await sleep(500); line = log.slice(from).find(l => l.includes(id) && /\[CHAT\].*(The nearest|Could not find a biome)/.test(l)); }   // a far one takes minutes
                at = line?.match(/\[(-?\d+), (-?\d+|~), (-?\d+)\]/);
                if (at) break;
            }
            if (!at) { out.biomes.found[id] = "not near the middle of a world"; continue; }
            const [x, y, z] = [+at[1], at[2] === "~" ? 100 : Math.max(+at[2], dim === "overworld" ? 100 : 60), +at[3]];
            await chat(`/execute in minecraft:${dim} run tp @s ${x} ${y} ${z} 0 30`);
            await waitEv(`(s => !!s && s.inWorld && Math.abs(s.x - ${x}) < 3 && Math.abs(s.z - ${z}) < 3)(EaglerMods.getState())`, 90000, "arriving in " + id);
            await sleep(9000);
            // What is located is the nearest cell, so always one at a border.
            let cell = null;
            for (let i = 0; i < 90 && !cell; i++) { cell = await page("biomeAt", [x, at[2] === "~" ? y : +at[2], z]); if (!cell) await sleep(1000); }
            if (!cell) { out.biomes.found[id] = "the land there did not arrive"; problems.push("the land at " + id + " did not arrive in 90 s"); continue; }
            out.biomes.found[id] = cell === id ? dim : "the land there is " + cell;
            if (cell !== id) problems.push(`${id} was located, but ${cell} is there`);
            await picture("biome-" + id.replace(/[^a-z0-9]+/g, "-"));
        }
        if (!Object.values(out.biomes.found).some(x => /^(overworld|the_)/.test(x))) notes.push("none of the mod's biomes lies near the middle of a world");
        await chat("/execute in minecraft:overworld run tp @s 0 120 0"); await sleep(4000);
        await chat("/execute at @s positioned over motion_blocking run tp @s ~ ~ ~"); await chat("/gamemode survival"); await sleep(800);
    });
    await step("fight", async () => {
        await chat("/effect give @s minecraft:resistance 40 4 true"); await chat("/time set midnight");
        for (const m of ["zombie", "skeleton", "spider"]) await chat(`/summon minecraft:${m} ~2 ~ ~2`);
        await chat("/give @s minecraft:iron_sword"); await sleep(1500);
        for (let i = 0; i < 5; i++) { await driver.press("left", 120); await sleep(300); }
        await chat("/summon minecraft:creeper ~3 ~ ~3 {ignited:1b}"); await chat("/summon minecraft:tnt ~5 ~ ~ {fuse:20}"); await chat("/summon minecraft:lightning_bolt ~6 ~ ~6");
        await sleep(5000); await chat("/time set day"); await chat("/kill @e[type=!minecraft:player]"); await sleep(800);
    });
    await step("death", async () => {
        await chat("/gamemode survival"); await chat("/effect clear @s"); await sleep(500);
        await chat("/kill @s");
        // Hardcore Revival keeps a fallen player waiting for help instead, which is all it is for.
        if (modIds.includes("hardcorerevival")) { await sleep(4000); await picture("death"); await chat("/effect give @s minecraft:instant_health 1 5"); notes.push("no death screen with Hardcore Revival"); return; }
        const from = Date.now();
        await waitEv(`/Death/.test((${deepPage})("screen"))`, 60000, "the death screen");
        out.deathMs = Date.now() - from;
        if (out.deathMs > 10000) notes.push("the server took " + Math.round(out.deathMs / 1000) + " s to answer");
        await sleep(2500); await picture("death");
        const again = (await ev(`(${screenProbe})("destinations")`))?.buttons.find(b => b?.active && /Respawn/.test(b.label));
        if (!again) throw Error("no Respawn button");
        await click(...again.point);
        await waitEv(inWorld, 60000, "respawn"); await sleep(1500); out.respawned = true;
    });
    for (const id of modIds) if (Object.hasOwn(TRIALS, id)) await step("trial", async () => {
        out.trial = {};
        problems.push(...await TRIALS[id]({...driver, page}, Object.defineProperty(out.trial, "reload", {value:reload})));
    });
    await step("rejoin", async () => {
        const bag = await page("inventory"), had = bag.length;
        out.rejoin = {had};
        await reopenWorld(driver, out.rejoin);
        for (let i = 0; i < 10; i++) { out.rejoin.have = (await page("inventory")).length; if (out.rejoin.have >= had) break; await sleep(1000); }
        if (out.rejoin.have < had) {
            const now = await page("inventory");
            out.rejoin.lost = bag.filter(x => { const i = now.indexOf(x); if (i >= 0) now.splice(i, 1); return i < 0; });
            problems.push(`after rejoining ${out.rejoin.have} of ${had} stacks are left, without ${out.rejoin.lost.slice(0, 6).join(" ")}`);
        }
    });
    // Crashes the game survived: a player sees a stutter, a frozen picture or a feature that stopped.
    const crashes = new Map();
    for (const l of log) {
        const m = !/reviewed/.test(l) && l.match(/frame attempt \d+ failed|server tick failed|Background task uncaught exception[^:]*: .*|loop in .* ran \d+ ms .*aborted|Ticking (?:block )?entity|ReportedException: .*|Inspector\.targetCrashed|memory access out of bounds|Maximum call stack size exceeded|RuntimeError: .*/);
        if (m) { const k = m[0].replace(/\d+/g, "#").slice(0, 220); crashes.set(k, (crashes.get(k) || 0) + 1); }
    }
    if (crashes.size) { out.crashes = [...crashes].slice(0, 12); problems.push("crashes in the log: " + out.crashes.map(c => c[1] + "x " + c[0]).join(" | ").slice(0, 500)); }
    // How long the client was behind the server at worst.
    out.behindMs = log.reduce((m, l) => Math.max(m, +(l.match(/receive loop starved ~(\d+)ms/)?.[1] || 0)), 0);
    if (out.behindMs > 10000) notes.push("the client was " + Math.round(out.behindMs / 1000) + " s behind the server");
    out.ok = !problems.length;
}
