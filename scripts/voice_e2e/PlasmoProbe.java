import com.plasmoverse.opus.*;
import java.util.*;
import java.util.concurrent.*;
import javax.sound.sampled.AudioFormat;
import su.plo.voice.api.client.audio.device.*;
import su.plo.voice.api.client.audio.device.source.*;
import su.plo.voice.api.client.event.connection.UdpClientPacketReceivedEvent;
import su.plo.voice.api.client.event.socket.UdpClientConnectedEvent;
import su.plo.voice.api.event.EventPriority;
import su.plo.voice.client.*;
import su.plo.voice.client.audio.device.*;
import su.plo.voice.client.socket.NettyUdpClient;
import su.plo.voice.proto.packets.udp.clientbound.SourceAudioPacket;
import su.plo.voice.proto.packets.udp.serverbound.PlayerAudioPacket;

/** Runs in the browser as a mod: Plasmo Voice's own client object, UDP client, codec, microphone and speaker. */
public class PlasmoProbe implements net.fabricmc.api.ClientModInitializer {
    static void log(String s) { System.out.println("PROBE " + s); }
    public void onInitializeClient() {
        Thread t = new Thread(() -> { try { run(); } catch (Throwable e) { log("FAIL " + e); e.printStackTrace(); } }, "voice-probe");
        t.setDaemon(true); t.start();
    }
    static void run() throws Exception {
        int port = Integer.parseInt(new String(PlasmoProbe.class.getResourceAsStream("/voice-port.txt").readAllBytes()).trim());
        ModVoiceClient client = ModVoiceClient.INSTANCE;
        if (client.getConfig() == null) {
            var init = BaseVoiceClient.class.getDeclaredMethod("onInitialize"); init.setAccessible(true); init.invoke(client);
        }
        log("client " + (client.getConfig() != null));
        AudioFormat mono = new AudioFormat(48000f, 16, 1, true, false);
        AlOutputDevice out = (AlOutputDevice) new AlOutputDeviceFactory(client).openDevice(mono, null);
        for (int i = 0; i < 200 && !out.isOpen(); i++) Thread.sleep(10);
        log("speaker open " + out.isOpen());
        AlSource[] source = {null};
        source[0] = out.createSource(false, AlSourceParams.DEFAULT);
        out.runInContextAsync(() -> source[0].play());
        log("source " + (source[0] != null));
        int[] got = {0}; boolean[] up = {false};
        OpusDecoder dec = OpusDecoder.create(48000, false, 960);
        client.getEventBus().register(client, UdpClientConnectedEvent.class, EventPriority.NORMAL, e -> { up[0] = true; log("udp connected"); });
        client.getEventBus().register(client, UdpClientPacketReceivedEvent.class, EventPriority.NORMAL, e -> {
            if (e.getPacket() instanceof SourceAudioPacket p) try { got[0]++; if (source[0] != null) source[0].write(dec.decode(p.getData()), true); } catch (Throwable x) { log("play FAIL " + x); }
        });
        NettyUdpClient udp = new NettyUdpClient(client, client.getConfig(), new UUID(1, 2));
        udp.connect("voice-server.localhost", port);
        AlInputDeviceFactory mics = new AlInputDeviceFactory(client);
        AlInputDevice mic = (AlInputDevice) mics.openDevice(mono, mics.getDefaultDeviceName());
        mic.start();
        log("microphones " + mics.getDeviceNames());
        log("microphone open " + mic.isOpen());
        OpusEncoder enc = OpusEncoder.create(48000, false, 1024, OpusMode.VOIP);
        enc.setBitrate(64000);
        for (int i = 0; i < 300 && !up[0]; i++) Thread.sleep(10);
        long seq = 0, began = System.currentTimeMillis();
        while (seq < 250 && System.currentTimeMillis() - began < 40000) {
            short[] pcm = mic.available() >= 960 ? mic.read(960) : null;
            if (pcm == null) { Thread.sleep(5); continue; }
            udp.sendPacket(new PlayerAudioPacket(seq++, enc.encode(pcm), new UUID(0, 5), (short) 16, false));
        }
        log("sent " + seq + " in " + (System.currentTimeMillis() - began) + " ms, connected " + udp.isConnected());
        Thread.sleep(1000);
        log("received " + got[0]);
        mic.stop(); mic.close();
        udp.close(su.plo.voice.api.client.event.socket.UdpClientClosedEvent.Reason.DISCONNECT);
        out.close();
        log("closed " + udp.isClosed());
        log("DONE");
    }
}
