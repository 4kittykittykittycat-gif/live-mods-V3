// The first step of weave_corpus.mjs: asks the mod loader of the translator what it would do with each target of the corpus
// on both sides, and writes that down for probe/WeaveCorpus.java. Runs as a process of its own, because it holds many jars.
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,renameSync,statSync,writeFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import vm from "node:vm";
import {engineParts} from "./weave_engine.mjs";

const here=dirname(fileURLToPath(import.meta.url)),repo=resolve(here,"../..");
const TRANSLATOR=join(repo,"target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js");
const sha1=bytes=>createHash("sha1").update(bytes).digest("hex");
export const SIDES=["client","server"];
/** Tells whether a large file is still the same. */
export const stamp=path=>{const s=statSync(path);return path+":"+s.size+":"+Math.round(s.mtimeMs);};
const PACKS=["engine-classes.zip","engine-table.json","mixin-classes.zip"];
export const packStamps=packs=>packs ? PACKS.map(f=>stamp(join(packs,f))) : [];

/** The translator in a context of its own, with the parts of its mod loader this needs. With the bridge the runtime has
    its stand-ins for the JDK and the libraries too; nothing of the game itself can be called. */
export function loadTranslator({packs,table,log,bridge}={}) {
    const quiet=()=>{};
    const ctx=vm.createContext({console:log||{log:quiet,info:quiet,debug:quiet,warn:quiet,error:quiet},Uint8Array,TextEncoder,
        TextDecoder,URL,URLSearchParams,performance,setTimeout,clearTimeout,atob,btoa,crypto:globalThis.crypto});
    ctx.window=ctx.self=ctx;
    // The voice mods run where the page has a relay.
    ctx.WebcraftUdp={available:()=>true};
    const web=join(repo,"target_teavm_263/wasm-gc/");
    // The page's guard of the account knows a few classes more than the translator.
    vm.runInContext(readFileSync(web+"minecraft-web-auth-vault.js","utf8"),ctx,{filename:"minecraft-web-auth-vault.js"});
    const end="globalScope.EaglerJvmTranslator=api;";
    let source=readFileSync(TRANSLATOR,"utf8");
    for (const [from,to] of [...engineParts,[end,"api.inner={createEngineLoader,createEngineMixins,extractZipEntry,materializeLazyBuffer,engineModFile,"+
        "isAuthProtectedClassName,AUTH_PROTECTED_CLASSES,AUTH_PROTECTED_PREFIXES,AUTH_MIXINS_NOT_NEEDED,planClass,insnStarts};"+end]]) {
        if (source.split(from).length!==2) throw Error("The translator no longer has "+from);
        source=source.replace(from,()=>to);
    }
    vm.runInContext(source,ctx,{filename:"minecraft-web-jvm-translator.js"});
    if (packs) {
        ctx.__minecraftMcClassPack=new Uint8Array(readFileSync(join(packs,"engine-classes.zip")));
        ctx.__minecraftMixinPack=new Uint8Array(readFileSync(join(packs,"mixin-classes.zip")));
    } else {
        // An empty archive: the runner's classes come from --mixin-libs.
        ctx.__minecraftMixinPack=new Uint8Array([0x50,0x4b,5,6,...Array(18).fill(0)]);
    }
    const T=ctx.EaglerJvmTranslator;
    if (bridge) for (const name of ["minecraft-web-openal.js","minecraft-web-jvm-bridge.js"]) vm.runInContext(readFileSync(web+name,"utf8"),ctx,{filename:name});
    const mode=table ? T.engineMods({table,side:"client",jars:[]}) : null;
    // Stand-ins the class pack makes needless leave when an engine is attached.
    if (bridge && mode) try { mode.attach(new Proxy({},{get:(_,k)=>typeof k==="string" && /^[taxf]_/.test(k) ? ()=>null : undefined,has:()=>true})); } catch { /* no threads */ }
    return {ctx,T,source,inner:T.inner,runtime:mode && mode.runtime,engine:mode && mode.runtime._engine};
}

const ARMED=Symbol("the loader is done and Mixin would start here");

