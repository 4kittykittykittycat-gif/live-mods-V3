import assert from "node:assert/strict";
import test from "node:test";
import {playerSetup} from "./player_setup.mjs";
import {answerWelcome} from "./screen_probe.mjs";

test("a mod's set-up follows its slug and the slugs of its libraries", () => {
    assert.deepEqual(playerSetup(["ct-overhaul-village"]).libraries, ["cloth-config"]);
    assert.deepEqual(playerSetup(["cloth-config", "ct-overhaul-village"]).libraries, []);
    assert.equal(playerSetup(["drippy-loading-screen"], ["konkrete", "fancymenu"]).titleClicks.length, 1);
    assert.equal(playerSetup(["plasmo-voice"]).storage["webcraft.voiceRelay"], "ws://127.0.0.1:8788");
    assert.deepEqual(playerSetup(["jei", "constructor"]), {libraries:[], storage:{}, voiceRelay:false, gamepad:false, titleClicks:[]});
});

test("a greeting before the title gets Escape first, then its button", async () => {
    const run = async (closesOnEscape) => {
        let open = true; const done = [];
        const answered = await answerWelcome({probe:async () => open ? {title:"Hi", buttons:[{label:"Website",active:true,point:[1,1]},{label:"Proceed",active:true,point:[2,2]}]} : null,
            click:async (...p) => { done.push(p); open = false; }, sleep:async () => {}, escape:async () => { open = !closesOnEscape; }});
        return [answered, done];
    };
    assert.deepEqual(await run(true), [["Escape"], []]);
    assert.deepEqual(await run(false), [["Escape", "Proceed"], [[2, 2]]]);
});
