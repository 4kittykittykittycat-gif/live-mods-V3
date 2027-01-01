import {reopenWorld} from "./storage.mjs";

// --commands FILE: a list of steps played in order. "/say x" sends a command, {"if":"..."} requires a passing
// /execute if, {"wait":ms}, {"shot":"name"} and {"reopen":true} do what they say.
export function readCommands(steps) {
    if (!Array.isArray(steps) || !steps.length) throw Error("Expected a list of commands");
    for (const s of steps) {
        const [[key,value]=[],...rest] = typeof s==="string" ? [["command",s]] : Object.entries(s || {});
        const fits = {command:/^\//,if:/./,shot:/^[a-z0-9-]+$/}[key];
        if (rest.length || !(fits ? typeof value==="string" && fits.test(value) : key==="wait" ? Number.isFinite(value) && value>=0 : key==="reopen" && value===true))
            throw Error("Unknown step "+JSON.stringify(s));
    }
    return steps;
}

export async function runCommands(driver,steps,report) {
    for (const s of steps) {
        const entry = typeof s==="string" ? {command:s} : {...s};
        report.push(entry);
        if (entry.command) { await driver.chat(entry.command); await driver.sleep(300); }
        else if (entry.if) {
            entry.passed = await driver.ask(entry.if);
            if (!entry.passed) throw Error("Test failed: "+entry.if);
        } else if (entry.shot) await driver.shot(entry.shot);
        else if (entry.reopen) await reopenWorld(driver,entry.world={});
        else await driver.sleep(entry.wait);
    }
}
