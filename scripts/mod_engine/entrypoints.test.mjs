import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {crc32} from "node:zlib";
const context=vm.createContext({console,TextEncoder,TextDecoder,URL,performance,setTimeout,clearTimeout,atob,btoa});
context.self=context.window=context;
// Keep the test fixture out of the browser API. The real bridge supplies
// the same storage that initializers access through Java reflection.
const files=part=>new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+part+".js",import.meta.url);
const script=readFileSync(files("translator"),"utf8");
vm.runInContext(script.replace("function createEngineLoader(rt){",
    "globalThis.engineLoader=createEngineLoader;function createEngineLoader(rt){")
    .replace("return{load,plan,lacksFabric,again,failed,start,invoke,instance,mods,",
        "return{setUpAdapters,installApi,load,plan,lacksFabric,again,failed,start,invoke,instance,mods,")
    .replace("function isForeignLoaderStub(","globalThis.isMissing=isForeignLoaderStub;function isForeignLoaderStub(")
    .replace("function knotClassLoader(","globalThis.knot=[knotClassLoader,bareClass,()=>CLIENT_MAIN_CLASS];function knotClassLoader("),context);
vm.runInContext(readFileSync(files("bridge"),"utf8"),context);
const r=context.EaglerJvmTranslator.getSharedRuntime();
const l=context.engineLoader(r);
const mod={id:"fixture",ran:[],errors:[]};
l.byId.set(mod.id,mod);
l.installApi();
const api="net/fabricmc/loader/api/";
const loader=r.invokeStatic(api+"FabricLoader","getInstance","()L"+api+"FabricLoader;",[]);
const impl="net/fabricmc/loader/impl/";
const common="net/fabricmc/api/ModInitializer";
const client="net/fabricmc/api/ClientModInitializer";
const mainList="java/util/List",map="java/util/Map";
const list=k=>r.invokeInterface(loader.entrypointStorage.entryMap,map,"get","(Ljava/lang/Object;)Ljava/lang/Object;",[k]);
const provider={__cls:impl+"ModContainerImpl",_meta:{_id:mod.id}};
const create="create(L"+api+"ModContainer;Ljava/lang/String;Ljava/lang/Class;)Ljava/lang/Object;";
const getEntries="(Ljava/lang/String;Ljava/lang/Class;)Ljava/util/List;";
const storage=(name,desc,args)=>r.invokeVirtual(loader.entrypointStorage,name,desc,args);
function add(key,spec,adapter) {
    const type=impl+"entrypoint/EntrypointStorage$NewEntry";
    const entry=r.newInstance(type);
    r.invokeSpecial(entry,type,"<init>","(L"+impl+"ModContainerImpl;L"+api+"LanguageAdapter;Ljava/lang/String;)V",
        [provider,adapter,spec]);
    assert.equal(r.invokeInterface(list(key),mainList,"add","(Ljava/lang/Object;)Z",[entry]),1);
    return entry;
}
test("pre-launch additions follow manifest entries, run on the right side and share the queried instance",()=>{
    const seen=[];
    const register=(name,side,method)=>r.registerNativeClass("fixture/"+name,{
        superName:"java/lang/Object",interfaces:[side],methods:{
            "<init>()V"(){},
            [method+"()V"](){seen.push([name,this,r.currentModId]);}
        }
    });
    register("Declared",common,"onInitialize");
    register("Added",common,"onInitialize");
    register("Client",client,"onInitializeClient");
    r._registerModEntrypoints(mod,{main:["fixture.Declared"]});
    const adapter=r.getStatic(impl+"util/DefaultLanguageAdapter","INSTANCE","L"+impl+"util/DefaultLanguageAdapter;");
    add("main","fixture.Added",adapter);
    add("client","fixture.Client",adapter);
    add("server","fixture.Unknown",adapter);
    const found=r.invokeInterface(loader,api+"FabricLoader","getEntrypoints",
        "(Ljava/lang/String;Ljava/lang/Class;)Ljava/util/List;",["main",r.getClassObject(common)]);
    assert.equal(r.invokeInterface(found,mainList,"size","()I",[]),2);
    assert.equal(l.start(),3);
    assert.equal(l.start(),0);
    assert.deepEqual(mod.errors,[]);
    assert.deepEqual(mod.ran,["main:fixture.Declared","main:fixture.Added","client:fixture.Client"]);
    assert.deepEqual(seen.map(([name])=>name),["Declared","Added","Client"]);
    assert.ok(seen.every(v=>v[2]==="fixture"));
    assert.equal(r.invokeInterface(found,mainList,"get","(I)Ljava/lang/Object;",[1]),seen[1][1]);
});

