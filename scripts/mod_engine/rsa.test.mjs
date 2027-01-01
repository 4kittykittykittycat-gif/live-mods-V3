// RSA through javax.crypto.Cipher, against what JDK 25 answered for the same throwaway key (made for this test).
import assert from "node:assert/strict"; import {readFileSync} from "node:fs"; import test from "node:test"; import vm from "node:vm";
const ctx=vm.createContext({console,TextEncoder,TextDecoder,URL,performance,setTimeout,clearTimeout,atob,btoa,crypto:globalThis.crypto});
ctx.self=ctx.window=ctx;
for (const part of ["translator","bridge"])
    vm.runInContext(readFileSync(new URL("../../target_teavm_263/wasm-gc/minecraft-web-jvm-"+part+".js",import.meta.url),"utf8"),ctx);
const r=ctx.EaglerJvmTranslator.getSharedRuntime(),C="javax/crypto/Cipher",K="java/security/KeyFactory",KEY="Ljava/security/Key;";
const java=b=>{const a=r._newPrimitiveArray(8,b.length); a.set(b); return a;},hex=a=>Buffer.from(Int8Array.from(a).buffer).toString("hex");
const bytes=h=>Buffer.from(h,"hex"),hello=Buffer.from("hello from the mod");
const PUB="30819f300d06092a864886f70d010101050003818d0030818902818100afe87a812d0df568c9c4fbf8d40d93c8803e9c73601af45f113075cfa32d97c900d35d68aed9d1c22b746d8aaba110cc17c105b4a66e5e75577bb8176b7a0518d8be1a89d0add6e9176a18022fac1744f04f0aafc6f59b39e75e201c5842cdc58f6891d5f244dfb3004f3bd6f347c6addf15e21afe4aab2452f1df26fe0e644b0203010001";
const PRIV="30820276020100300d06092a864886f70d0101010500048202603082025c02010002818100afe87a812d0df568c9c4fbf8d40d93c8803e9c73601af45f113075cfa32d97c900d35d68aed9d1c22b746d8aaba110cc17c105b4a66e5e75577bb8176b7a0518d8be1a89d0add6e9176a18022fac1744f04f0aafc6f59b39e75e201c5842cdc58f6891d5f244dfb3004f3bd6f347c6addf15e21afe4aab2452f1df26fe0e644b0203010001028180220c4071f2538a55af0026b941ea22d9a320fb4d45a3d1faf8abc591dc06be2354ba9490e78f178f9ab39d6442d6191737ddcf89e8d0e20d9a52430e9d69efc44e4130cd5423f63c0eedbaac506341a2e494145b4adf961d7be273dd7b5af9b1f4b8355895d06a4d31f7836e3b59dc545f592c65138d739bab14a0dde18d6a29024100d4beff4f35b06f8e9e28f630454ef9921d51ef386d9421cc792ef3913e593bbb7921ba890c861e4073062e020221f114e5b5980dbb1ce6a8cd85c27c4c608d2d024100d3ac23cba6536dd9f4aadebc85a5bf82627a799598a6d14ba59a7bacf605519a128509dbd6a645fc6cdc20a03143103836120d2e0ee0da6ff6ac82f9cbde52570241009361718b151d925ad1947ce079d3392f90e246ffe7619c7c8363145705435a0f08de65d43579e01133de0f175314e26760af09945190b6f62fd2bf25cedf804d024017aa342a4d832051f0cfb5ad4007e2dc51e43d79a3226b5dd8bae7bed3968ea3fa1413a117636989aa260623c2be2baf0d248182b7b91dd2ccb246c664ab8b6b02403880b19405c955e1b736a2ffe63bb7fd6b1cefff4133dd4f66b259de4ea3282c310bd9a3b0ebc1a80dec32e108ad0720bee174ca9e8494f7c7ecabcf6f7b7937";
const SIGNED="0b4e528c7b61e438b20b8a25504b0656ed4c9c37ab17a0451eb01637b9383d452f0ae353f0173ad62966f011599ee05049d58533e998c0f13dd4a933c44e9dffc693c076abcfee861bab401bb54addacca96b073d71c952e7344e42ff5ea39a608cf8b3bda4d10f0927218e530a98b7fda1df98249b3d36d386ba8f277e7ea1c";
const CRYPTED="9d7c1e7050c2055366c68871e3e194ff165044c2cf6388e4771969d1412742046a53453c738dc995318ae8142708f88f268bbde9fb2ca498819729d7c57d4d263211736b4b2f3497acf7982b045b38b87b864f1b1f24feaaa4d71fcd4a4964e4f5cfa8ef15400d317db185840a1862614f019bc37ed58d0b66ca7221141ff15b";
const RAW="38dd98c6e8f0700fbdbfd167434778cb161524a7e3268ad10e40811feb3a26342466b739509c2a2bc2843ef94abc41a11af1400d1f698fec497d970cd9f35acd46233f2b4a22506a8023e71700c0229505a16fb06299fcec15a8dfed4a3d38dadb8957a9768455abd2c1e84364cef205845d3d59242618e9c7802b0fab04e4bd";
function key(kind,spec,text,type) {
    const f=r.invokeStatic(K,"getInstance","(Ljava/lang/String;)L"+K+";",["RSA"]),s=r.newInstance("java/security/spec/"+spec,"([B)V",[java(bytes(text))]);
    return r.invokeVirtual(f,kind,"(Ljava/security/spec/KeySpec;)Ljava/security/"+type+";",[s]);
}
const pub=key("generatePublic","X509EncodedKeySpec",PUB,"PublicKey"),priv=key("generatePrivate","PKCS8EncodedKeySpec",PRIV,"PrivateKey");
const get=name=>r.invokeStatic(C,"getInstance","(Ljava/lang/String;)L"+C+";",[name]);
const cipher=(name,mode,k)=>{const c=get(name); r.invokeVirtual(c,"init","(I"+KEY+")V",[mode,k]); return c;};
const all=(c,b)=>r.invokeVirtual(c,"doFinal","([B)[B",[java(b)]);
const fails=(f,cls,text)=>assert.throws(f,e=>{assert.equal(e.__cls,cls); assert.equal(String(e.detailMessage),text); return true;});
const PAD="javax/crypto/BadPaddingException",SIZE="javax/crypto/IllegalBlockSizeException";

