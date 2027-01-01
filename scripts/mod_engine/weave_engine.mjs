// What the translator makes of the classes weave_corpus.mjs wove: a mixin can fit and still change nothing, because the
// linked game never asks JavaScript at the method it changed. This runs the translator's own planning (planClass,
// counterpart) on the call table, without the linked game.
//
// Findings for a method of the game that a mixin changed:
//   unchecked   the engine's method has no check for mods: only calls that come from mods see the change.
//               A rule "mixin CLASS METHOD" in engine.txt puts the check there, which takes a new link.
//   unknown     the engine has no such method: neither its own nor one with more parameters
//   denied      engine.txt keeps the method from mods, so the change is dropped
//   unplaced    a part of it has no place in a body only the engine can run (the constructor of Minecraft)
//   inherited   a mixin gives a class a method of its own, and the one above it has no check to come and ask
//   shut        code that now runs in JavaScript uses a method or field of the game that has no entry for it: a
//               SecurityException for a method, null or 0 for a field
//   kept        the port has no method of this signature; its callers run from their bytecode instead
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";

/** Edits to the translator's source that hand out what is needed from the inside of an engine. */
export const engineParts=[["options:opts,classBytes,madeClassBytes,","parts:{aboutMethod,counterpart,counterparts,official,backOf,originalOnly,isJdk,isTable,classNo,keysOf,methodOf,table},options:opts,classBytes,madeClassBytes,"]];

/** Reads a file WeaveCorpus.Outcome.keep wrote. */
export function readWoven(path) {
    const b=readFileSync(path),n=b.readInt32BE(0),head=JSON.parse(b.toString("utf8",4,4+n)),at=4+n;
    return {edits:head.edits,restored:head.restored,woven:new Uint8Array(b.subarray(at,at+head.woven)),base:head.base ? new Uint8Array(b.subarray(at+head.woven,at+head.woven+head.base)) : null};
}

const isStatic=8,isPrivate=2,isAbstract=0x400;
const u2=(b,p)=>(b[p]<<8)|b[p+1];

/** Finds the class of the table that declares a member, as [class number, bits], starting at the one a class file names. */
function entries({P}) {
    const fields=new Map(),fieldsOf=ci=>{
        let m=fields.get(ci);
        if (!m) {
            const r=P.table.classes[ci][6],S=P.table.strings;
            fields.set(ci,m=new Map());
            for (let i=0;i<r.length;i+=4) m.set(S[r[i]]+":"+S[r[i+1]],r[i+3]);
        }
        return m;
    };
    return (owner,key,field)=>{
        for (let ci=P.classNo.get(owner),d=0;ci!==undefined && d<64;d++) {
            if (P.isJdk(ci)) return null;
            if (field) { const b=fieldsOf(ci).get(key); if (b!==undefined) return [ci,b]; }
            else { const id=P.keysOf(ci).get(key); if (id!==undefined) return [ci,P.methodOf(id).bits,P.methodOf(id).access]; }
            const up=P.table.classes[ci][1];
            ci=up<0 ? undefined : P.classNo.get(P.table.strings[up]);
        }
        return null;
    };
}

