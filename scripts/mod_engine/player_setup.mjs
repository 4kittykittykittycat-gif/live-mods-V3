// What a player has to do by hand before a few mods can be used at all. Keyed by mod slug or mod id.
//   libraries     mods the jar needs but declares nowhere; a desktop game without them fails the same way
//   storage       settings of the page (localStorage), set before the game starts
//   voiceRelay    start scripts/voice_relay.mjs for the run, as the voice mods need one
//   titleClicks   clicks on a window the mod draws over the title, in the 1024x768 page
// An entry says why. It never hides an error: whatever is logged still counts.
export const PLAYER_SETUP = {
    // CTOVFabric.onInitialize calls AutoConfig.register first. Neither fabric.mod.json nor Modrinth names Cloth Config.
    "ct-overhaul-village":{libraries:["cloth-config"]},
    // "Welcome to FancyMenu!" takes every click until its X is pressed (PiPWindow.setBlockMinecraftScreenInputs).
    "fancymenu":{titleClicks:[[804,257]]},
    // The page's far terrain stands in for both. Alone they start no mod engine, which the rest of the check asks things of.
    "bobby":{libraries:["fabric-api"]},
    "distanthorizons":{libraries:["fabric-api"]},
    "plasmo-voice":{voiceRelay:true},
    "simple-voice-chat":{voiceRelay:true}
};

const RELAY_PORT = 8788;

export function playerSetup(slugs, ids = []) {
    const out = {libraries:[], storage:{}, voiceRelay:false, titleClicks:[]};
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
        out.titleClicks.push(...one.titleClicks || []);
    }
    return out;
}
