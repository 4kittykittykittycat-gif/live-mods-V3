import assert from "node:assert/strict";
import test from "node:test";
import {playerSetup} from "./player_setup.mjs";
import {welcomeButton} from "./screen_probe.mjs";

test("a mod's set-up follows its slug and the slugs of its libraries", () => {
    assert.deepEqual(playerSetup(["ct-overhaul-village"]).libraries, ["cloth-config"]);
    assert.deepEqual(playerSetup(["cloth-config", "ct-overhaul-village"]).libraries, []);
    assert.equal(playerSetup(["drippy-loading-screen"], ["konkrete", "fancymenu"]).titleClicks.length, 1);
    assert.equal(playerSetup(["plasmo-voice"]).storage["webcraft.voiceRelay"], "ws://127.0.0.1:8788");
    assert.deepEqual(playerSetup(["jei", "constructor"]), {libraries:[], storage:{}, voiceRelay:false, gamepad:false, titleClicks:[]});
});

test("only one clear way forward is pressed on a welcome screen", () => {
    const b = (label, active = true) => ({label, active, point:[label.length, 1]});
    assert.deepEqual(welcomeButton({buttons:[b("Open Website"), b("Proceed")]}), [7, 1]);
    assert.equal(welcomeButton({buttons:[b("Download"), b("Accept all")]}), null);
    assert.equal(welcomeButton({buttons:[b("Next"), b("Done")]}), null);
    assert.equal(welcomeButton({buttons:[b("Continue", false)]}), null);
    assert.equal(welcomeButton(null), null);
});