export function inspector({T,engine}) {
    const P=engine.parts,{planClass,insnStarts}=T.inner,entry=entries({P});
    /** The members of the game a piece of code uses although engine.txt gives it no entry for them. */
    function shutIn(cls,code) {
        const b=code.bytes,at=insnStarts(b),found=new Set();
        if (at) for (let i=0;i+1<at.length;i++) {
            const op=b[at[i]];
            if (op<0xb2 || op>0xb9) continue;
            const c=cls.cp[u2(b,at[i]+1)],field=op<0xb6;
            if (!c || c.name.startsWith("web$")) continue;
            const key=field ? c.name+":"+c.descriptor : c.name+c.descriptor,e=entry(c.owner,key,field);
            if (e===null) continue;
            const open=field ? e[1]&(op===0xb3 || op===0xb5 ? 2 : 1) : e[1]&9 || e[2]&isAbstract;
            if (!open) found.add((field ? (op===0xb3 || op===0xb5 ? "write " : "read ") : "")+P.table.strings[P.table.classes[e[0]][0]]+"."+key);
        }
        return found;
    }
    /** The mixins that put something into a method: those its new calls lead to, or the one that replaced it. */
    function mixinsOf(cls,methods,md) {
        const found=new Set(),merged=m=>{
            const a=m && (m.annotations||[]).find(a=>(a.internalName||a.type||"").includes("transformer/meta/MixinMerged"));
            return a && a.values && a.values.mixin;
        };
        if (merged(md)) found.add(merged(md));
        const at=md.code && insnStarts(md.code.bytes);
        if (at) for (let i=0;i+1<at.length;i++) {
            const b=md.code.bytes,op=b[at[i]];
            if (op<0xb6 || op>0xba) continue;
            const c=cls.cp[u2(b,at[i]+1)];
            if (!c) continue;
            const calls=op===0xba ? (cls.bootstrapMethods[c.bootstrapMethodAttrIndex]||{args:[]}).args.map(a=>a && a.ref) : [c];
            for (const r of calls) {
                const m=r && r.owner===cls.name && merged(methods.get(r.name+r.descriptor));
                if (m) found.add(m);
            }
        }
        return [...found];
    }
    return function inspect(name,file) {
        const ci=P.classNo.get(name);
        if (ci===undefined || P.isJdk(ci)) return [];
        const {edits,restored,woven,base}=readWoven(file);
        const plain=base || engine.classBytes(name) || engine.madeClassBytes(name);
        const before=T.parseClass(plain),after=T.parseClass(woven),methods=new Map(after.methods.map(m=>[m.name+m.descriptor,m]));
        const mine=engine.portOf(name),keys=new Set(before.methods.map(m=>m.name+m.descriptor));
        if (mine!==null) for (const k of mine[1]) keys.delete(k);
        P.official.set(ci,keys);
        P.backOf.delete(ci);
        if (base) P.backOf.set(ci,new Map(restored.map(k=>{const i=k.indexOf(" ");return i<0 ? [k,null] : [k.slice(0,i),k.slice(i+1)];})));
        P.counterparts.clear();
        // The plan rewrites the code it splits, so who is behind a method is asked first.
        const who=new Map(edits.filter((_,i)=>i%3===0).map(k=>[k,mixinsOf(after,methods,methods.get(k)||{})]));
        const plan=planClass(before,after,edits,k=>P.aboutMethod(ci,k)),rows=[];
        const add=(kind,k,more)=>rows.push({kind,method:k,mixins:who.get(k)||[],...more});
        for (const [k,what] of plan.left) add(what==="not for mods" ? "denied" : "unplaced",k,what==="not for mods" ? {} : {what});
        for (const k of plan.changed) {
            const at=P.counterpart(ci,k),md=methods.get(k);
            if (at===null && P.originalOnly(name,k) && md && md.code) { add("kept",k); continue; }
            if (at===null) add("unknown",k);
            else if (!(P.methodOf(at.id).bits&2)) add("unchecked",k,{engine:P.methodOf(at.id).key});
        }
        // What EngineMode.override looks for: the class above that has the method.
        for (const md of plan.added) {
            const k=md.name+md.descriptor;
            if (md.accessFlags&(isStatic|isPrivate|isAbstract) || k.startsWith("<")) continue;
            for (let u=ci,d=0;u!==undefined && d<64;d++) {
                const id=P.keysOf(u).get(k),row=P.table.classes[u];
                if (id!==undefined) {
                    const m=P.methodOf(id);
                    if (!(m.access&(isStatic|isPrivate)) && !(m.bits&2) && !(m.access&isAbstract))
                        rows.push({kind:"inherited",method:k,above:P.table.strings[row[0]],mixins:mixinsOf(after,methods,md)});
                    break;
                }
                u=row[1]<0 ? undefined : P.classNo.get(P.table.strings[row[1]]);
            }
        }
        for (const k of who.keys()) {
            const md=methods.get(k);
            if (md && md.code) for (const what of shutIn(after,md.code)) add("shut",k,{what});
        }
        if (plan.whole.length) rows.push({kind:"whole",method:"",methods:plan.whole});
        return rows;
    };
}

/** Findings by the file they came from; what is known from an earlier run is kept. */
export function inspectAll(tr,out,results,digest) {
    const path=join(out,"engine.json"),known=existsSync(path) ? JSON.parse(readFileSync(path)) : {};
    const old=known.digest===digest ? known.rows : {},rows={},inspect=inspector(tr);
    for (const r of results) for (const [name,id] of Object.entries(r.woven||{})) {
        if (rows[id]!==undefined) continue;
        try { rows[id]=old[id] || inspect(name,join(out,"woven",id+".bin")); }
        catch (e) { rows[id]=[{kind:"error",method:"",mixins:[],what:name+": "+(e && e.stack || e)}]; }
    }
    writeFileSync(path,JSON.stringify({digest,rows}));
    return rows;
}

/** Asks the runtime of the mod engine, stand-ins of the bridge included, about references the class pack does not answer. */
export function standIns({T,runtime:rt}) {
    const known=new Map();
    return link=>{
        const key=link.kind+" "+link.owner+"."+link.name+link.desc;
        let r=known.get(key);
        if (r!==undefined) return r;
        try { r=ask(link); } catch (e) { r="error "+(e && (e.detailMessage||e.message)||e); }
        known.set(key,r);
        return r;
    };
    function ask({kind,owner,name,desc}) {
        const c=rt._resolveClassNoInit(owner);
        if (!c) return "no class";
        if (c.isStub) return "stub";
        if (kind==="class") return "ok";
        if (kind==="field") {
            if (rt._resolveStaticFieldOwner(owner,name,desc)) return "ok";
            for (let u=c,d=0;u && d<64;d++) {
                if ((u.instanceFieldDefs||[]).some(f=>f && f.name===name) || u.fieldDescriptors && Object.hasOwn(u.fieldDescriptors,name)) return "ok";
                u=u.superName ? rt._resolveClassNoInit(u.superName) : null;
            }
            return c.isNative ? "unsure" : "no member";
        }
        const named=rt.resolveMemberAliasInHierarchy ? rt.resolveMemberAliasInHierarchy(owner,name,desc) : name;
        for (const n of new Set([named,name])) {
            const hit=name==="<init>" ? rt._getCompiledOrNativeMethod(c,n,desc,null,null) : rt._lookupMethodHierarchy(c,n,desc,false) || rt._lookupMethodHierarchy(c,n,desc,true);
            if (hit && !(hit.owner && hit.owner.isStub) && !(hit.fn && hit.fn.name==="trackedStubInvoker")) return "ok";
        }
        // Constructors without one of their own and interfaces without listed methods cannot be told from here.
        return c.isNative && (name==="<init>" || c.isInterface) ? "unsure" : "no member";
    }
}
