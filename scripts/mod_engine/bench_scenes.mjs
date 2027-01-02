// How long the page's own thread works on a frame, in scenes that are the same every time.

/** Runs before the page's scripts: notes the time each animation frame keeps the thread, and the time between frames. */
export const FRAME_TIMES = `(() => {
    const real = window.requestAnimationFrame.bind(window); let last = 0;
    const F = window.__frames = {work:[], gap:[]};
    window.requestAnimationFrame = f => real(t => {
        const a = performance.now(); if (last) F.gap.push(a - last); last = a;
        try { return f(t); } finally { F.work.push(performance.now() - a); }
    });
})()`;

export function spreadOf(list) {
    const a = [...list].sort((x, y) => x - y), at = q => +(a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0).toFixed(2);
    return {n:a.length, p50:at(.5), p90:at(.9), p99:at(.99), max:at(1)};
}

/** Where the time went: per frame in ms, with what runs in mods' background threads apart, and the heaviest methods. */
export function summary(profile, names, frames) {
    const nodes = new Map(profile.nodes.map(n => [n.id, n])), up = new Map();
    for (const n of profile.nodes) for (const c of n.children || []) up.set(c, n.id);
    const label = n => { const f = n.callFrame.functionName; return names[f] || (/^wasm-function|^wasm-to-js$|^js-to-wasm/.test(f) ? "wasm" : f || "(anon)"); };
    const self = new Map(), total = new Map(), background = new Map(); let busy = 0, bg = 0;
    const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    profile.samples.forEach((id, i) => {
        const dt = profile.timeDeltas[i]; let n = nodes.get(id);
        const own = label(n); if (own === "(idle)" || own === "(program)") return;
        busy += dt; add(self, own, dt);
        const seen = new Set(); let inBg = false;
        for (let x = id; x !== undefined; x = up.get(x)) { const k = label(nodes.get(x)); seen.add(k); if (k === "runBgFiber") inBg = true; }
        for (const k of seen) add(total, k, dt);
        if (inBg) { bg += dt; for (const k of seen) if (k.includes("/") || k === own) add(background, k, dt); }
    });
    const top = (m, n, only = () => true) => Object.fromEntries([...m].filter(([k]) => only(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / 1000 / frames).toFixed(2)]));
    return {ms:+(busy / 1000 / frames).toFixed(2), background:+(bg / 1000 / frames).toFixed(2), self:top(self, 25), mods:top(total, 40, k => k.includes("/") && !/^net\/minecraft\/[^$]*$/.test(k)), inBackground:top(background, 15)};
}

export async function benchScenes({ev, say, sleep, shot, chord, startProfile, finishProfiling, throttle, scale}) {
    const out = {};
    const rate = +(process.env.BENCH_THROTTLE || 1), ms = +(process.env.BENCH_MS || 20000);
    const scene = async (name, during) => {
        if (rate > 1) await throttle(rate);
        await ev("__frames.work.length = __frames.gap.length = 0"); await startProfile("bench-" + name);
        await during();
        const f = await ev("({work:__frames.work.slice(), gap:__frames.gap.slice()})");
        const {profile, names} = await finishProfiling();
        if (rate > 1) await throttle(1);
        out[name] = {work:spreadOf(f.work), gap:spreadOf(f.gap), ...summary(profile, names, Math.max(1, f.work.length))}; await shot("bench-" + name);
    };
    for (const c of ["/gamerule minecraft:spawn_mobs false", "/gamerule minecraft:advance_time false", "/time set day", "/weather clear", "/gamemode creative", "/kill @e[type=!player]"]) { await say(c); await sleep(300); }
    await scale(+(process.env.BENCH_SCALE || 0.3));
    await sleep(+(process.env.BENCH_WAIT || 40000));   // the land around is there
    // A moment of walking: a player who does nothing for a minute gets fewer frames.
    await chord(["W"], () => sleep(300), false);
    await scene("still", () => sleep(ms));
    await scene("walk", () => chord(["W", "Space"], () => sleep(ms), false));
    // An arena in the air, all of it in view.
    await say("/execute at @s run fill ~-12 200 ~-2 ~12 204 ~22 minecraft:glass hollow"); await sleep(1500);
    await say("/execute at @s run fill ~-11 204 ~-1 ~11 204 ~21 minecraft:air"); await sleep(1500);
    await say("/execute at @s run tp @s ~ 201 ~ 0 15"); await sleep(3000);
    for (let i = 0; i < 40; i++) { await say(`/execute at @s run summon minecraft:${["husk", "creeper", "cow", "sheep"][i % 4]} ~${(i % 10) * 2 - 9} ~ ~${6 + Math.floor(i / 10) * 3} {PersistenceRequired:1b}`); await sleep(120); }
    await sleep(6000);
    await scene("crowd", () => sleep(ms));
    await say("/kill @e[type=!player]"); await sleep(1500);
    return out;
}
