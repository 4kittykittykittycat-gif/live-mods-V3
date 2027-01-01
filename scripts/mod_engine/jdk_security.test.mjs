// Certificates, signatures and hashing streams against the answers of JDK 25.
import {strict as assert} from "node:assert";
import {createHash, generateKeyPairSync, pbkdf2Sync, sign, verify} from "node:crypto";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const api = jdk(), {make, call, stat, text, thrown, bytes} = api;
const S = "Ljava/lang/String;", CF = "java/security/cert/CertificateFactory", PRINCIPAL = "Ljavax/security/auth/x500/X500Principal;";
const PEM = "-----BEGIN CERTIFICATE-----\nMIICPDCCAaWgAwIBAgICASwwDQYJKoZIhvcNAQELBQAwMDELMAkGA1UEBhMCVVMxEjAQBgNVBAoMCVRlc3QsIEluYzENMAsGA1UEAwwEUm9vdDAgFw0yNzAxMDEwMjAwNDlaGA8yMTI2MTIwODAyMDA0OVowMDELMAkGA1UEBhMCVVMxEjAQBgNVBAoMCVRlc3QsIEluYzENMAsGA1UEAwwEUm9vdDCBnzANBgkqhkiG9w0BAQEFAAOBjQAwgYkCgYEAwZZEaNaX8Kmn+RQCwAHPJX6jat9OrJ5rwAHlIzcuy1Mf5X6O4IIQvGo2l6/4EqdgqBgxxJ2uF9MeoQ8fRom8EVzuqdyy2eZ6Oi9QdsxvkfzIrwTmftiVXYs8UCpeXZ58MjuI1oC5mZJqMJET1ZJ052c0r8FKJvYPEbrRIU0yJzsCAwEAAaNjMGEwHQYDVR0OBBYEFHzzsLAql5fwM5IQJeIzL2miPR7yMB8GA1UdIwQYMBaAFHzzsLAql5fwM5IQJeIzL2miPR7yMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0RBAcwBYIDYS5iMA0GCSqGSIb3DQEBCwUAA4GBAB1h4pQlUd4RTyMl3zGZRlAlLbbhYEoGkQVIhD6BOUFnpBO4VSnUyweaVCDo8e+a04ByfVl02J7DY5RFkorR1/n583hrB8QcoCxJ1dgTAvgzyYfr5SSrnHjXB8Xxo36AmWNlLSpT0nIQKFc6E3q10iTmckFq1X7cREj6TrH4fRIX\n-----END CERTIFICATE-----\n";
const stream = b => make("java/io/ByteArrayInputStream([B)V", bytes(...Buffer.from(b)));
const factory = () => stat(CF, `getInstance(${S})L${CF};`, "X.509"), cert = b => call(factory(), "generateCertificate(Ljava/io/InputStream;)Ljava/security/cert/Certificate;", stream(b));
const buf = a => Buffer.from(Uint8Array.from(a));

test("a certificate from its text", () => {
    const c = cert(PEM), der = Buffer.from(PEM.split("\n")[1], "base64");
    assert.equal(text(call(c, "getSubjectX500Principal()" + PRINCIPAL)), 'CN=Root, O="Test, Inc", C=US');
    assert.equal(call(call(c, "getSubjectX500Principal()" + PRINCIPAL), "getName()" + S), "CN=Root,O=Test\\, Inc,C=US");
    assert.deepEqual([call(c, "getVersion()I"), text(call(c, "getSerialNumber()Ljava/math/BigInteger;")), call(c, "getSigAlgName()" + S), call(c, "getBasicConstraints()I")], [3, "300", "SHA256withRSA", 2147483647]);
    assert.equal(text(call(c, "getSubjectAlternativeNames()Ljava/util/Collection;")), "[[2, a.b]]");
    assert.deepEqual(buf(call(c, "getEncoded()[B")), der);
    assert.equal(call(c, "equals(Ljava/lang/Object;)Z", cert(der)), 1);
    call(c, "verify(Ljava/security/PublicKey;)V", call(c, "getPublicKey()Ljava/security/PublicKey;"));
    assert.match(thrown(() => call(c, "checkValidity(Ljava/util/Date;)V", make("java/util/Date(J)V", 0n))), /CertificateNotYetValidException: NotBefore: /);
});

