import assert from "node:assert/strict";
import test from "node:test";
import {checkFullscreen,provesFullscreen} from "./fullscreen.mjs";

// A page whose option goes round the mod's modes; enters says which of them the browser takes to fullscreen.
function page(enters) {
    const modes=["Off","Exclusive","Borderless","Windowed"]; let at=0;
    return {shot:async()=>{},sleep:async()=>{},key:async()=>{},click:async x=>{if(x===3)at=(at+1)%4;},
        waitEv:async expr=>expr.includes('"Options"')?{point:[1,1]}:expr.includes('"Video Settings"')?{point:[2,2]}:{label:"Fullscreen: "+modes[at],point:[3,3]},
        ev:async expr=>expr.includes("fullscreenElement")?enters.includes(modes[at]):expr.includes("innerWidth, innerHeight")?[1024,768]:true};
}

test("the mode counts only when the browser was in fullscreen with it and left it again",async()=>{
    const good=await checkFullscreen(page(["Exclusive","Borderless"]),"Borderless");
    assert.equal(good.works,true);
    assert.deepEqual(good.steps.map(s=>s.label.slice(12)),["Off","Exclusive","Borderless","Windowed","Off"]);
    assert.equal((await checkFullscreen(page(["Exclusive"]),"Borderless")).works,false);
    assert.equal((await checkFullscreen(page(["Off","Exclusive","Borderless"]),"Borderless")).works,false);
    assert.equal(provesFullscreen([{label:"Fullscreen: Off",fullscreen:false},{label:"Fullscreen: Borderless",fullscreen:true}],"Borderless"),false);
});