test("storage additions use the selected adapter and cache by entry and requested type",()=>{
    const metadata=impl+"metadata/EntrypointMetadata";
    r.registerNativeClass("fixture/Metadata",{interfaces:[metadata],methods:{
        "getAdapter()Ljava/lang/String;"(){return "adapter";},
        "getValue()Ljava/lang/String;"(){return "fixture.Callback::run";}
    }});
    const calls=[];
    r.registerNativeClass("fixture/Adapter",{interfaces:[api+"LanguageAdapter"],methods:{
        [create](owner,name,type) {
            calls.push([owner,name,type._internalName]);
            return {__cls:"fixture/Added"};
        }
    }});
    const custom=r.newInstance("fixture/Adapter");
    const adapters=loader.adapterMap;
    const meta=r.newInstance("fixture/Metadata");
    const key="custom";
    const install=()=>storage("add","(L"+impl+"ModContainerImpl;Ljava/lang/String;L"+metadata+";Ljava/util/Map;)V",
        [provider,key,meta,adapters]);
    const has=()=>storage("hasEntrypoints","(Ljava/lang/String;)Z",[key]);
    assert.equal(has(),0);
    assert.throws(install,e=>e.__cls==="java/lang/Exception" && e.detailMessage.includes("adapter"));
    assert.equal(has(),0);
    r.invokeInterface(adapters,map,"put","(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;",["adapter",custom]);
    install();
    assert.equal(has(),1);
    assert.equal(calls.length,0);
    const entries=(k,type)=>r.invokeInterface(loader,api+"FabricLoader","getEntrypoints",getEntries,
        [k,r.getClassObject(type)]);
    const get=(l,i)=>r.invokeInterface(l,mainList,"get","(I)Ljava/lang/Object;",[i]);
    const first=get(entries(key,common),0);
    assert.equal(get(storage("getEntrypoints",getEntries,[key,r.getClassObject(common)]),0),first);
    const lazy=storage("getEntrypointContainers",getEntries,[key,r.getClassObject(common)]);
    assert.equal(r.invokeInterface(get(lazy,0),api+"entrypoint/EntrypointContainer","getEntrypoint","()Ljava/lang/Object;",[]),first);
    assert.deepEqual(calls,[[provider,"fixture.Callback::run",common]]);
    const obj=get(entries(key,"java/lang/Object"),0);
    assert.notEqual(obj,first);
    install();
    assert.notEqual(get(entries(key,common),1),first);
    assert.equal(calls.length,3);
});

test("failed registrations remain visible and never count as initialized",()=>{
    const broken="fixture/BadAdapter";
    r.registerNativeClass(broken,{interfaces:[api+"LanguageAdapter"],methods:{
        [create](){throw r.makeException(api+"LanguageAdapterException","deliberate failure");}
    }});
    add("preLaunch","fixture.Bad",r.newInstance(broken));
    const before=r.currentModId;
    assert.throws(()=>r.invokeInterface(loader,api+"FabricLoader","getEntrypoints",getEntries,
        ["preLaunch",r.getClassObject(common)]),e=>e.__cls===api+"EntrypointException" &&
        e.cause.__cls===api+"LanguageAdapterException");
    assert.equal(l.invoke("preLaunch",common,"onInitialize"),0);
    assert.equal(r.currentModId,before);
    assert.equal(mod.errors.length,1);
    assert.match(mod.errors[0],/fixture.Bad.*deliberate failure/);
    assert.ok(!mod.ran.some(x=>x.includes("Bad")));
});

