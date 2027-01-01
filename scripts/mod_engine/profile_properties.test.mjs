// Profiles and their properties between mods and the linked game: the engine's own constructor takes an id and a name only,
// so textures a mod puts on a head have to go over through the game's codecs.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

const AUTH="com/mojang/authlib/",DFU="com/mojang/serialization/",GUAVA="com/google/common/collect/",OBJ="Ljava/lang/Object;";
const MAP=AUTH+"properties/PropertyMap",PROPERTY=AUTH+"properties/Property",PROFILE=AUTH+"GameProfile";

function engine() {
    const context=vm.createContext({console:{log(){},info(){},warn(){},error(){},debug(){}},TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,atob,btoa,URL,queueMicrotask,crypto:globalThis.crypto});
    context.window=context.self=context;
    for (const name of ["translator","bridge"]) {
        vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+name+".js",import.meta.url),"utf8"),context);
    }
    const lost=[];
    context.__minecraftEngineMode={table:{strings:[],allocs:[],classes:[]},log:text=>lost.push(text),
        profile:(id,name)=>rt.__bridgeCtx._engineProfile(id,name)};
    const rt=context.EaglerJvmTranslator.getSharedRuntime(),seen=[],plain=[];
    const reg=(name,def)=>rt.registerNativeClass(name,{engine:true,...def});
    // Doubles of what the class pack and the linked game have: Guava's forwarding map, Gson, the codecs.
    reg(GUAVA+"ForwardingMultimap",{methods:{"values()Ljava/util/Collection;"() { return rt.invokeVirtual(rt.invokeVirtual(this,"delegate","()L"+GUAVA+"Multimap;",[]),"values","()Ljava/util/Collection;",[]); }}});
    reg("com/google/gson/JsonElement",{methods:{"toString()Ljava/lang/String;"() { return JSON.stringify(this.json); }}});
    reg("com/google/gson/JsonParser",{staticMethods:{"parseString(Ljava/lang/String;)Lcom/google/gson/JsonElement;":text=>({__cls:"com/google/gson/JsonElement",json:JSON.parse(text)})}});
    reg(DFU+"JsonOps",{staticFields:{INSTANCE:{__cls:DFU+"JsonOps"}}});
    reg(DFU+"DataResult",{isInterface:true,methods:{["getOrThrow()"+OBJ]() {
        if (this.error) throw rt.makeException("java/lang/IllegalStateException",this.error);
        return this.value;
    }}});
    const call="(L"+DFU+"DynamicOps;"+OBJ+")L"+DFU+"DataResult;";
    reg(DFU+"Codec",{isInterface:true,methods:{
        ["parse"+call](ops,json) {
            assert.equal(ops.__cls,DFU+"JsonOps");
            const list=this.profile?json.json.properties:json.json;
            if (this.profile && !/^[!-~]{0,16}$/.test(json.json.name)) return {__cls:DFU+"DataResult",error:"Player name contained disallowed characters"};
            if (list.some(p=>p.value.length>32767)) return {__cls:DFU+"DataResult",error:"String is too long"};
            const e={made:this.profile?"profile":"properties",json:json.json};
            seen.push(e);
            return {__cls:DFU+"DataResult",value:{__cls:"java/lang/Object",__e:e}};
        },
        ["encodeStart"+call](ops,value) { return {__cls:DFU+"DataResult",value:{__cls:"com/google/gson/JsonElement",json:value.__e.json}}; }
    }});
    reg("net/minecraft/util/ExtraCodecs",{staticFields:{AUTHLIB_GAME_PROFILE:{__cls:DFU+"Codec",profile:true},PROPERTY_MAP:{__cls:DFU+"Codec"}}});
    const imports={};
    rt._engine.install(imports);
    rt._engine.attach({
        x_thread:()=>({}),x_uuid:(high,low)=>({high,low}),
        x_profile(id,name) { const e={made:"plain",name}; plain.push(e); return e; },
        x_jdkClass:name=>({name}),x_is:()=>0,x_classOf:e=>e.cls,x_className:e=>e.cls.name,
    });
    return {rt,seen,plain,lost,host:imports.webeng};
}

function profile(rt,name,...properties) {
    const all=rt.invokeStatic(GUAVA+"LinkedHashMultimap","create","()L"+GUAVA+"LinkedHashMultimap;",[]);
    for (const p of properties) {
        rt.invokeVirtual(all,"put","("+OBJ+OBJ+")Z",[p[0],rt.newInstance(PROPERTY,"(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V",[p[0],p[1],p[2]??null])]);
    }
    const id=rt.invokeStatic("java/util/UUID","fromString","(Ljava/lang/String;)Ljava/util/UUID;",["069a79f4-44e9-4726-a5be-fca90e38aaf5"]);
    return rt.newInstance(PROFILE,"(Ljava/util/UUID;Ljava/lang/String;L"+MAP+";)V",[id,name,rt.newInstance(MAP,"(L"+GUAVA+"Multimap;)V",[all])]);
}

const f=engine();

test("textures in a mod's own profile reach the game",()=>{
    const head=profile(f.rt,"a",["textures","e30=","c2ln"],["extra","1"]);
    const e=f.rt._engine.toE(head);
    assert.equal(e.made,"profile");
    assert.deepEqual(e.json,{id:"069a79f4-44e9-4726-a5be-fca90e38aaf5",name:"a",properties:[{name:"textures",value:"e30=",signature:"c2ln"},{name:"extra",value:"1"}]});
    assert.equal(f.plain.length,0);
    // The same object stands for it from then on, both ways.
    assert.equal(f.rt._engine.toE(head),e);
    assert.equal(f.seen.length,1);
});

test("a name no player can have is fitted to the codec; without properties the constructor does",()=>{
    assert.equal(f.rt._engine.toE(profile(f.rt,"Head of a very long name",["textures","e30="])).json.name,"Head_of_a_very_l");
    const e=f.rt._engine.toE(profile(f.rt,"Head of a very long name"));
    assert.deepEqual([e.made,e.name],["plain","Head of a very long name"]);
});

test("properties the codec refuses are left out, not the profile",()=>{
    const e=f.rt._engine.toE(profile(f.rt,"a",["textures","x".repeat(40000)]));
    assert.equal(e.made,"plain");
    assert.match(f.lost.join("\n"),/lost its properties: .*too long/);
});

test("a property map from the game's codecs is the class mods cast it to",()=>{
    const cls={name:"com.mojang.authlib.properties.PropertyMap"};
    const e={cls,json:[{name:"textures",value:"e30="},{name:"textures",value:"W10=",signature:"c2ln"}]};
    const map=f.host.own(-99,e);
    assert.equal(map.__cls,MAP);
    assert.ok(f.rt.isInstanceOf(map,MAP));
    const it=f.rt.invokeInterface(f.rt.invokeVirtual(map,"values","()Ljava/util/Collection;",[]),"java/lang/Iterable","iterator","()Ljava/util/Iterator;",[]),all=[];
    while (f.rt.invokeInterface(it,"java/util/Iterator","hasNext","()Z",[])) {
        const p=f.rt.invokeInterface(it,"java/util/Iterator","next","()"+OBJ,[]);
        all.push([p.name(),p.value(),p.signature()]);
    }
    assert.deepEqual(all,[["textures","e30=",null],["textures","W10=","c2ln"]]);
    // It goes back as what it came from.
    assert.equal(f.rt._engine.toE(map),e);
});
