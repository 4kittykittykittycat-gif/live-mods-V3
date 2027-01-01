// What a player has to do by hand before a few mods can be used at all. Keyed by mod slug or mod id.
//   libraries     mods the jar needs but declares nowhere; a desktop game without them fails the same way
//   storage       settings of the page (localStorage), set before the game starts
//   voiceRelay    start scripts/voice_relay.mjs for the run, as the voice mods need one
//   gamepad       a controller for the page, plugged in once the world is there
//   titleClicks   clicks on a window the mod draws over the title, in the 1024x768 page
//   fullscreen    the mode the mod adds to the Fullscreen option, which is chosen and left again (fullscreen.mjs)
// An entry says why. It never hides an error: whatever is logged still counts.
export const PLAYER_SETUP = {
    // CTOVFabric.onInitialize calls AutoConfig.register first. Neither fabric.mod.json nor Modrinth names Cloth Config.
    "ct-overhaul-village":{libraries:["cloth-config"]},
    // "Welcome to FancyMenu!" takes every click until its X is pressed (PiPWindow.setBlockMinecraftScreenInputs).
    "fancymenu":{titleClicks:[[804,257]]},
    // The page's far terrain stands in for both. Alone they start no mod engine, which the rest of the check asks things of.
    "bobby":{libraries:["fabric-api"]},
    "distanthorizons":{libraries:["fabric-api"]},
    "controlify":{gamepad:true},
    // A page in fullscreen has no borders and no title bar, which is all this mod is for.
    "cubes-without-borders":{fullscreen:"Borderless"},
    "plasmo-voice":{voiceRelay:true},
    "simple-voice-chat":{voiceRelay:true}
};

const RELAY_PORT = 8788;

export function playerSetup(slugs, ids = []) {
    const out = {libraries:[], storage:{}, voiceRelay:false, gamepad:false, titleClicks:[]};
    for (const name of new Set([...slugs, ...ids])) {
        const one = Object.hasOwn(PLAYER_SETUP,name) && PLAYER_SETUP[name];
        if (!one) continue;
        for (const slug of one.libraries || [])
            if (!slugs.includes(slug) && !out.libraries.includes(slug)) out.libraries.push(slug);
        Object.assign(out.storage, one.storage);
        if (one.voiceRelay) {
            out.voiceRelay = true;
            out.storage["webcraft.voiceRelay"] = "ws://127.0.0.1:" + RELAY_PORT;
        }
        if (one.gamepad) out.gamepad = true;
        if (one.fullscreen) out.fullscreen = one.fullscreen;
        out.titleClicks.push(...one.titleClicks || []);
    }
    return out;
}

// A standard controller as the browser would report one. __pad is null until it is plugged in.
export function virtualPad() {
    let pad = null;
    globalThis.__pad = {
        plug() { pad = {index:0, connected:true, id:"Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)", mapping:"standard", timestamp:performance.now(),
            axes:[0,0,0,0], buttons:Array.from({length:17}, () => ({pressed:false,touched:false,value:0}))}; },
        axis(i, v) { pad.axes[i] = v; },
        button(i, on) { pad.buttons[i] = {pressed:on,touched:on,value:on ? 1 : 0}; }
    };
    Object.defineProperty(Navigator.prototype, "getGamepads", {configurable:true, value:() => [pad, null, null, null]});
}