/** What the loader needs of a runtime to choose and register mods, and nothing that runs code of theirs. */
function standIn(inner,engine) {
    const resources=new Map(),classes=new Map();
    const rt={mods:new Map(),nativeClasses:new Map(),host:new Map(),wideners:[],classes,currentModId:null,_modsEpoch:0,
        _engine:engine,_deferInvalidate:false,_invalidateCaches(){},_registerServiceProvider(){},_registerModEntrypoints(){},
        registerNativeClass(name,c){rt.nativeClasses.set(name,c);},loadAccessWidener(text){rt.wideners.push(text);},
        _registerResource(path,bytes){if (!resources.has(path)) resources.set(path,bytes);},
        _registerLazyClass(name,bytes){if (!classes.has(name)) classes.set(name,bytes);},
        _resolveResourceRaw(path){return resources.get(path) || path.endsWith(".class") && classes.get(path.slice(0,-6)) || null;},
        getResourceBytes(path){return inner.materializeLazyBuffer(rt._resolveResourceRaw(path));},
        isAuthProtectedClass:name=>inner.isAuthProtectedClassName(name,null),resolveClassName:name=>name,
        _classExists:()=>false,_resolveClassNoInit:()=>null,newInstance:()=>({}),
        addMethod(owner,name,desc,body){rt.host.set(name,body);},invokeStatic(){throw ARMED;}};
    return rt;
}

/** Plans one target for one side: the mods in their order, the configurations, and what the loader changes of their files. */
function prepare({inner,engine},files,jars,side) {
    const rt=standIn(inner,engine),loader=inner.createEngineLoader(rt);
    loader.load(jars,{side,mixins:false});
    const mixins=inner.createEngineMixins(rt,{configs:loader.configs,side,say(){}});
    try { mixins.arm(); } catch (e) { if (e!==ARMED) throw e; }
    const row=new Map(),mods=[];
    for (const m of loader.mods) {
        row.set(m,mods.length);
        mods.push({id:m.id,version:m.version,file:m.file,jar:files.keep(m),inside:m.inside,changed:null});
    }
    for (const m of loader.mods) {
        const mod=mods[row.get(m)];
        mod.parent=m.parent && row.has(m.parent) ? m.parent.id : null;
        mod.changed=files.changed(m,mod.jar,rt,loader);
    }
    const bytes=(name,...args)=>{const b=rt.host.get(name)(...args);return b && Buffer.from(b.buffer,b.byteOffset,b.byteLength);};
    const configs=loader.configs.map(({name,mod,level})=>{
        const config={name,mod:mod.id,level},own=rt._resolveResourceRaw(name);
        if (!own) return config;
        // Left out of it: what would take the port's own menus away.
        const text=bytes("resource",name),raw=rt.getResourceBytes(name);
        if (Buffer.compare(text,Buffer.from(raw))) config.text=text.toString("utf8");
        return config;
    });
    const aside=[...loader.aside.values()].map(m=>({id:m.id,reason:String(m.aside),impossible:!!m.impossible}));
    return {side,mods,configs,aside,problems:loader.problems};
}

/** The jars inside jars and the classes the loader rewrites, each written once. */
function store(out,{inner,engine}) {
    const sums=new WeakMap(),done=new Map();
    for (const d of ["jars","changed"]) mkdirSync(join(out,d),{recursive:true});
    const write=(path,data)=>{writeFileSync(path+".new",data);renameSync(path+".new",path);};
    const marker=Buffer.from("org/spongepowered/asm/mixin/Mixin");
    return {
        top(bytes,sum){sums.set(bytes.buffer,sum);},
        /** The name of a mod's file in the store or the corpus. */
        keep(m) {
            const known=sums.get(m.dir.bytes.buffer);
            if (known!==undefined) return known;
            const sum=sha1(m.dir.bytes),path=join(out,"jars",sum+".jar");
            if (!existsSync(path)) write(path,m.dir.bytes);
            sums.set(m.dir.bytes.buffer,sum);
            return sum;
        },
        changed(m,jar,rt,loader) {
            // The flags that say how the loader reads its classes are the same for all of them.
            let flags="";
            for (const f of rt.classes.values()) if (f.modId===m.id) {
                flags=(f.remap263 ? "a" : "")+(f.remap121 ? "b" : "")+(f.remapSrg ? "c" : "");
                break;
            }
            if (flags==="") return null;
            const key=jar+"-"+flags;
            if (done.has(key)) return done.get(key);
            const index={},parts=[];
            let size=0;
            const add=(path,b)=>{index[path]=[size,b.length];parts.push(Buffer.from(b));size+=b.length;};
            for (const [path,meta] of m.dir.entries) {
                if (path.endsWith("refmap.json")) {
                    const b=rt.host.get("resource")(path),raw=inner.extractZipEntry(m.dir,meta,false);
                    if (b && Buffer.compare(Buffer.from(b.buffer,b.byteOffset,b.byteLength),Buffer.from(raw))) add(path,Buffer.from(b.buffer,b.byteOffset,b.byteLength));
                }
                if (!path.endsWith(".class") || path.startsWith("META-INF/")) continue;
                const raw=inner.extractZipEntry(m.dir,meta,false),name=path.slice(0,-6);
                const file=Object.assign(inner.engineModFile(m,meta,m.file),{remap263:flags.includes("a"),remap121:flags.includes("b"),remapSrg:flags.includes("c")});
                let b=inner.materializeLazyBuffer(file);
                // Mixin classes go through a few hands more.
                if (loader.classOwner.get(name)===m && Buffer.from(raw.buffer,raw.byteOffset,raw.length).includes(marker)) {
                    const seen=rt.host.get("classBytes")(name);
                    if (seen && !(engine && engine.classBytes(name))) b=new Uint8Array(seen.buffer,seen.byteOffset,seen.byteLength);
                }
                if (b!==raw && Buffer.compare(Buffer.from(b.buffer,b.byteOffset,b.length),Buffer.from(raw.buffer,raw.byteOffset,raw.length))) add(path,b);
            }
            let result=null;
            if (size) {
                write(join(out,"changed",key+".bin"),Buffer.concat(parts));
                write(join(out,"changed",key+".json"),JSON.stringify(index));
                result=key;
            }
            done.set(key,result);
            return result;
        }
    };
}

