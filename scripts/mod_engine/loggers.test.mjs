// Mojang's launcher logs from INFO on (client-1.21.2.xml: Root level="info"). Code behind isDebugEnabled() is for a
// developer's start: ModernFix waits forever for the reload the game profiles then, on a desktop too.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const {rt, stat} = jdk(), S = "(Ljava/lang/String;)L", SL = "org/slf4j/Logger", L4 = "org/apache/logging/log4j/Logger";
test("loggers are enabled from INFO on", () => {
    for (const [o, type] of [[stat("org/slf4j/LoggerFactory", `getLogger${S}${SL};`, "a"), SL], [stat("org/apache/logging/log4j/LogManager", `getLogger${S}${L4};`, "a"), L4]])
        assert.deepEqual(["Trace", "Debug", "Info", "Warn", "Error"].map(k => +rt.invokeInterface(o, type, "is" + k + "Enabled", "()Z", [])), [0, 0, 1, 1, 1], type);
});
