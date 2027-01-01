// Mojang's launcher logs from INFO on (client-1.21.2.xml: Root level="info"). Code behind isDebugEnabled() is for a
// developer's start: ModernFix waits forever for the reload the game profiles then, on a desktop too.
import {strict as assert} from "node:assert";
import test from "node:test";
import {jdk} from "./jdk_fixture.mjs";

const {rt, ctx, stat} = jdk(), S = "(Ljava/lang/String;)L", SL = "org/slf4j/Logger", L4 = "org/apache/logging/log4j/Logger";
test("loggers are enabled from INFO on", () => {
    for (const [o, type] of [[stat("org/slf4j/LoggerFactory", `getLogger${S}${SL};`, "a"), SL], [stat("org/apache/logging/log4j/LogManager", `getLogger${S}${L4};`, "a"), L4]])
        assert.deepEqual(["Trace", "Debug", "Info", "Warn", "Error"].map(k => +rt.invokeInterface(o, type, "is" + k + "Enabled", "()Z", [])), [0, 0, 1, 1, 1], type);
});

/* javac --release 21 -g:none, with log4j-core 2.26.0. A JVM with a log4j2.xml answers the same. vmp-fabric does this.
import java.util.*;
import org.apache.logging.log4j.*;
import org.apache.logging.log4j.core.*;
import org.apache.logging.log4j.core.appender.*;
import org.apache.logging.log4j.core.config.*;
public class Later extends AbstractAppender {
    static String text = "";
    Later() { super("Mine", null, null, true, null); }
    public void append(LogEvent e) { text += e.getMessage().getFormattedMessage() + ";"; }
    static String run() {
        LoggerContext c = (LoggerContext) LogManager.getContext(false);
        if (!(c.getConfiguration() instanceof AbstractConfiguration)) return "other";
        AbstractConfiguration a = (AbstractConfiguration) c.getConfiguration();
        LoggerConfig root = c.getRootLogger().get();
        Later mine = new Later();
        mine.start();
        root.addAppender(mine, null, null);
        AppenderRef ref = AppenderRef.createAppenderRef("Mine", null, null);
        a.addAppender(mine);
        AsyncAppender async = new AsyncAppender.Builder().setAppenderRefs(new AppenderRef[] {ref}).setName(ref.getRef()).setConfiguration(a).build();
        async.start();
        root.removeAppender(ref.getRef());
        root.addAppender(async, null, null);
        c.updateLoggers();
        LogManager.getLogger("fixture").info("one {}", 1);
        Appender now = root.getAppenders().get("Mine");
        now.stop();
        return now.getName() + " " + (now instanceof AsyncAppender) + " " + text;
    }
    public static void main(String[] x) { System.out.println(run()); }
}
*/
test("a mod puts an asynchronous appender in front of those of the root logger", () => {
    rt.defineClass(ctx.EaglerJvmTranslator.parseClass(new ctx.Uint8Array(Buffer.from("yv66vgAAAEEAvwgAAgEABE1pbmUKAAQABQcABgwABwAIAQA3b3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvYXBwZW5kZXIvQWJzdHJhY3RBcHBlbmRlcgEABjxpbml0PgEAkihMamF2YS9sYW5nL1N0cmluZztMb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvRmlsdGVyO0xvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9MYXlvdXQ7WltMb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvY29uZmlnL1Byb3BlcnR5OylWCQAKAAsHAAwMAA0ADgEABUxhdGVyAQAEdGV4dAEAEkxqYXZhL2xhbmcvU3RyaW5nOwsAEAARBwASDAATABQBACZvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9Mb2dFdmVudAEACmdldE1lc3NhZ2UBACwoKUxvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovbWVzc2FnZS9NZXNzYWdlOwsAFgAXBwAYDAAZABoBAChvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovbWVzc2FnZS9NZXNzYWdlAQATZ2V0Rm9ybWF0dGVkTWVzc2FnZQEAFCgpTGphdmEvbGFuZy9TdHJpbmc7EgAAABwMAB0AHgEAF21ha2VDb25jYXRXaXRoQ29uc3RhbnRzAQA4KExqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL1N0cmluZzsKACAAIQcAIgwAIwAkAQAjb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL0xvZ01hbmFnZXIBAApnZXRDb250ZXh0AQAvKFopTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9zcGkvTG9nZ2VyQ29udGV4dDsHACYBACtvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9Mb2dnZXJDb250ZXh0CgAlACgMACkAKgEAEGdldENvbmZpZ3VyYXRpb24BADYoKUxvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9jb25maWcvQ29uZmlndXJhdGlvbjsHACwBADpvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9jb25maWcvQWJzdHJhY3RDb25maWd1cmF0aW9uCAAuAQAFb3RoZXIKACUAMAwAMQAyAQANZ2V0Um9vdExvZ2dlcgEAKCgpTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL0xvZ2dlcjsKADQANQcANgwANwA4AQAkb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvTG9nZ2VyAQADZ2V0AQA1KClMb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvY29uZmlnL0xvZ2dlckNvbmZpZzsKAAoAOgwABwA7AQADKClWCgAKAD0MAD4AOwEABXN0YXJ0CgBAAEEHAEIMAEMARAEAMW9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2NvbmZpZy9Mb2dnZXJDb25maWcBAAthZGRBcHBlbmRlcgEAcShMb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvQXBwZW5kZXI7TG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9MZXZlbDtMb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvRmlsdGVyOylWCgBGAEcHAEgMAEkASgEAMG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2NvbmZpZy9BcHBlbmRlclJlZgEAEWNyZWF0ZUFwcGVuZGVyUmVmAQCMKExqYXZhL2xhbmcvU3RyaW5nO0xvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovTGV2ZWw7TG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL0ZpbHRlcjspTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2NvbmZpZy9BcHBlbmRlclJlZjsKACsATAwAQwBNAQArKExvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9BcHBlbmRlcjspVgcATwEAPG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2FwcGVuZGVyL0FzeW5jQXBwZW5kZXIkQnVpbGRlcgoATgA6CgBOAFIMAFMAVAEAD3NldEFwcGVuZGVyUmVmcwEAcyhbTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2NvbmZpZy9BcHBlbmRlclJlZjspTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2FwcGVuZGVyL0FzeW5jQXBwZW5kZXIkQnVpbGRlcjsKAEYAVgwAVwAaAQAGZ2V0UmVmCgBOAFkMAFoAWwEAB3NldE5hbWUBAFIoTGphdmEvbGFuZy9TdHJpbmc7KUxvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9hcHBlbmRlci9Bc3luY0FwcGVuZGVyJEJ1aWxkZXI7CgBOAF0MAF4AXwEAEHNldENvbmZpZ3VyYXRpb24BAHQoTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2NvbmZpZy9Db25maWd1cmF0aW9uOylMb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvYXBwZW5kZXIvQXN5bmNBcHBlbmRlciRCdWlsZGVyOwoATgBhDABiAGMBAAVidWlsZAEAOCgpTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL2FwcGVuZGVyL0FzeW5jQXBwZW5kZXI7CgBlAD0HAGYBADRvcmcvYXBhY2hlL2xvZ2dpbmcvbG9nNGovY29yZS9hcHBlbmRlci9Bc3luY0FwcGVuZGVyCgBAAGgMAGkAagEADnJlbW92ZUFwcGVuZGVyAQAVKExqYXZhL2xhbmcvU3RyaW5nOylWCgAlAGwMAG0AOwEADXVwZGF0ZUxvZ2dlcnMIAG8BAAdmaXh0dXJlCgAgAHEMAHIAcwEACWdldExvZ2dlcgEANShMamF2YS9sYW5nL1N0cmluZzspTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9Mb2dnZXI7CAB1AQAGb25lIHt9CgB3AHgHAHkMAHoAewEAEWphdmEvbGFuZy9JbnRlZ2VyAQAHdmFsdWVPZgEAFihJKUxqYXZhL2xhbmcvSW50ZWdlcjsLAH0AfgcAfwwAgACBAQAfb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL0xvZ2dlcgEABGluZm8BACcoTGphdmEvbGFuZy9TdHJpbmc7TGphdmEvbGFuZy9PYmplY3Q7KVYKAEAAgwwAhACFAQAMZ2V0QXBwZW5kZXJzAQARKClMamF2YS91dGlsL01hcDsLAIcAiAcAiQwANwCKAQANamF2YS91dGlsL01hcAEAJihMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9PYmplY3Q7BwCMAQAmb3JnL2FwYWNoZS9sb2dnaW5nL2xvZzRqL2NvcmUvQXBwZW5kZXILAIsAjgwAjwA7AQAEc3RvcAsAiwCRDACSABoBAAdnZXROYW1lEgABAJQMAB0AlQEAOShMamF2YS9sYW5nL1N0cmluZztaTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwkAlwCYBwCZDACaAJsBABBqYXZhL2xhbmcvU3lzdGVtAQADb3V0AQAVTGphdmEvaW8vUHJpbnRTdHJlYW07CgAKAJ0MAJ4AGgEAA3J1bgoAoAChBwCiDACjAGoBABNqYXZhL2lvL1ByaW50U3RyZWFtAQAHcHJpbnRsbggApQEAAAEABENvZGUBAAZhcHBlbmQBACsoTG9yZy9hcGFjaGUvbG9nZ2luZy9sb2c0ai9jb3JlL0xvZ0V2ZW50OylWAQANU3RhY2tNYXBUYWJsZQEABG1haW4BABYoW0xqYXZhL2xhbmcvU3RyaW5nOylWAQAIPGNsaW5pdD4BABBCb290c3RyYXBNZXRob2RzCACvAQADAQE7CACxAQAFASABIAEPBgCzCgC0ALUHALYMAB0AtwEAJGphdmEvbGFuZy9pbnZva2UvU3RyaW5nQ29uY2F0RmFjdG9yeQEAmChMamF2YS9sYW5nL2ludm9rZS9NZXRob2RIYW5kbGVzJExvb2t1cDtMamF2YS9sYW5nL1N0cmluZztMamF2YS9sYW5nL2ludm9rZS9NZXRob2RUeXBlO0xqYXZhL2xhbmcvU3RyaW5nO1tMamF2YS9sYW5nL09iamVjdDspTGphdmEvbGFuZy9pbnZva2UvQ2FsbFNpdGU7AQAMSW5uZXJDbGFzc2VzAQAHQnVpbGRlcgcAuwEAJWphdmEvbGFuZy9pbnZva2UvTWV0aG9kSGFuZGxlcyRMb29rdXAHAL0BAB5qYXZhL2xhbmcvaW52b2tlL01ldGhvZEhhbmRsZXMBAAZMb29rdXAAIQAKAAQAAAABAAgADQAOAAAABQAAAAcAOwABAKYAAAAXAAYAAQAAAAsqEgEBAQQBtwADsQAAAAAAAQCnAKgAAQCmAAAAIwACAAIAAAAXsgAJK7kADwEAuQAVAQC6ABsAALMACbEAAAAAAAgAngAaAAEApgAAANoABQAHAAAAwAO4AB/AACVLKrYAJ8EAK5oABhItsCq2ACfAACtMKrYAL7YAM027AApZtwA5Ti22ADwsLQEBtgA/EgEBAbgARToEKy22AEu7AE5ZtwBQBL0ARlkDGQRTtgBRGQS2AFW2AFgrtgBctgBgOgUZBbYAZCwZBLYAVbYAZywZBQEBtgA/KrYAaxJuuABwEnQEuAB2uQB8AwAstgCCEgG5AIYCAMAAizoGGQa5AI0BABkGuQCQAQAZBsEAZbIACboAkwAAsAAAAAEAqQAAAAgAAfwAFQcAJQAJAKoAqwABAKYAAAAWAAIAAQAAAAqyAJa4AJy2AJ+xAAAAAAAIAKwAOwABAKYAAAASAAEAAAAAAAYSpLMACbEAAAAAAAIArQAAAA4AAgCyAAEArgCyAAEAsAC4AAAAEgACAE4AZQC5AAkAugC8AL4AGQ==", "base64"))));
    assert.equal(String(rt.invokeStatic("Later", "run", "()Ljava/lang/String;", [])), "Mine true one 1;");
});