/** Writes the plan of every target for both sides. */
function planAll(o,targets) {
    const started=Date.now(),rules=sha1([readFileSync(fileURLToPath(import.meta.url)),readFileSync(TRANSLATOR),...packStamps(o.packs)].join("\n")),table=o.packs ? JSON.parse(readFileSync(join(o.packs,"engine-table.json"))) : null;
    const tr=loadTranslator({packs:o.packs,table});
    if (!tr.engine) tr.engine={answer(){},options:{},isTable:()=>false,classBytes:()=>null,officialBytes:()=>null,portOf:()=>null};
    else tr.engine.answer=()=>{};
    const files=store(o.out,tr),shared=new Map(),uses=new Map();
    for (const t of targets) for (const it of t.items || []) uses.set(it.sha1,(uses.get(it.sha1)||0)+1);
    const guard={protectedClasses:[...new Set([...tr.inner.AUTH_PROTECTED_CLASSES,...tr.ctx.__webcraftAuthGuard.getProtectedClasses()])],
        protectedPrefixes:[...tr.inner.AUTH_PROTECTED_PREFIXES],notNeeded:[...tr.inner.AUTH_MIXINS_NOT_NEEDED.keys()]};
    writeFileSync(join(o.out,"guard.json"),JSON.stringify(guard));
    for (const t of targets) {
        const names=SIDES.map(side=>join(o.out,"plan",t.slug+"."+side+".json"));
        const input=sha1(JSON.stringify([rules,t.items.map(it=>it.sha1)]));
        const jars=()=>t.items.map(it=>{
            let bytes=shared.get(it.sha1);
            if (!bytes) {
                bytes=new Uint8Array(readFileSync(join(o.corpus,"jars",it.sha1+".jar")));
                files.top(bytes,it.sha1);
                if (uses.get(it.sha1)>1) shared.set(it.sha1,bytes);
            }
            return {filename:it.filename,bytes};
        });
        let loaded=null;
        for (let i=0;i<SIDES.length;i++) {
            const old=existsSync(names[i]) ? JSON.parse(readFileSync(names[i])) : null;
            if (!old || old.input!==input) {
                const plan=prepare(tr,files,loaded||=jars(),SIDES[i]);
                writeFileSync(names[i],JSON.stringify({slug:t.slug,input,own:t.items.filter(it=>!it.isDependency).map(it=>it.sha1),...plan}));
            }
        }
    }
    console.log("planned "+targets.length*SIDES.length+" starts in "+Math.round((Date.now()-started)/1000)+" s");
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
    const o=JSON.parse(process.argv[2]),only=o.only && new Set(o.only.split(","));
    planAll(o,Object.values(JSON.parse(readFileSync(join(o.corpus,"corpus.json"))).targets).filter(t=>!only || only.has(t.slug)));
}
