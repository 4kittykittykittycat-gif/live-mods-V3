// Tells without a game build which mods of the corpus lose something in the mod engine because a mixin does not fit the
// classes the port ships, or because their code names a class, method or field that is not there.
//
//   node --stack-size=4000 scripts/mod_engine/weave_corpus.mjs --jdk JDK25 --jar 26.3.jar --libraries DIR --loader FABRIC_LOADER.jar
//        --packs DIR | --mixin-libs DIR   [--only slug,slug] [--out build/weave] [--jobs 1] [--fresh]
//
// The loader of the translator chooses the mods and their mixin configurations for both sides, exactly as on the page.
// probe/WeaveCorpus.java then runs the page's own Mixin runner over them on a desktop JVM: the library is the same Java
// code. --packs names the folder with engine-classes.zip, engine-table.json and mixin-classes.zip (see prepare.py).
// Without it the game's own jar stands in for the class pack, which finds only what fails on a desktop as well.
//
// Everything lands in --out: plan/ (input for Java), result/ (one file for each target and side; files that still
// belong to the same input are kept, so a stopped run goes on where it was), report.json and report.md.
// Config plugins are code of the mods and run for real. They get no network where "unshare" is there to take it away.
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {existsSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {SIDES,loadTranslator,packStamps,stamp} from "./weave_plan.mjs";
import {inspectAll} from "./weave_engine.mjs";
import {report} from "./weave_report.mjs";

const here=dirname(fileURLToPath(import.meta.url)),repo=resolve(here,"../..");

function options(argv) {
    const o={out:join(repo,"build/weave"),corpus:join(repo,"build/mod-corpus"),jobs:"1",heap:"1300"};
    for (let i=0;i<argv.length;i++) {
        const key=argv[i].replace(/^--/,"");
        if (key==="fresh" || key==="plan-only" || key==="report-only") o[key]=true;
        else if (argv[i].startsWith("--") && i+1<argv.length) o[key]=argv[++i];
        else throw Error("Unknown argument "+argv[i]);
    }
    for (const key of ["out","corpus","packs","jar","libraries","loader","jdk","mixin-libs"]) if (o[key]) o[key]=resolve(o[key]);
    return o;
}

/** Every jar below a folder. */
function jarsIn(dir) {
    return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name ? -1 : 1).flatMap(e=>e.isDirectory() ? jarsIn(join(dir,e.name))
        : e.name.endsWith(".jar") && !/-natives-/.test(e.name) ? [join(dir,e.name)] : []);
}

