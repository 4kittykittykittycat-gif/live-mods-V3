// The Gamepad API behind sdl-java's interface: pads come and go as events, the browser's layout becomes SDL's.
import assert from "node:assert/strict";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const P = "dev/isxander/sdl/", L = n => "L" + P + n + ";", ID = L("SdlJoystickId");

function setup() {
    const j = jdk(), pads = [], shakes = [], seen = [];
    j.ctx.navigator = {getGamepads: () => pads};
    // The interface's records, as the mod's own jar has them
    const record = (name, d, ...fields) => j.rt.registerNativeClass(P + name, {engine: true, methods: Object.fromEntries([["<init>(" + d.join("") + ")V", function(...a) { fields.forEach((f, i) => { this["_" + f] = a[i]; }); }],
        ...fields.map((f, i) => [f + "()" + d[i], function() { return this["_" + f]; }])])});
    record("SdlJoystickId", ["I"], "value"); record("SdlPropertiesId", ["I"], "value"); record("SdlGuid", ["[B"], "data");
    for (const h of ["SdlGamepadHandle", "SdlJoystickHandle", "SdlIoStreamHandle"]) record(h, ["J"], "address");
    j.rt.registerNativeClass(P + "SdlRefs$IntRef", {engine: true, fields: {value: 0}});
    record("SdlEvent", ["I", "J", L("SdlEvent$EventData")], "type", "timestamp", "data");
    for (const e of ["GamepadDevice", "JoyDevice"]) record("SdlEvent$" + e, [ID], "which");
    for (const e of ["GamepadAxis", "JoyAxis"]) record("SdlEvent$" + e, [ID, "B", "S"], "which", "axis", "value");
    for (const e of ["GamepadButton", "JoyButton"]) record("SdlEvent$" + e, [ID, "B", "Z"], "which", "button", "down");
    j.rt.registerNativeClass(P + "SdlCallbacks$EventFilter", {engine: true, isInterface: true});
    j.rt.registerNativeClass("test/Watch", {engine: true, interfaces: [P + "SdlCallbacks$EventFilter"], methods: {["filter(" + L("SdlPointer") + L("SdlEvent") + ")Z"](p, e) {
        const d = e._data; seen.push([e._type, ...(d._axis !== undefined ? [d._axis, d._value] : d._button !== undefined ? [d._button] : [d._which._value])]); return 1;
    }}});
    const sdl = j.call(j.make(P + "ffm/SdlFfmLoader()V"), "create()" + L("Sdl"));
    j.call(sdl, "SDL_AddEventWatch(" + L("SdlCallbacks$EventFilter") + L("SdlPointer") + ")Z", {__cls: "test/Watch"}, null);
    const pad = (id, mapping, buttons, axes) => ({index: 0, connected: true, id, mapping, axes: Array(axes).fill(0), buttons: Array.from({length: buttons}, () => ({pressed: false, value: 0})),
        vibrationActuator: {effects: ["dual-rumble"], playEffect: (...a) => { shakes.push(a); return Promise.resolve(); }, reset: () => Promise.resolve()}});
    return {j, sdl, pads, shakes, pad, pump: () => { seen.length = 0; j.call(sdl, "SDL_PumpEvents()V"); return seen.slice(); }};
}

test("a pad arrives, is read in SDL's layout once it is open, and leaves", () => {
    const {j, sdl, pads, shakes, pad, pump} = setup();
    assert.equal(j.call(sdl, "SDL_Init(I)Z", 0x2000), 1);
    assert.deepEqual(pump(), []);
    pads[0] = pad("Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)", "standard", 17, 4);
    assert.deepEqual(pump(), [[0x605, 1], [0x653, 1]]);
    const ids = j.call(sdl, "SDL_GetJoysticks()[" + ID); assert.equal(ids.length, 1);
    assert.equal(j.call(sdl, "SDL_IsGamepad(" + ID + ")Z", ids[0]), 1);
    pads[0].buttons[0].pressed = true;
    assert.deepEqual(pump(), [], "a closed pad says nothing");
    const h = j.call(sdl, "SDL_OpenGamepad(" + ID + ")" + L("SdlGamepadHandle"), ids[0]), H = "(" + L("SdlGamepadHandle");
    assert.equal(h._address, 1n);
    pads[0].buttons[7] = {pressed: true, value: 1}; pads[0].buttons[9].pressed = true; pads[0].axes[1] = -1;
    assert.deepEqual(pump(), [[0x650, 1, -32768], [0x650, 5, 32767], [0x651, 0], [0x651, 6], [0x65A, 1]]);
    pads[0].buttons[0].pressed = false;
    assert.deepEqual(pump(), [[0x652, 0], [0x65A, 1]]);
    assert.deepEqual(pump(), []);
    assert.equal(j.rt.asJsString(j.call(sdl, "SDL_GetGamepadName" + H + ")Ljava/lang/String;", h)), "Xbox 360 Controller");
    assert.equal(j.call(sdl, "SDL_GetGamepadVendor" + H + ")S", h), 0x45e);
    assert.equal(j.rt.asJsString(j.call(sdl, "SDL_GUIDToString(" + L("SdlGuid") + ")Ljava/lang/String;", j.call(sdl, "SDL_GetGamepadGUIDForID(" + ID + ")" + L("SdlGuid"), ids[0]))), "030000005e0400008e02000000000000");
    assert.deepEqual([5, 12, 20, 15].map(b => j.call(sdl, "SDL_GamepadHasButton" + H + "I)Z", h, b)), [1, 1, 0, 0]);
    assert.equal(j.call(sdl, "SDL_RumbleGamepad" + H + "SSI)Z", h, -1, 0, 250), 1);
    assert.deepEqual(JSON.parse(JSON.stringify(shakes)), [["dual-rumble", {duration: 250, strongMagnitude: 1, weakMagnitude: 0}]]);
    assert.equal(j.call(sdl, "SDL_RumbleGamepadTriggers" + H + "SSI)Z", h, -1, 0, 250), 0);
    const ref = {__cls: P + "SdlRefs$IntRef", value: 7};
    assert.equal(j.call(sdl, "SDL_GetGamepadPowerInfo" + H + L("SdlRefs$IntRef") + ")I", h, ref), 0);
    assert.equal(ref.value, -1);
    pads[0] = null;
    assert.deepEqual(pump(), [[0x654, 1], [0x606, 1]]);
});

test("a pad the browser does not know stays a joystick", () => {
    const {j, sdl, pads, pad, pump} = setup();
    pads[0] = pad("0079-0006-Generic USB Joystick", "", 12, 6);
    assert.deepEqual(pump(), [[0x605, 1]]);
    const id = j.call(sdl, "SDL_GetJoysticks()[" + ID)[0];
    assert.equal(j.call(sdl, "SDL_OpenGamepad(" + ID + ")" + L("SdlGamepadHandle"), id)._address, 0n);
    const h = j.call(sdl, "SDL_OpenJoystick(" + ID + ")" + L("SdlJoystickHandle"), id), H = "(" + L("SdlJoystickHandle");
    assert.deepEqual(["Axes", "Buttons", "Hats"].map(k => j.call(sdl, `SDL_GetNumJoystick${k}${H})I`, h)), [6, 12, 0]);
    pads[0].buttons[11].pressed = true; pads[0].axes[5] = 0.5;
    assert.deepEqual(pump(), [[0x600, 5, 16384], [0x603, 11], [0x608, 1]]);
});
