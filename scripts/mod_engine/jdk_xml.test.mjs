// The XML classes (org.w3c.dom, org.xml.sax, javax.xml) against the answers of JDK 25.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const {rt, make, call, stat, get, thrown, text} = jdk(), S = "Ljava/lang/String;", O = "Ljava/lang/Object;";
const DOM = "org/w3c/dom/", P = "javax/xml/parsers/", T = "javax/xml/transform/", DOC = `L${DOM}Document;`, NODE = `L${DOM}Node;`, IS = "org/xml/sax/InputSource";
const source = s => make(`${IS}(Ljava/io/Reader;)V`, make(`java/io/StringReader(${S})V`, s));
function builder(ns, feature) {
    const f = stat(P + "DocumentBuilderFactory", `newInstance()L${P}DocumentBuilderFactory;`);
    if (ns) call(f, "setNamespaceAware(Z)V", 1);
    if (feature) call(f, `setFeature(${S}Z)V`, feature, 1);
    const b = call(f, `newDocumentBuilder()L${P}DocumentBuilder;`);
    call(b, "setErrorHandler(Lorg/xml/sax/ErrorHandler;)V", make("org/xml/sax/helpers/DefaultHandler()V"));
    return b;
}
const parse = (s, ns, feature) => call(builder(ns, feature), `parse(L${IS};)${DOC}`, source(s));
const fault = (...a) => { try { parse(...a); } catch (e) { return `${call(e, "getLineNumber()I")}:${call(e, "getColumnNumber()I")} ${call(e, "getMessage()" + S)}`; } return "fine"; };
function write(node, props = {}) {
    const t = call(stat(T + "TransformerFactory", `newInstance()L${T}TransformerFactory;`), `newTransformer()L${T}Transformer;`), w = make("java/io/StringWriter()V");
    for (const [k, v] of Object.entries(props)) call(t, `setOutputProperty(${S}${S})V`, k, v);
    call(t, `transform(L${T}Source;L${T}Result;)V`, make(`${T}dom/DOMSource(${NODE})V`, node), make(`${T}stream/StreamResult(Ljava/io/Writer;)V`, w));
    return text(w);
}

test("documents are read and written back", () => {
    assert.equal(write(parse("<?xml version='1.0'?>\n<!--t--><r b='2' a=\"1 &lt; &#65;\">x&amp;<![CDATA[<y>]]><c/></r>")), '<?xml version="1.0" encoding="UTF-8" standalone="no"?><!--t--><r a="1 &lt; A" b="2">x&amp;<![CDATA[<y>]]><c/></r>');
    assert.equal(write(parse("<r><a>1</a><b><c/></b>t</r>"), {indent: "yes", "omit-xml-declaration": "yes", "{http://xml.apache.org/xslt}indent-amount": "2"}), "<r>\n  <a>1</a>\n  <b>\n    <c/>\n  </b>\n  t\n</r>\n");
    assert.equal(write(parse("<!DOCTYPE r [<!ENTITY e 'v'><!ATTLIST r k CDATA 'd'>]><r>&e;</r>"), {"omit-xml-declaration": "yes"}), '<r k="d">v</r>');
});

test("faults say where and what", () => {
    assert.equal(fault("<a></b>"), '1:6 The element type "a" must be terminated by the matching end-tag "</a>".');
    assert.equal(fault("<a>\n&nope;</a>"), '2:7 The entity "nope" was referenced, but not declared.');
    assert.equal(fault("<p:a/>", true), '1:7 The prefix "p" for element "p:a" is not bound.');
    assert.equal(fault(""), "1:1 Premature end of file.");
    assert.equal(fault("<!DOCTYPE a><a/>", false, "http://apache.org/xml/features/disallow-doctype-decl"), '1:10 DOCTYPE is disallowed when the feature "http://apache.org/xml/features/disallow-doctype-decl" set to true.');
    const bomb = "<!DOCTYPE a [<!ENTITY a 'x'>" + [..."bcdefgh"].map((c, i) => `<!ENTITY ${c} '${("&" + "abcdefg"[i] + ";").repeat(10)}'>`).join("") + "]><a>&h;</a>";
    assert.match(fault(bomb), /entity expansions/);
});

test("the tree keeps its order and its rules", () => {
    const d = parse("<r><a/><b/></r>"), r = call(d, `getDocumentElement()L${DOM}Element;`), first = () => call(call(r, "getFirstChild()" + NODE), "getNodeName()" + S);
    const a = call(r, "getFirstChild()" + NODE);
    call(r, `appendChild(${NODE})${NODE}`, a);
    assert.equal(first(), "b");
    assert.equal(thrown(() => call(a, `appendChild(${NODE})${NODE}`, r)).split(":")[1], " HIERARCHY_REQUEST_ERR");
    assert.equal(call(call(d, `getElementsByTagName(${S})L${DOM}NodeList;`, "*"), "getLength()I"), 3);
});

test("XPath", () => {
    const X = "javax/xml/xpath/", x = call(stat(X + "XPathFactory", `newInstance()L${X}XPathFactory;`), `newXPath()L${X}XPath;`), d = parse("<i><t id='a' p='10'>A</t><t id='b' p='5.5'>B</t></i>");
    const at = s => call(x, `evaluate(${S}${O})${S}`, s, d);
    assert.deepEqual(["//t[@p>6]/@id", "//t[last()]", "sum(//@p)", "count(//t)*2-1", "//t[.='B']/preceding-sibling::t/@id", "substring('hello',2,3)", "1 div 0"].map(at), ["a", "B", "15.5", "3", "a", "ell", "Infinity"]);
    assert.equal(thrown(() => at("//[")), "javax/xml/xpath/XPathExpressionException: javax.xml.transform.TransformerException: A location step was expected following the '/' or '//' token.");
});

test("a SAX handler hears of a document", () => {
    const H = "org/xml/sax/helpers/DefaultHandler", heard = [], chars = (c, o, n) => String.fromCharCode(...Array.from(c).slice(o, o + n));
    rt.registerNativeClass("test/Heard", {superName: H, methods: {
        [`startElement(${S}${S}${S}Lorg/xml/sax/Attributes;)V`](u, l, q, a) { heard.push("<" + q + rt.invokeInterface(a, "org/xml/sax/Attributes", "getLength", "()I", [])); },
        [`endElement(${S}${S}${S})V`](u, l, q) { heard.push("/" + q); }, "characters([CII)V"(...a) { heard.push(chars(...a)); }}});
    const p = call(stat(P + "SAXParserFactory", `newInstance()L${P}SAXParserFactory;`), `newSAXParser()L${P}SAXParser;`);
    call(p, `parse(L${IS};L${H};)V`, source("<a x='1'><b/>t</a>"), {__cls: "test/Heard"});
    assert.deepEqual(heard, ["<a1", "<b0", "/b", "t", "/a"]);
});