test("declared language adapters run even for language names with a familiar prefix",()=>{
    const engine=context.engineLoader(r);
    const providerId="fixtureadapter",key="kotlin_fixture";
    const spec="example.Callback::init";
    const made=[];
    const name="fixture/RegisteredAdapter";
    r.registerNativeClass(name,{superName:"java/lang/Object",interfaces:[api+"LanguageAdapter"],methods:{
        "<init>()V"(){made.push(r.currentModId);},
        [create](owner,entry,type){
            made.push([entry,type._internalName]);
            return {__cls:"fixture/Registered",__interfaces:[type._internalName]};
        }
    }});
    const provider={id:providerId,json:{languageAdapters:{[key]:name.replaceAll("/",".")}},errors:[]};
    engine.mods.push(provider);
    engine.byId.set(providerId,provider);
    const saved=r.currentModId;
    engine.setUpAdapters();
    assert.equal(r.currentModId,saved);
    const entry={adapter:key,spec,modId:providerId};
    const first=engine.instance(entry,common);
    assert.equal(engine.instance(entry,common),first);
    assert.equal(first.__cls,"fixture/Registered");
    assert.deepEqual(made,[providerId,[spec,common]]);
    assert.deepEqual(provider.errors,[]);
    assert.throws(()=>engine.instance({...entry,adapter:key+"2",_made:null},common),
        e=>e.__cls===api+"LanguageAdapterException");
});

test("an unknown provider cannot append callbacks on behalf of another mod",()=>{
    const slot=add("server","fixture.Unknown",null);
    slot._mod={...provider,_meta:{_id:"uninstalled"}};
    assert.throws(()=>l.invoke("server",common,"onInitialize"),
        e=>e.__cls===api+"LanguageAdapterException" && e.detailMessage.includes("uninstalled"));
});

const S="java/lang/String",P="java/nio/file/Path",text=o=>r.asJsString(r.invokeVirtual(o,"toString","()Ljava/lang/String;",[]));
const path=p=>r.invokeStatic(P,"of","(Ljava/lang/String;[Ljava/lang/String;)Ljava/nio/file/Path;",[p,r._newObjectArray(S,0)]);
const here=b=>{context.b=[...b];return vm.runInContext("Uint8Array.from(b)",context);};
const parse=b=>context.EaglerJvmTranslator.parseClass(here(b));

test("the default adapter makes an entrypoint of a static method for other languages' adapters",()=>{
    r.defineClass(parse(Buffer.from(context.knot[2](),"base64")));
    const a=r.invokeStatic(api+"LanguageAdapter","getDefault","()L"+api+"LanguageAdapter;",[]);
    const o=r.invokeInterface(a,api+"LanguageAdapter","create",create.slice(6),[provider,"net.minecraft.client.main.Main::main",r.getClassObject(common)]);
    assert.equal(o.__cls,common);
    assert.throws(()=>r.invokeInterface(a,api+"LanguageAdapter","create",create.slice(6),[provider,"net.minecraft.client.main.Main::none",r.getClassObject(common)]),
        x=>x.__cls===api+"LanguageAdapterException");
});

test("paths relativize as in the JDK and the game's folder has a parent",()=>{
    const rel=(a,b)=>text(r.invokeInterface(path(a),P,"relativize","(Ljava/nio/file/Path;)Ljava/nio/file/Path;",[path(b)]));
    // Answers of JDK 25.
    for(const [a,b,want] of [["/a/b","/c","../../c"],["/a/b","/a/c/d","../c/d"],["/a/b","/a","..",],["/","/a/b","a/b"],["a/b","a/c","../c"],["/a","/a",""]])
        assert.equal(rel(a,b),want,a+" to "+b);
    const dir=r.invokeInterface(loader,api+"FabricLoader","getGameDir","()Ljava/nio/file/Path;",[]);
    const up=p=>r.invokeInterface(p,P,"getParent","()Ljava/nio/file/Path;",[]);
    const over=up(r.invokeInterface(dir,P,"toAbsolutePath","()Ljava/nio/file/Path;",[]));
    assert.equal(text(over),"/");
    assert.equal(up(over),null);
    assert.equal(up(path("/")),null);
});

test("a class of another mod that is not there says so, a gap in the page's own classes does not",()=>{
    const ask=name=>context.isMissing({_engine:{},currentModId:"fixture"},{isStub:true,name});
    for(const n of ["ca/stellardrift/confabricate/Confabricate","org/quiltmc/loader/api/QuiltLoader","org/spongepowered/configurate/X"])assert.equal(ask(n),true,n);
    for(const n of ["java/util/X","com/mojang/jtracy/X","org/spongepowered/asm/X","net/fabricmc/loader/impl/X","dev/browserport/image/X","Whatever"])assert.equal(ask(n),false,n);
});

