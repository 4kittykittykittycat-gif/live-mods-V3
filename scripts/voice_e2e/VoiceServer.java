import de.maxhenkel.opus4j.OpusEncoder;
import de.maxhenkel.voicechat.plugins.impl.opus.*;
import de.maxhenkel.voicechat.voice.common.*;
import io.netty.buffer.Unpooled;
import java.net.*;
import java.util.*;
import net.minecraft.network.FriendlyByteBuf;

/** A PC's JVM as the voice server: decrypts and decodes what the browser says with the mod's own code and answers. */
public class VoiceServer {
    public static void main(String[] a) throws Exception {
        byte[] key = new byte[16];
        for (int i = 0; i < 16; i++) key[i] = (byte) (i * 7 + 1);
        Secret secret = Secret.fromBytes(key);
        DatagramSocket s = new DatagramSocket(0, InetAddress.getLoopbackAddress());
        System.out.println("PORT " + s.getLocalPort());
        JavaOpusDecoderImpl dec = new JavaOpusDecoderImpl(48000, 960);
        JavaOpusEncoderImpl enc = new JavaOpusEncoderImpl(48000, 960, 1275, OpusEncoder.Application.VOIP);
        UUID other = UUID.randomUUID();
        byte[] buf = new byte[4096];
        int n = 0, gaps = 0; long next = 0; double hz = 0, level = 0;
        s.setSoTimeout(Integer.parseInt(a[0]));
        try {
            while (true) {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                s.receive(p);
                if (n == 0) s.setSoTimeout(3000);
                FriendlyByteBuf b = new FriendlyByteBuf(Unpooled.wrappedBuffer(Arrays.copyOf(buf, p.getLength())));
                if (b.readByte() != NetworkMessage.MAGIC_BYTE) throw new Exception("magic");
                UUID id = b.readUUID();
                MicPacket m = (MicPacket) NetworkMessage.readFromBytes(p.getSocketAddress(), secret, b.readByteArray(), System.currentTimeMillis()).getPacket();
                if (m.getSequenceNumber() != next) gaps++;
                next = m.getSequenceNumber() + 1;
                short[] pcm = dec.decode(m.getData());
                if (++n > 100) { hz += tone(pcm); double e = 0; for (short v : pcm) e += v * (double) v; level += Math.sqrt(e / pcm.length); }
                byte[] body = new NetworkMessage(new PlayerSoundPacket(other, other, enc.encode(pcm), m.getSequenceNumber(), false, 48f, null)).write(secret);
                FriendlyByteBuf o = new FriendlyByteBuf(Unpooled.buffer());
                o.writeByte(NetworkMessage.MAGIC_BYTE); o.writeByteArray(body);
                byte[] r = new byte[o.readableBytes()];
                o.readBytes(r);
                s.send(new DatagramPacket(r, r.length, p.getSocketAddress()));
            }
        } catch (SocketTimeoutException e) { }
        System.out.printf(Locale.ROOT, "SERVER packets=%d gaps=%d tone=%.0fHz level=%.0f%n", n, gaps, n > 100 ? hz / (n - 100) : 0, n > 100 ? level / (n - 100) : 0);
        System.exit(0);
    }
    static double tone(short[] x) {
        int c = 0;
        for (int i = 1; i < x.length; i++) if (x[i - 1] < 0 != x[i] < 0) c++;
        return c * 48000.0 / 2 / x.length;
    }
}
