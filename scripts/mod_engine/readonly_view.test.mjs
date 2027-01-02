// A read-only view shows another list. Nothing that reads it may leave elements of its own on it: an empty store there hid the real
// ones, and every later copy was empty (Open Parties and Claims could not open a world a second time).
import assert from "node:assert/strict"; import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";
const {rt}=jdk();
const U="java/util/",C="(Ljava/util/Collection;)",list=(...x)=>{const l=rt.newInstance(U+"ArrayList","()V",[]);for(const e of x)rt.invokeInterface(l,U+"List","add","(Ljava/lang/Object;)Z",[e]);return l;};
const copy=c=>Array.from(rt.invokeInterface(rt.newInstance(U+"ArrayList",C+"V",[c]),U+"Collection","toArray","()[Ljava/lang/Object;",[]),String);
const view=()=>rt.invokeStatic(U+"Collections","unmodifiableList","(Ljava/util/List;)Ljava/util/List;",[list("a","b")]);

// What the engine's own helpers call on any list, by the bare names of the stand-in for ArrayList.
test("reading a view leaves nothing on it",()=>{
    const loose=rt.nativeClasses.get(U+"AbstractList")?.methods||{},array=rt.nativeClasses.get(U+"ArrayList").methods;
    for(const [n,args] of [["size",[]],["isEmpty",[]],["get",[1]],["contains",["b"]],["indexOf",["b"]],["toArray",[]],["iterator",[]],["hashCode",[]],["stream",[]]]) {
        const v=view();
        for(const m of [loose[n],array[n]]) if(typeof m==="function") try{m.apply(v,args);}catch{}
        assert.equal(v._arr?.length||v._items?.length||"none","none");
        assert.ok(v._arr===undefined&&v._items===undefined,n+" left a store on the view");
        assert.deepEqual(copy(v),["a","b"],"after "+n);
    }
});
test("a view goes on showing the list behind it",()=>{
    const l=list("a"),v=rt.invokeStatic(U+"Collections","unmodifiableList","(Ljava/util/List;)Ljava/util/List;",[l]);
    assert.deepEqual(copy(v),["a"]);
    rt.invokeInterface(l,U+"List","add","(Ljava/lang/Object;)Z",["b"]);
    assert.deepEqual(copy(v),["a","b"]);
    const into=list("x");rt.invokeInterface(into,U+"List","addAll",C+"Z",[v]);
    assert.deepEqual(copy(into),["x","a","b"]);
});
