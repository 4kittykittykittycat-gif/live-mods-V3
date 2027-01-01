// java.net in engine mode against the answers of JDK 25.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const {rt, make, call, stat, get, text, thrown, bytes} = jdk();
const ISA = "java/net/InetSocketAddress", INA = "java/net/InetAddress", URL = "java/net/URL", S = "Ljava/lang/String;";

test("a socket address keeps its host and port, resolved or not", () => {
    const at = (h, p) => make(`${ISA}(${S}I)V`, h, p), show = a => [text(a), call(a, "getPort()I"), call(a, "getHostString()" + S), call(a, "isUnresolved()Z")];
    assert.deepEqual(show(at("localhost", 25565)), ["localhost/127.0.0.1:25565", 25565, "localhost", 0]);
    assert.deepEqual(show(at("127.0.0.1", 80)), ["/127.0.0.1:80", 80, "127.0.0.1", 0]);
    assert.deepEqual(show(make(ISA + "(I)V", 99)), ["0.0.0.0/0.0.0.0:99", 99, "0.0.0.0", 0]);
    assert.deepEqual(show(at("::1", 7)), ["/[0:0:0:0:0:0:0:1]:7", 7, "0:0:0:0:0:0:0:1", 0]);
    const named = stat(INA, `getByAddress(${S}[B)L${INA};`, "foo", bytes(10, 0, 0, 1));
    assert.deepEqual(show(make(`${ISA}(L${INA};I)V`, named, 7)), ["foo/10.0.0.1:7", 7, "foo", 0]);
    const open = (h, p) => stat(ISA, `createUnresolved(${S}I)L${ISA};`, h, p), eq = (a, b) => call(a, "equals(Ljava/lang/Object;)Z", b);
    assert.deepEqual(show(open("play.example.org", 25565)), ["play.example.org/<unresolved>:25565", 25565, "play.example.org", 1]);
    assert.equal(call(open("a", 1), `getAddress()L${INA};`), null);
    assert.deepEqual([eq(at("localhost", 1), at("127.0.0.1", 1)), eq(at("localhost", 1), at("127.0.0.1", 2)), eq(open("A", 1), open("a", 1)), eq(open("localhost", 1), at("localhost", 1))], [1, 0, 1, 0]);
    assert.deepEqual([call(at("127.0.0.1", 5), "hashCode()I"), call(open("Ab", 1), "hashCode()I")], [2130706438, 3106]);
    assert.equal(thrown(() => at("localhost", 65536)), "java/lang/IllegalArgumentException: port out of range:65536");
    assert.equal(thrown(() => at(null, 1)), "java/lang/IllegalArgumentException: hostname can't be null");
});

test("the parts of a URL", () => {
    for (const [url, ...parts] of [
        ["https://user:pw@example.org:8443/a/b;c?q=1&r#frag", "user:pw@example.org:8443", "user:pw", "example.org", 8443, "/a/b;c", "q=1&r", "frag"],
        ["http://example.org", "example.org", null, "example.org", -1, "", null, null], ["file:/tmp/x.txt", null, null, "", -1, "/tmp/x.txt", null, null],
        ["http://[::1]:80/x", "[::1]:80", null, "[::1]", 80, "/x", null, null], ["jar:file:/a.jar!/b/c.txt", null, null, "", -1, "file:/a.jar!/b/c.txt", null, null]]) {
        const u = make(`${URL}(${S})V`, url);
        assert.deepEqual([...["Authority", "UserInfo", "Host"].map(n => call(u, `get${n}()${S}`)), call(u, "getPort()I"), ...["Path", "Query", "Ref"].map(n => call(u, `get${n}()${S}`))], parts, url);
        assert.equal(text(u), url);
    }
    assert.equal(text(make(`${URL}(${S})V`, "file:///tmp/x.txt")), "file:/tmp/x.txt");
    assert.equal(thrown(() => make(`${URL}(${S})V`, "abc")), "java/net/MalformedURLException: no protocol: abc");
    assert.equal(thrown(() => make(`${URL}(${S})V`, "nosuch://x/")), "java/net/MalformedURLException: unknown protocol: nosuch");
});

test("relative URLs", () => {
    const base = make(`${URL}(${S})V`, "http://h.org/a/b/c?x=1");
    for (const [spec, full] of [["d", "http://h.org/a/b/d"], ["/d", "http://h.org/d"], ["?y=2", "http://h.org/a/b/?y=2"], ["#f", "http://h.org/a/b/c?x=1#f"], ["../e", "http://h.org/a/e"],
        ["./f/../g", "http://h.org/a/b/g"], ["//other.org/z", "http://other.org/z"], ["", "http://h.org/a/b/c?x=1"], ["http://z.org/", "http://z.org/"]])
        assert.equal(text(make(`${URL}(L${URL};${S})V`, base, spec)), full, spec);
});

