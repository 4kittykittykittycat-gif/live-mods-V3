// Puts the results of weave_corpus.mjs together: report.json for tools, report.md to read. What also fails with Mojang's
// own classes fails on a desktop too and is kept apart.
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";

const SIDES=["client","server"];
const short=name=>String(name).replace(/^net\/minecraft\//,"").replace(/^.*\/(?=[^/]+$)/,"");
const count=(map,key,n=1)=>map.set(key,(map.get(key)||0)+n);

/** What of a result belongs to the target itself: its own files and what they carry, without the parts of Fabric API. */
function ownMods(plan) {
    const own=new Set(),by=new Map(plan.mods.map(m=>[m.id,m]));
    for (const m of plan.mods) {
        for (let at=m;at;at=by.get(at.parent)) if (plan.own.includes(at.jar)) { own.add(m.id); break; }
    }
    if (plan.slug!=="fabric-api") for (const id of [...own]) if (/^fabric-(?!language)[a-z0-9-]+-v\d+$|^fabric-api(-base)?$/.test(id)) own.delete(id);
    return own;
}

/** One line for each thing that went wrong, the same on both sides only once. */
function problems(results) {
    const rows=new Map();
    const add=(side,kind,item,key)=>{
        const k=[kind,...key].join("|"),old=rows.get(k);
        if (old) { if (!old.sides.includes(side)) old.sides.push(side); return; }
        rows.set(k,{kind,sides:[side],...item});
    };
    for (const {side,result:r} of results) {
        for (const f of r.failures) {
            const desktop=f.desktop && f.desktop!=="fits" && f.desktop!=="no such class";
            add(side,desktop ? "desktop" : f.required ? "required" : "soft",{mod:f.mod,config:f.config,mixin:f.mixin,target:f.target && f.target.replace(/\./g,"/"),
                phase:f.phase,message:f.message,error:f.error,desktop:f.desktop,lost:r.lost && r.lost[f.config]},[f.mixin,f.target,f.message]);
        }
        for (const s of r.silent) add(side,s.desktop===0 ? "desktop" : "soft",{mod:s.mod,config:s.config,mixin:s.mixin,target:s.target,phase:"silent",
            handler:s.handler,message:s.annotation+" "+s.handler+" found no place ("+s.scanned+" methods looked at)",desktop:s.desktop===0 ? "none either" : "fits"},[s.mixin,s.target,s.handler]);
        for (const m of r.missing) {
            if (m.why==="not in the game") { if (m.aborts) add(side,"desktop",{...m,phase:"target",message:"no class "+m.target},[m.mixin,m.target]); continue; }
            add(side,m.why==="guard" ? "guard" : m.aborts ? "required" : "soft",{mod:m.mod,config:m.config,mixin:m.mixin,target:m.target,phase:"target",aborts:m.aborts,
                message:m.why==="guard" ? "the login guard keeps "+m.target : m.target+" is not in the class pack"},[m.mixin,m.target]);
        }
        for (const b of r.restored) add(side,"restored",{mod:b.mod,config:b.config,mixin:b.mixin,target:b.target,methods:b.methods.filter(m=>!m.includes(" ")),
            message:b.message},[b.mixin,b.target]);
    }
    return [...rows.values()];
}

export function report(out,corpus) {
    const targets=Object.values(JSON.parse(readFileSync(join(corpus,"corpus.json"))).targets).sort((a,b)=>a.slug<b.slug ? -1 : 1);
    const read=path=>JSON.parse(readFileSync(path));
    const rows=[],groups=new Map();
    for (const t of targets) {
        const files=SIDES.map(side=>({side,plan:join(out,"plan",t.slug+"."+side+".json"),file:join(out,"result",t.slug+"."+side+".json")}));
        if (!files.every(f=>existsSync(f.file))) continue;
        const results=files.map(f=>({side:f.side,plan:read(f.plan),result:read(f.file)}));
        const own=new Set(results.flatMap(r=>[...ownMods(r.plan)]));
        const all=problems(results),mine=all.filter(p=>own.has(p.mod)),others=all.filter(p=>!own.has(p.mod));
        const top=t.items.filter(it=>!it.isDependency).map(it=>it.sha1);
        const loaded=results.some(r=>r.plan.mods.some(m=>top.includes(m.jar)));
        const has=kind=>mine.some(p=>p.kind===kind);
        const refused=loaded ? null : results.flatMap(r=>r.plan.aside).map(a=>a.reason)[0] || "no mod for either side";
        const errors=results.filter(r=>r.result.error).map(r=>r.side+": "+r.result.error);
        const state=refused ? "refused" : errors.length ? "error" : has("required") ? "required" : has("guard") ? "guard" : has("soft") ? "soft" : "clean";
        rows.push({slug:t.slug,rank:t.rank,state,refused,errors,mixins:Object.fromEntries(results.map(r=>[r.side,r.result.mixins])),
            applied:Object.fromEntries(results.map(r=>[r.side,r.result.applied])),ms:results.reduce((n,r)=>n+r.result.ms,0),problems:mine,
            others:others.filter(p=>p.kind!=="desktop" && p.kind!=="restored").map(p=>p.mod+": "+p.mixin+" "+p.kind)});
        for (const p of mine) {
            if (p.kind==="desktop") continue;
            const key=p.kind+" "+(p.target||p.config);
            if (!groups.has(key)) groups.set(key,{kind:p.kind,target:p.target||p.config,mods:new Set(),mixins:new Set()});
            groups.get(key).mods.add(t.slug);
            groups.get(key).mixins.add(p.mixin);
        }
    }
    const states=new Map();
    for (const r of rows) count(states,r.state);
    const summary={targets:targets.length,checked:rows.length,clean:states.get("clean")||0,soft:states.get("soft")||0,required:states.get("required")||0,
        guard:states.get("guard")||0,refused:states.get("refused")||0,errors:states.get("error")||0,
        desktop:rows.filter(r=>r.problems.some(p=>p.kind==="desktop")).length,restored:rows.filter(r=>r.problems.some(p=>p.kind==="restored")).length};
    writeFileSync(join(out,"report.json"),JSON.stringify({summary,rows},null,1));

    const line="Of "+summary.checked+" mods "+summary.clean+" lose no mixin, "+summary.soft+" only soft ones, "+summary.required+" required ones, "+
        summary.guard+" are held by the login guard, "+summary.refused+" the loader refuses"+(summary.errors ? ", "+summary.errors+" could not be checked" : "")+".";
    const md=["# Mixins of the corpus on the classes of the mod engine","",line,"",
        "Required: the mixin is left out where a desktop would not start. Soft: a handler without a place that did not insist on one, or a class the pack does not have. "+
        summary.restored+" mods get Mojang's bodies back for methods the port changed. "+summary.desktop+" have mixins that do not fit on a desktop either, which are not counted.","",
        "## Classes with the most trouble","","| Kind | Class | Mods | Mixins |","|---|---|---|---|"];
    for (const g of [...groups.values()].sort((a,b)=>b.mods.size-a.mods.size || (a.target<b.target ? -1 : 1)).slice(0,80))
        md.push("| "+[g.kind,g.target,g.mods.size+": "+[...g.mods].slice(0,8).join(", ")+(g.mods.size>8 ? ", ..." : ""),g.mixins.size].join(" | ")+" |");
    md.push("","## Mods","");
    const cell=p=>"- "+p.kind+" ("+p.sides.join(", ")+") `"+String(p.mixin||p.config).replace(/^.*\.(?=[^.]+\.[^.]+$)/,"")+"`"+(p.target ? " into `"+short(p.target)+"`" : "")+": "+
        String(p.message).replace(/\s+/g," ").slice(0,420)+(p.kind==="restored" ? " -> Mojang's "+p.methods.map(m=>m.slice(0,m.indexOf("("))).join(", ") : "")+
        (p.lost && p.lost.length ? " ["+p.lost.length+" mixins of "+p.config+" lost with it]" : "")+(p.kind==="desktop" ? " [desktop: "+String(p.desktop).slice(0,120)+"]" : "");
    for (const r of rows) {
        if (r.state==="clean" && !r.problems.length) continue;
        md.push("### "+r.slug+" ("+r.state+")","");
        if (r.refused) md.push(r.refused);
        for (const e of r.errors) md.push("- "+e.slice(0,400));
        for (const p of r.problems) md.push(cell(p));
        md.push("");
    }
    md.push("## Nothing to report","",rows.filter(r=>r.state==="clean" && !r.problems.length).map(r=>r.slug).join(", "),"");
    writeFileSync(join(out,"report.md"),md.join("\n"));
    return {summary,line,rows};
}
