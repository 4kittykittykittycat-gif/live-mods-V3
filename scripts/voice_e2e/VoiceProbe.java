import de.maxhenkel.opus4j.OpusEncoder;
import de.maxhenkel.voicechat.api.RawUdpPacket;
import de.maxhenkel.voicechat.plugins.impl.ClientVoicechatSocketImpl;
import de.maxhenkel.voicechat.plugins.impl.opus.*;
import de.maxhenkel.voicechat.voice.client.SoundManager;
import de.maxhenkel.voicechat.voice.client.microphone.ALMicrophone;
import de.maxhenkel.voicechat.voice.common.*;
import io.netty.buffer.Unpooled;
import java.net.*;
import java.util.*;
import net.minecraft.network.FriendlyByteBuf;
import org.lwjgl.openal.AL11;

/** Runs in the browser as a mod: the voice mod's own microphone, codec, cipher, packets, socket and sound code. */
public class VoiceProbe implements net.fabricmc.api.ClientModInitializer {
    static final UUID ID = UUID.fromString("00000000-0000-4000-8000-000000000001");
    static void log(String s) { System.out.println("PROBE " + s); }

    public void onInitializeClient() {
        Thread t = new Thread(() -> { try { run(); } catch (Throwable e) { log("FAIL " + e); e.printStackTrace(); } }, "voice-probe");
        t.setDaemon(true); t.start();
    }
    static void run() throws Exception {
        byte[] key = new byte[16];
        for (int i = 0; i < 16; i++) key[i] = (byte) (i * 7 + 1);
        Secret secret = Secret.fromBytes(key);
        int port = Integer.parseInt(new String(VoiceProbe.class.getResourceAsStream("/voice-port.txt").readAllBytes()).trim());
        ClientVoicechatSocketImpl socket = new ClientVoicechatSocketImpl();
        socket.open();
        SocketAddress server = new InetSocketAddress(InetAddress.getByName("voice-server.localhost"), port);
        log("socket open to " + server);

        SoundManager sound = SoundManager.create(null);
        log("speaker open, max gain " + sound.getMaxGain());
        boolean[] stop = {false};
        int[] got = {0, 0};
        Thread reader = new Thread(() -> {
            try {
                NativeOpusDecoderImpl dec = new NativeOpusDecoderImpl(48000, 1); dec.setFrameSize(960);
                int[] src = {0};
                while (!stop[0]) {
                    RawUdpPacket raw = socket.read();
                    FriendlyByteBuf b = new FriendlyByteBuf(Unpooled.wrappedBuffer(raw.getData()));
                    if (b.readByte() != NetworkMessage.MAGIC_BYTE) { log("bad magic"); continue; }
                    NetworkMessage m = NetworkMessage.readFromBytes(raw.getSocketAddress(), secret, b.readByteArray(), System.currentTimeMillis());
                    if (!(m.getPacket() instanceof PlayerSoundPacket p)) { log("packet " + m.getPacket()); continue; }
                    short[] pcm = dec.decode(p.getData());
                    got[0]++;
                    sound.openContext();
                    try {
                        if (src[0] == 0) { src[0] = AL11.alGenSources(); AL11.alSourcei(src[0], AL11.AL_LOOPING, 0); AL11.alDistanceModel(AL11.AL_LINEAR_DISTANCE); }
                        int done = AL11.alGetSourcei(src[0], AL11.AL_BUFFERS_PROCESSED);
                        for (int i = 0; i < done; i++) AL11.alDeleteBuffers(AL11.alSourceUnqueueBuffers(src[0]));
                        int buf = AL11.alGenBuffers();
                        AL11.alBufferData(buf, AL11.AL_FORMAT_MONO16, pcm, 48000);
                        AL11.alSourceQueueBuffers(src[0], buf);
                        int state = AL11.alGetSourcei(src[0], AL11.AL_SOURCE_STATE);
                        if (state != AL11.AL_PLAYING && AL11.alGetSourcei(src[0], AL11.AL_BUFFERS_QUEUED) >= 4) { AL11.alSourcePlay(src[0]); got[1]++; }
                        if (SoundManager.checkAlError()) log("AL error");
                    } finally { sound.closeContext(); }
                }
            } catch (Throwable e) { if (!stop[0]) { log("reader FAIL " + e); e.printStackTrace(); } }
        }, "voice-reader");
        reader.setDaemon(true); reader.start();

        log("microphones " + ALMicrophone.canCapture() + " " + ALMicrophone.getAllMicrophones());
        ALMicrophone mic = new ALMicrophone(48000, 960, null);
        mic.open(); mic.start();
        de.maxhenkel.voicechat.natives.OpusManager.init(); log("opus native " + !de.maxhenkel.voicechat.natives.OpusManager.isFailed());
        NativeOpusEncoderImpl enc = new NativeOpusEncoderImpl(48000, 1, OpusEncoder.Application.VOIP); enc.setMaxPayloadSize(1275);
        Thread.sleep(300);
        long seq = 0, encodeNs = 0, began = System.currentTimeMillis();
        while (seq < 250 && System.currentTimeMillis() - began < 40000) {
            if (mic.available() < 960) { Thread.sleep(5); continue; }
            short[] pcm = mic.read();
            long n = System.nanoTime();
            byte[] opus = enc.encode(pcm);
            encodeNs += System.nanoTime() - n;
            byte[] body = new NetworkMessage(new MicPacket(opus, false, seq++)).write(secret);
            FriendlyByteBuf out = new FriendlyByteBuf(Unpooled.buffer());
            out.writeByte(NetworkMessage.MAGIC_BYTE); out.writeUUID(ID); out.writeByteArray(body);
            byte[] bytes = new byte[out.readableBytes()];
            out.readBytes(bytes);
            socket.send(bytes, server);
        }
        log("sent " + seq + " in " + (System.currentTimeMillis() - began) + " ms, encode " + (seq > 0 ? encodeNs / seq / 1000 : 0) + " us each");
        Thread.sleep(1000);
        log("received " + got[0] + " starts " + got[1]);
        stop[0] = true;
        mic.stop(); mic.close(); socket.close(); sound.close();
        log("closed " + socket.isClosed());
        log("DONE");
    }
}