test("connections keep their settings and say https", () => {
    const open = u => call(make(`${URL}(${S})V`, u), "openConnection()Ljava/net/URLConnection;");
    assert.deepEqual(["https://h.org/a", "http://h.org/a"].map(u => rt.isInstanceOf(open(u), "javax/net/ssl/HttpsURLConnection")), [true, false]);
    const c = open("http://h.org/a"), set = `setRequestProperty(${S}${S})V`, add = `addRequestProperty(${S}${S})V`, prop = `getRequestProperty(${S})${S}`;
    assert.deepEqual(["getDoInput()Z", "getDoOutput()Z", "getUseCaches()Z", "getConnectTimeout()I", "getInstanceFollowRedirects()Z"].map(m => call(c, m)), [1, 0, 1, 0, 1]);
    call(c, set, "A", "1"); call(c, add, "A", "2"); call(c, add, "b", "3");
    assert.equal(call(c, prop, "a"), "2");
    call(c, set, "a", "9");
    assert.equal(text(call(c, "getRequestProperties()Ljava/util/Map;")), "{A=[1, 9], b=[3]}");
    call(c, "setReadTimeout(I)V", 50);
    assert.equal(call(c, "getReadTimeout()I"), 50);
    assert.equal(thrown(() => call(c, "setReadTimeout(I)V", -1)), "java/lang/IllegalArgumentException: timeouts can't be negative");
    assert.equal(thrown(() => call(c, `setRequestMethod(${S})V`, "PATCH")), "java/net/ProtocolException: Invalid HTTP method: PATCH");
    assert.equal(text(get("java/net/StandardProtocolFamily", "INET6")), "INET6");
});

test("without an internet connection no server answers", () => {
    const open = () => call(make(`${URL}(${S})V`, "https://nope.invalid/x.json"), "openConnection()Ljava/net/URLConnection;");
    const host = "java/net/UnknownHostException: nope.invalid", none = open();
    for (const m of ["connect()V", "getResponseCode()I", "getResponseMessage()" + S, "getInputStream()Ljava/io/InputStream;"])
        assert.equal(thrown(() => call(open(), m)), host, m);
    assert.deepEqual(["getErrorStream()Ljava/io/InputStream;", "getContentType()" + S, "getContentLength()I"].map(m => call(none, m)), [null, null, -1]);
    assert.equal(call(none, `getHeaderField(${S})${S}`, "ETag"), null);
    assert.equal(text(call(none, "getHeaderFields()Ljava/util/Map;")), "{}");
    assert.equal(thrown(() => call(none, "getOutputStream()Ljava/io/OutputStream;")),
        "java/net/ProtocolException: cannot write to a URLConnection if doOutput=false - call setDoOutput(true)");
    call(none, "setDoOutput(Z)V", 1);
    assert.equal(thrown(() => call(none, "getOutputStream()Ljava/io/OutputStream;")), host);
    const H = "java/net/http/Http", client = stat(H + "Client", `newHttpClient()L${H}Client;`);
    const request = call(stat(H + "Request", `newBuilder(Ljava/net/URI;)L${H}Request$Builder;`, stat("java/net/URI", `create(${S})Ljava/net/URI;`, "https://nope.invalid/")), `build()L${H}Request;`);
    const read = stat(H + "Response$BodyHandlers", `ofString()L${H}Response$BodyHandler;`), args = `(L${H}Request;L${H}Response$BodyHandler;)`;
    const causes = fn => {
        const out = [];
        try { fn(); } catch (e) { for (let x = e; x; x = call(x, "getCause()Ljava/lang/Throwable;")) out.push(x.__cls.split("/").pop()); }
        return out;
    };
    assert.deepEqual(causes(() => call(client, `send${args}L${H}Response;`, request, read)), ["ConnectException", "ConnectException", "UnresolvedAddressException"]);
    const later = call(client, `sendAsync${args}Ljava/util/concurrent/CompletableFuture;`, request, read);
    assert.deepEqual(causes(() => call(later, "get()Ljava/lang/Object;")), ["ExecutionException", "ConnectException", "UnresolvedAddressException"]);
    assert.deepEqual(causes(() => call(later, "join()Ljava/lang/Object;")), ["CompletionException", "ConnectException", "UnresolvedAddressException"]);
});