test("what is no certificate", () => {
    assert.equal(thrown(() => cert("")), "java/security/cert/CertificateException: Could not parse certificate: java.io.IOException: Empty input");
    assert.equal(call(call(factory(), "generateCertificates(Ljava/io/InputStream;)Ljava/util/Collection;", stream(PEM + PEM)), "size()I"), 2);
    assert.equal(thrown(() => stat(CF, `getInstance(${S})L${CF};`, "FOO")), "java/security/cert/CertificateException: FOO not found");
});

test("RSA signatures", () => {
    const {publicKey, privateKey} = generateKeyPairSync("rsa", {modulusLength: 1024}), SIG = "java/security/Signature", KF = "java/security/KeyFactory", data = Buffer.from("hello");
    const kf = stat(KF, `getInstance(${S})L${KF};`, "RSA"), pub = call(kf, "generatePublic(Ljava/security/spec/KeySpec;)Ljava/security/PublicKey;", make("java/security/spec/X509EncodedKeySpec([B)V", bytes(...publicKey.export({type: "spki", format: "der"}))));
    const priv = call(kf, "generatePrivate(Ljava/security/spec/KeySpec;)Ljava/security/PrivateKey;", make("java/security/spec/PKCS8EncodedKeySpec([B)V", bytes(...privateKey.export({type: "pkcs8", format: "der"}))));
    for (const h of ["SHA1", "SHA256", "SHA512"]) {
        const s = stat(SIG, `getInstance(${S})L${SIG};`, h + "withRSA");
        call(s, "initSign(Ljava/security/PrivateKey;)V", priv); call(s, "update([B)V", bytes(...data));
        assert.ok(verify(h, data, publicKey, buf(call(s, "sign()[B"))));
        for (const [of, ok] of [["hello", 1], ["hellp", 0]]) {
            call(s, "initVerify(Ljava/security/PublicKey;)V", pub); call(s, "update([B)V", bytes(...data));
            assert.equal(call(s, "verify([B)Z", bytes(...sign(h, Buffer.from(of), privateKey))), ok);
        }
    }
    assert.equal(thrown(() => stat(SIG, `getInstance(${S})L${SIG};`, "FOO")), "java/security/NoSuchAlgorithmException: FOO Signature not available");
});

test("streams that hash, and keys from passwords", () => {
    const MD = "java/security/MessageDigest", d = stat(MD, `getInstance(${S})L${MD};`, "SHA-256"), i = make(`java/security/DigestInputStream(Ljava/io/InputStream;L${MD};)V`, stream("hello"), d);
    assert.equal(call(i, "read()I"), 104);
    call(i, "readAllBytes()[B");
    assert.deepEqual(buf(call(d, "digest()[B")), createHash("sha256").update("hello").digest());
    const F = "javax/crypto/SecretKeyFactory", pw = make("java/lang/String(" + S + ")V", "pw");
    const k = call(stat(F, `getInstance(${S})L${F};`, "PBKDF2WithHmacSHA256"), "generateSecret(Ljava/security/spec/KeySpec;)Ljavax/crypto/SecretKey;", make("javax/crypto/spec/PBEKeySpec([C[BII)V", call(pw, "toCharArray()[C"), bytes(1, 2), 9, 256));
    assert.deepEqual(buf(call(k, "getEncoded()[B")), pbkdf2Sync("pw", Buffer.from([1, 2]), 9, 32, "sha256"));
});

test("a formatter on the fields of WeekFields", () => {
    const WF = "java/time/temporal/WeekFields", B = "java/time/format/DateTimeFormatterBuilder", TF = "Ljava/time/temporal/TemporalField;", LD = "java/time/LocalDate", DTF = "Ljava/time/format/DateTimeFormatter;";
    const {get} = api, w = get(WF, "ISO"), b = make(B + "()V"), CFD = "java/time/temporal/ChronoField";
    call(b, `appendValue(${TF})L${B};`, get(CFD, "YEAR")); call(b, `appendLiteral(C)L${B};`, 45); call(b, `appendValue(${TF})L${B};`, call(w, "weekOfYear()" + TF));
    call(b, `parseDefaulting(${TF}J)L${B};`, get(CFD, "DAY_OF_WEEK"), 1n);
    const f = call(b, "toFormatter()" + DTF);
    assert.equal(text(f), "Value(Year)'-'Value(WeekOfYear[WeekFields[MONDAY,4]])");
    assert.equal(call(f, "format(Ljava/time/temporal/TemporalAccessor;)" + S, stat(LD, `of(III)L${LD};`, 2024, 1, 10)), "2024-2");
    assert.equal(text(stat(LD, `parse(Ljava/lang/CharSequence;${DTF})L${LD};`, "2024-20", f)), "2024-05-13");
});
