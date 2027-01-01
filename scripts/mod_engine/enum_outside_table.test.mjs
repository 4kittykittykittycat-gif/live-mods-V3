// An enum of the game that the engine's table leaves out reaches code that runs here (RecipeCategory in the map of
// HoneycombItem): it is the constant of the class file, one and the same each time, also one with a body of its own.
import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import test from "node:test"; import vm from "node:vm";
const context=vm.createContext({console:{log(){},info(){},warn(){},error(){},debug(){}},TextEncoder,TextDecoder,performance,setTimeout,clearTimeout,atob,btoa,URL,queueMicrotask,crypto:globalThis.crypto});
context.window=context.self=context;
vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-translator.js",import.meta.url),"utf8"),context);
// package demo; public enum Kind { FIRST, SECOND { public String toString() { return "two"; } } }
const FILES={"demo/Kind":"yv66vgAAAEEAMgcAAgEACWRlbW8vS2luZAkAAQAEDAAFAAYBAAVGSVJTVAEAC0xkZW1vL0tpbmQ7CQABAAgMAAkABgEABlNFQ09ORAkAAQALDAAMAA0BAAckVkFMVUVTAQAMW0xkZW1vL0tpbmQ7CgAPABAHAA0MABEAEgEABWNsb25lAQAUKClMamF2YS9sYW5nL09iamVjdDsKABQAFQcAFgwAFwAYAQAOamF2YS9sYW5nL0VudW0BAAd2YWx1ZU9mAQA1KExqYXZhL2xhbmcvQ2xhc3M7TGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvRW51bTsKABQAGgwAGwAcAQAGPGluaXQ+AQAWKExqYXZhL2xhbmcvU3RyaW5nO0kpVggABQoAAQAaBwAgAQALZGVtby9LaW5kJDEIAAkKAB8AGgoAAQAkDAAlACYBAAckdmFsdWVzAQAOKClbTGRlbW8vS2luZDsBAAZ2YWx1ZXMBAARDb2RlAQAfKExqYXZhL2xhbmcvU3RyaW5nOylMZGVtby9LaW5kOwEAEE1ldGhvZFBhcmFtZXRlcnMBAAlTaWduYXR1cmUBAAMoKVYBAAg8Y2xpbml0PgEAHUxqYXZhL2xhbmcvRW51bTxMZGVtby9LaW5kOz47AQALTmVzdE1lbWJlcnMBABNQZXJtaXR0ZWRTdWJjbGFzc2VzAQAMSW5uZXJDbGFzc2VzQCEAAQAUAAAAA0AZAAUABgAAQBkACQAGAAAQGgAMAA0AAAAFAAkAJwAmAAEAKAAAABYAAQAAAAAACrIACrYADsAAD7AAAAAAAAkAFwApAAIAKAAAABYAAgABAAAAChIBKrgAE8AAAbAAAAAAACoAAAAFAQAAgAAAAgAbABwAAwAoAAAAEwADAAMAAAAHKisctwAZsQAAAAAAKgAAAAkCAAAQAAAAEAAAKwAAAAIALBAKACUAJgABACgAAAAdAAQAAAAAABEFvQABWQOyAANTWQSyAAdTsAAAAAAACAAtACwAAQAoAAAALQAEAAAAAAAhuwABWRIdA7cAHrMAA7sAH1kSIQS3ACKzAAe4ACOzAAqxAAAAAAAEACsAAAACAC4ALwAAAAQAAQAfADAAAAAEAAEAHwAxAAAACgABAB8AAAAAQBA=",
    "demo/Kind$1":"yv66vgAAAEEAEgoAAgADBwAEDAAFAAYBAAlkZW1vL0tpbmQBAAY8aW5pdD4BABYoTGphdmEvbGFuZy9TdHJpbmc7SSlWCAAIAQADdHdvBwAKAQALZGVtby9LaW5kJDEBAARDb2RlAQAQTWV0aG9kUGFyYW1ldGVycwEACHRvU3RyaW5nAQAUKClMamF2YS9sYW5nL1N0cmluZzsBAA9FbmNsb3NpbmdNZXRob2QBAAhOZXN0SG9zdAEADElubmVyQ2xhc3Nlc0AwAAkAAgAAAAAAAgACAAUABgACAAsAAAATAAMAAwAAAAcqKxy3AAGxAAAAAAAMAAAACQIAABAAAAAQAAABAA0ADgABAAsAAAAPAAEAAQAAAAMSB7AAAAAAAAMADwAAAAQAAgAAABAAAAACAAIAEQAAAAoAAQAJAAAAAEAQ"};
context.files=FILES;
const classBytes=vm.runInContext("n=>files[n]?Uint8Array.from(atob(files[n]),c=>c.charCodeAt(0)):null",context);
const rt=context.EaglerJvmTranslator.createRuntime({engine:{table:{strings:[],allocs:[],classes:[]},classBytes}}),imports={};
for(const n in FILES)rt.defineClass(context.EaglerJvmTranslator.parseClass(classBytes(n)));
rt._engine.install(imports);
rt._engine.attach({x_thread:()=>({}),x_jdkClass:name=>({name}),x_is:()=>0,x_classOf:e=>e.type,x_className:e=>e.type.name,
    x_name(e){if(!e.constant)throw Error("no enum");return e.constant;}});
const KIND={name:"demo.Kind"},BODY={name:"demo.Kind$1"},come=e=>imports.webeng.other(0,e);

test("a constant of the game is the constant here",()=>{
    const first={type:KIND,constant:"FIRST"},here=come(first);
    assert.equal(rt.isInstanceOf(here,"demo/Kind"),true);
    assert.equal(here,rt.getStatic("demo/Kind","FIRST","Ldemo/Kind;"));
    assert.equal(here.__e,first);
});
test("one with a body of its own",()=>{
    assert.equal(come({type:BODY,constant:"SECOND"}),rt.getStatic("demo/Kind","SECOND","Ldemo/Kind;"));
});
test("anything else is not asked for a name",()=>{
    assert.match(come({type:{name:"demo.Other"}}).__cls,/^web\/engine\/Other/);
});
