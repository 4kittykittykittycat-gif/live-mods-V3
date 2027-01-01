import {strict as assert} from "node:assert";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {readReviewed,reviewErrors,withoutReviewed} from "./reviewed_errors.mjs";

const list={a:[{line:"\\[mod:a\\] No config at /config/a\\.json",why:"x"}]};

test("only the reviewed line of an installed mod is taken out",()=>{
    const line="[mod:a] No config at /config/a.json";
    assert.deepEqual(reviewErrors([line],["a"],list),{open:[],reviewed:[line]});
    assert.deepEqual(reviewErrors(["{W} "+line],["a"],list).open,[]);
    assert.deepEqual(reviewErrors([line],["b"],list).open,[line]);
    for (const other of [line+" and more","x "+line,"[mod:a] No config at /config/b.json"])
        assert.deepEqual(reviewErrors([other],["a"],list).open,[other]);
});

test("stack frames follow their line, causes and other errors do not",()=>{
    const line="[mod:a] No config at /config/a.json",frame="\tat a.B.c(B.java)";
    assert.deepEqual(reviewErrors([line,frame,"Caused by: java.lang.Error",frame],["a"],list).open,["Caused by: java.lang.Error",frame]);
    assert.deepEqual(reviewErrors([line,"{W} other","{W} "+frame,frame],["a"],list).open,["{W} other","{W} "+frame]);
    assert.deepEqual(reviewErrors([line+"\n"+frame],["a"],list).open,[]);
    const caused=line+"\n"+frame+"\nCaused by: java.lang.NullPointerException";
    assert.deepEqual(reviewErrors([caused],["a"],list).open,[caused]);
});

test("derived findings lose reviewed lines only",()=>{
    assert.deepEqual(withoutReviewed(["1.2 [error] shader x","1.3 [error] shader y"],["shader x"]),["1.3 [error] shader y"]);
});

test("the list needs evidence and narrow lines",()=>{
    readReviewed();
    const dir=mkdtempSync(join(tmpdir(),"reviewed-")),file=join(dir,"l.json"),why="A.b catches the exception and logs it at error level";
    const read=rules=>{writeFileSync(file,JSON.stringify({a:rules}));return readReviewed(file);};
    try {
        assert.ok(read([{line:"x y z",why}]));
        assert.throws(()=>read([{line:".*",why}]),/matches anything/);
        assert.throws(()=>read([{line:"x y z",why:"ok"}]),/no evidence/);
        assert.throws(()=>read([]),/Nothing reviewed/);
    } finally { rmSync(dir,{recursive:true}); }
});