test("both directions give the JDK's bytes",()=>{
    assert.equal(hex(all(cipher("RSA",1,priv),hello)),SIGNED);
    assert.equal(hex(all(cipher("RSA",2,pub),bytes(SIGNED))),hello.toString("hex"));
    assert.equal(hex(all(cipher("RSA/ECB/PKCS1Padding",2,priv),bytes(CRYPTED))),hello.toString("hex"));
    assert.equal(hex(all(cipher("RSA",2,priv),all(cipher("RSA",1,pub),hello))),hello.toString("hex"));
    assert.equal(hex(all(cipher("RSA/ECB/NoPadding",1,pub),hello)),RAW);
});
test("refusals are the JDK's",()=>{
    fails(()=>all(cipher("RSA",1,priv),Buffer.alloc(118)),SIZE,"Data must not be longer than 117 bytes");
    fails(()=>all(cipher("RSA",2,pub),Buffer.alloc(129)),SIZE,"Data must not be longer than 128 bytes");
    for (const b of [Buffer.alloc(5),Buffer.alloc(128),bytes(CRYPTED)]) fails(()=>all(cipher("RSA",2,pub),b),PAD,"Padding error in verification");
    fails(()=>all(cipher("RSA/ECB/NoPadding",1,pub),Buffer.alloc(128,255)),PAD,"Message is larger than modulus");
    fails(()=>all(get("RSA"),hello),"java/lang/IllegalStateException","Cipher not initialized");
    fails(()=>get("RSA/CBC/PKCS1Padding"),"java/security/NoSuchAlgorithmException","Cannot find any provider supporting RSA/CBC/PKCS1Padding");
});