// A zip with stored entries only.
function zip(files){
    const parts=[],dir=[];let at=0;
    for(const [name,data] of files){
        const n=Buffer.from(name),d=Buffer.from(data),h=Buffer.alloc(30),c=Buffer.alloc(46),crc=crc32(d);
        h.writeUInt32LE(0x04034b50);h.writeUInt32LE(crc,14);h.writeUInt32LE(d.length,18);h.writeUInt32LE(d.length,22);h.writeUInt16LE(n.length,26);
        c.writeUInt32LE(0x02014b50);c.writeUInt32LE(crc,16);c.writeUInt32LE(d.length,20);c.writeUInt32LE(d.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(at,42);
        parts.push(h,n,d);dir.push(c,n);at+=30+n.length+d.length;
    }
    const size=dir.reduce((s,b)=>s+b.length,0),e=Buffer.alloc(22);
    e.writeUInt32LE(0x06054b50);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(size,12);e.writeUInt32LE(at,16);
    return Buffer.concat([...parts,...dir,e]);
}

test("the launcher puts a jar on the class path, limited to the prefixes it is given",()=>{
    const L=impl+"launch/FabricLauncher",jar=zip([["own/A.class",context.knot[1]("own/A")],["other/B.class",context.knot[1]("other/B")],["own/note.txt","hello"]]);
    const bytes=r._newPrimitiveArray(8,jar.length);for(let i=0;i<jar.length;i++)bytes[i]=jar[i]<<24>>24;
    const p=path("/extra.jar");
    r.invokeStatic("java/nio/file/Files","write","(Ljava/nio/file/Path;[B[Ljava/nio/file/OpenOption;)Ljava/nio/file/Path;",[p,bytes,r._newObjectArray("java/nio/file/OpenOption",0)]);
    const launcher=r.invokeStatic(L+"Base","getLauncher","()L"+L+";",[]),only=r._newObjectArray(S,1);only[0]="own.";
    r.currentModId=mod.id;
    try{r.invokeInterface(launcher,L,"addToClassPath","(Ljava/nio/file/Path;[Ljava/lang/String;)V",[p,only]);}finally{r.currentModId=null;}
    assert.equal(r._classExists("own/A"),true);
    assert.equal(r._classExists("other/B"),false);
    assert.equal(Buffer.from(r.getResourceBytes("own/note.txt")).toString(),"hello");
});

test("mods find the loader's transformer where Fabric Loader keeps it and can put another in its place",()=>{
    const cl=context.knot[0](r),C="java/lang/Class",F="java/lang/reflect/Field";
    const field=(o,n)=>r.invokeVirtual(r.getClassObject(o.__cls),"getDeclaredField","(Ljava/lang/String;)L"+F+";",[n]);
    const get=(o,n)=>r.invokeVirtual(field(o,n),"get","(Ljava/lang/Object;)Ljava/lang/Object;",[o]);
    const d=get(cl,"delegate"),t=get(d,"mixinTransformer");
    assert.equal(r.isInstanceOf(t,"org/spongepowered/asm/mixin/transformer/IMixinTransformer"),true);
    const mine={__cls:"fixture/Transformer"};
    r.invokeVirtual(field(d,"mixinTransformer"),"set","(Ljava/lang/Object;Ljava/lang/Object;)V",[d,mine]);
    assert.equal(r._knotDelegate.mixinTransformer,mine);
    const bare=parse(context.knot[1]("a/b/C"));
    assert.equal(bare.name,"a/b/C");
    assert.equal(bare.superName,"java/lang/Object");
    assert.equal(bare.methods.length,0);
});

test("an entrypoint that fails before the game's launch leaves the registries alone",()=>{
    const pre="net/fabricmc/loader/api/entrypoint/PreLaunchEntrypoint",asked=[],get=r.getStatic;
    for(const [n,t,m] of [["BadPre",pre,"onPreLaunch"],["BadMain",common,"onInitialize"]])
        r.registerNativeClass("fixture/"+n,{interfaces:[t],methods:{"<init>()V"(){},[m+"()V"](){throw r.makeException("java/lang/IllegalStateException","no");}}});
    r._registerModEntrypoints(mod,{preLaunch:["fixture.BadPre"],badMain:["fixture.BadMain"]});
    r.getStatic=function(owner,...a){if(owner.endsWith("BuiltInRegistries")){asked.push(owner);return null;}return get.call(this,owner,...a);};
    try{
        l.invoke("preLaunch",pre,"onPreLaunch");
        assert.equal(asked.length,0);
        l.invoke("badMain",common,"onInitialize");
        assert.equal(asked.length,1);
    }finally{r.getStatic=get;}
});
