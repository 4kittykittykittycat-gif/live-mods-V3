import {existsSync,readFileSync} from "node:fs";

// Error lines a desktop Fabric prints in the same situation, one by one and with evidence from the mod's bytecode.
// reviewed-errors.json: {"SLUG": [{"line": "regex", "why": "class.method, condition"}]}. An entry counts only when
// its mod is installed, and only for lines its regex matches from the first character to the last.
export function readReviewed(path=new URL("./reviewed-errors.json",import.meta.url)) {
    if (!existsSync(path)) return {};
    const list=JSON.parse(readFileSync(path,"utf8"));
    for (const [slug,rules] of Object.entries(list)) {
        if (!Array.isArray(rules) || !rules.length) throw Error("Nothing reviewed for "+slug);
        for (const rule of rules) {
            if (typeof rule.line!=="string" || typeof rule.why!=="string" || rule.why.length<40)
                throw Error("A reviewed line of "+slug+" has no evidence");
            const re=new RegExp("^(?:"+rule.line+")$");
            for (const any of ["","[mod:x] y","[ERROR] minecraft - z"])
                if (re.test(any)) throw Error("A reviewed line of "+slug+" matches anything");
        }
    }
    return list;
}

// Stack frames belong to the line above them, as long as the same realm prints them without a gap.
const frame=/^(?:\s*at \S+\(|\s+at |\s*\.\.\. \d+ more)/;
export function reviewErrors(errors,slugs,list) {
    const rules=slugs.flatMap(slug=>Object.hasOwn(list,slug)?list[slug]:[])
        .map(rule=>({...rule,re:new RegExp("^(?:"+rule.line+")$")}));
    const open=[],reviewed=[],under={};
    for (const text of errors) {
        const worker=text.startsWith("{W} "),line=worker?text.slice(4):text;
        const head=line.split("\n")[0].trimEnd();
        if (under[worker] && frame.test(line)) { reviewed.push(text); continue; }
        const rest=line.split("\n").slice(1).filter(x=>x.trim());
        const rule=rules.find(r=>r.re.test(head));
        // a cause in the same message needs its own rule
        under[worker]=!!rule && rest.every(x=>frame.test(x) || rules.some(r=>r.re.test(x.trim())));
        (under[worker]?reviewed:open).push(text);
    }
    return {open,reviewed};
}
// The log's form of the same lines: "12.3 [error] text".
export const withoutReviewed=(lines,reviewed)=>{
    const known=new Set(reviewed);
    return lines.filter(line=>!known.has(line.replace(/^[\d.]+ \[\w+\] /,"")));
};
