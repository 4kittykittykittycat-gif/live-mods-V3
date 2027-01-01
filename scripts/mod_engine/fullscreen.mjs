// A mod with a fullscreen mode of its own (Cubes Without Borders): choose it in the game's Video Settings with the mouse,
// as a player does, and ask the browser whether the page is in fullscreen. Then switch it off again the same way.

/** Runs in the page: the buttons one can see, also those inside lists. */
export function seenButtons(r = globalThis.__minecraftEngineSite.engine.runtime) {
    const mc = "net/minecraft/client/Minecraft", gui = "net/minecraft/client/gui/", base = gui + "screens/Screen";
    const widget = gui + "components/AbstractWidget", holder = gui + "components/events/ContainerEventHandler", LIST = "java/util/List";
    const call = (o, name, desc = "()I", args = []) => r.invokeVirtual(o, name, desc, args);
    const client = r.invokeStatic(mc, "getInstance", "()L" + mc + ";", []);
    const screen = call(r.getField(client, mc, "gui", "L" + gui + "Gui;"), "screen", "()L" + base + ";");
    if (!screen) return null;
    const width = r.getField(screen, base, "width", "I"), height = r.getField(screen, base, "height", "I"), found = [];
    const look = (o, top, bottom) => {
        if (r.isInstanceOf(o, widget)) {
            if (!r.getField(o, widget, "visible", "Z")) return;
            const y = call(o, "getY"), h = call(o, "getHeight"), x = call(o, "getX") + call(o, "getWidth") / 2;
            if (r.isInstanceOf(o, gui + "components/AbstractButton")) {
                const text = r.invokeInterface(call(o, "getMessage", "()Lnet/minecraft/network/chat/Component;"), "net/minecraft/network/chat/Component", "getString", "()Ljava/lang/String;", []);
                if (y >= top && y + h <= bottom) found.push({label:String(text), active:!!r.getField(o, widget, "active", "Z"),
                    point:[Math.round(x * innerWidth / width), Math.round((y + h / 2) * innerHeight / height)]});
                return;
            }
            top = Math.max(top, y); bottom = Math.min(bottom, y + h);
        }
        if (!r.isInstanceOf(o, holder)) return;
        const all = r.invokeInterface(o, holder, "children", "()L" + LIST + ";", []);
        for (let i = 0, n = r.invokeInterface(all, LIST, "size", "()I", []); i < n; i++) look(r.invokeInterface(all, LIST, "get", "(I)Ljava/lang/Object;", [i]), top, bottom);
    };
    look(screen, 0, height);
    return found;
}

/** Whether what was seen proves it: fullscreen with the mod's mode chosen, and none once it is off. */
export const provesFullscreen = (steps, mode) => {
    const on = steps.findIndex(s => s.label.endsWith(": " + mode) && s.fullscreen);
    return on >= 0 && !steps[0].fullscreen && steps.slice(on + 1).some(s => /: off$/i.test(s.label) && !s.fullscreen);
};

export async function checkFullscreen({ev, waitEv, click, key, sleep, shot}, mode) {
    const button = start => waitEv(`(all => all && all.find(b => b.active && b.label.startsWith(${JSON.stringify(start)})))((${seenButtons})())`, 30000, "button " + start);
    const steps = [], look = async () => {
        const b = await button("Fullscreen: ");
        steps.push({label:b.label, fullscreen:await ev("!!document.fullscreenElement"), size:await ev("[innerWidth, innerHeight]")});
        return b;
    };
    await key("Escape", "Escape", 27); await sleep(1500);
    await click(...(await button("Options")).point); await sleep(1000);
    await click(...(await button("Video Settings")).point); await sleep(1500);
    let b = await look(), seen = false;
    for (let i = 0; i < 8 && !(seen && /: off$/i.test(b.label)); i++) {
        await click(...b.point); await sleep(2500);
        b = await look();
        if (!seen && b.label.endsWith(": " + mode)) { seen = true; await shot("fullscreen"); }
    }
    await shot("fullscreen-off");
    for (let i = 0; i < 3; i++) { await key("Escape", "Escape", 27); await sleep(700); if (await ev(`(${seenButtons})() === null`)) break; }
    return {mode, steps, works:provesFullscreen(steps, mode)};
}