function main() {
    const o=options(process.argv.slice(2)),only=o.only && new Set(o.only.split(","));
    for (const key of ["jar","libraries","loader","jdk"]) if (!o[key]) throw Error("Pass --"+key);
    if (!o.packs && !o["mixin-libs"]) throw Error("Pass --packs or --mixin-libs");
    const targets=Object.values(JSON.parse(readFileSync(join(o.corpus,"corpus.json"))).targets).filter(t=>!only || only.has(t.slug));
    if (only) for (const slug of only) if (!targets.some(t=>t.slug===slug)) throw Error("Not in the corpus: "+slug);
    for (const d of ["plan","result","home"]) mkdirSync(join(o.out,d),{recursive:true});
    const env={...process.env};
    delete env.JAVA_TOOL_OPTIONS;
    delete env._JAVA_OPTIONS;
    const run=(program,args,cwd)=>{
        const r=spawnSync(program,args,{stdio:"inherit",env,cwd});
        if (r.error) throw r.error;
        return r.status;
    };

    // ---- The checker and the page's runner.
    const libs=jarsIn(o.libraries),mixinLibs=o.packs ? [] : jarsIn(o["mixin-libs"]);
    const classes=join(o.out,"classes"),sources=[join(here,"probe/WeaveCorpus.java")];
    const asm=o.packs ? [join(classes,"asm.jar")] : mixinLibs.filter(p=>/\/asm-[^/]*\.jar$/.test(p));
    const path=[...asm,o.loader,...libs].join(":");
    const built=createHash("sha256");
    for (const f of [...sources,join(here,"engine.txt"),...readdirSync(join(here,"mixin")).sort().map(f=>join(here,"mixin",f))]) built.update(readFileSync(f));
    for (const text of [...[...mixinLibs,o.loader,...libs,o.jar].map(stamp),...packStamps(o.packs)]) built.update(text);
    const digest=built.digest("hex");
    if (!existsSync(join(classes,digest))) {
        rmSync(classes,{recursive:true,force:true});
        for (const d of ["runner","asm"]) mkdirSync(join(classes,d),{recursive:true});
        if (o.packs) {
            // Mixin asks the package for the version of ASM, which the translator answers the same way.
            const jar=join(o.jdk,"bin/jar"),manifest=join(classes,"manifest");
            writeFileSync(manifest,"Implementation-Version: 9.10.1\n");
            if (run(jar,["xf",join(o.packs,"mixin-classes.zip"),"org/objectweb/asm"],join(classes,"asm"))
                || run(jar,["cfm",asm[0],manifest,"-C",join(classes,"asm"),"."])) throw Error("jar failed");
        }
        if (run(join(o.jdk,"bin/javac"),["-proc:none","-nowarn","-Xlint:none","-cp",path,"-d",join(classes,"checker"),...sources])) throw Error("javac failed");
        // The runner as it is in the repository: the packs may hold an older one.
        if (run(join(o.jdk,"bin/javac"),["--release","21","-proc:none","-nowarn","-cp",o.packs ? join(o.packs,"mixin-classes.zip") : mixinLibs.join(":"),"-d",join(classes,"runner"),
            ...readdirSync(join(here,"mixin")).filter(f=>f.endsWith(".java")).map(f=>join(here,"mixin",f))])) throw Error("javac failed");
        writeFileSync(join(classes,digest),"");
    }

    const list=targets.flatMap(t=>SIDES.map(side=>t.slug+"."+side));
    if (!o["report-only"] && run(process.execPath,[...process.execArgv,join(here,"weave_plan.mjs"),JSON.stringify(o)])) throw Error("Planning failed");
    if (o["plan-only"]) return;
    const set={jar:o.jar,libraries:libs,mixin:mixinLibs.filter(p=>!asm.includes(p)),runner:join(classes,"runner"),packs:o.packs||null,rules:join(here,"engine.txt"),corpus:join(o.corpus,"jars"),
        out:o.out,digest,list,...JSON.parse(readFileSync(join(o.out,"guard.json"))),fresh:!!o.fresh};
    writeFileSync(join(o.out,"set.json"),JSON.stringify(set));

    // ---- Mixin. A plugin that ends the JVM or never returns costs its own target only.
    if (!o["report-only"]) {
        const java=[join(o.jdk,"bin/java"),"-Xmx"+o.heap+"m","-XX:+UseSerialGC","-XX:TieredStopAtLevel=1","-XX:+UnlockDiagnosticVMOptions","-XX:-BytecodeVerificationRemote",
            "-Xss4m","--enable-native-access=ALL-UNNAMED","--sun-misc-unsafe-memory-access=allow","-Dfile.encoding=UTF-8","-Djava.awt.headless=true",
            "-cp",[join(classes,"checker"),...asm,o.loader,...libs].join(":"),"WeaveCorpus",join(o.out,"set.json")];
        const alone=spawnSync("unshare",["-rn","true"],{stdio:"ignore"}).status===0 ? ["unshare","-rn"] : [];
        rmSync(join(o.out,"at"),{force:true});
        for (const [program,...args]=[...alone,...java];;) {
            // Plugins write where they are started.
            const status=run(program,args,join(o.out,"home"));
            if (status===0) break;
            if (!existsSync(join(o.out,"at"))) throw Error("The checker ended with "+status);
            console.log("the checker ended with "+status+", going on behind "+readFileSync(join(o.out,"at"),"utf8"));
        }
    }

    // ---- What of it reaches the engine.
    if (o.packs) {
        const results=list.map(name=>join(o.out,"result",name+".json")).filter(existsSync).map(f=>JSON.parse(readFileSync(f)));
        const tr=loadTranslator({packs:o.packs,table:JSON.parse(readFileSync(join(o.packs,"engine-table.json")))});
        inspectAll(tr,o.out,results,createHash("sha1").update([readFileSync(join(here,"weave_engine.mjs")),tr.source,...packStamps(o.packs)].join("\n")).digest("hex"));
    }
    console.log(report(o.out,o.corpus).line);
}
main();
