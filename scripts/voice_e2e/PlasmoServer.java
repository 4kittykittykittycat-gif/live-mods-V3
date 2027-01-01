import com.google.common.io.*;
import com.plasmoverse.opus.*;
import java.net.*;
import java.util.*;
import su.plo.voice.proto.packets.*;
import su.plo.voice.proto.packets.udp.*;
import su.plo.voice.proto.packets.udp.bothbound.PingPacket;
import su.plo.voice.proto.packets.udp.clientbound.SourceAudioPacket;
import su.plo.voice.proto.packets.udp.serverbound.PlayerAudioPacket;

/** Plasmo Voice's own packets and codec on a JVM: answers pings, decodes every audio packet and sends it back. */
public class PlasmoServer {
    public static void main(String[] a) throws Exception {
        DatagramSocket s = new DatagramSocket(0, InetAddress.getByName("127.0.0.1"));
        s.setSoTimeout(2500);
        System.out.println("PORT " + s.getLocalPort());
        OpusDecoder dec = OpusDecoder.create(48000, false, 960);
        int n = 0, pings = 0; long next = 0, gaps = 0;
        List<short[]> pcm = new ArrayList<>();
        UUID source = new UUID(0, 9);
        SocketAddress peer = null;
        long end = System.currentTimeMillis() + Long.parseLong(a[0]);
        while (System.currentTimeMillis() < end) {
            DatagramPacket p = new DatagramPacket(new byte[4096], 4096);
            try { s.receive(p); } catch (SocketTimeoutException e) { if (n > 0) break; continue; }
            PacketUdp u = PacketUdpCodec.decodeThrowing(ByteStreams.newDataInput(Arrays.copyOf(p.getData(), p.getLength())), PacketDirection.SERVER);
            Packet<?> m = u.getPacket();
            if (m instanceof PingPacket) { if (pings++ == 0) send(s, new PingPacket(), u.getSecret(), p.getSocketAddress()); continue; }
            if (!(m instanceof PlayerAudioPacket v)) { System.out.println("other " + m); continue; }
            if (v.getSequenceNumber() != next) gaps++;
            next = v.getSequenceNumber() + 1; n++;
            pcm.add(dec.decode(v.getData()));
            send(s, new SourceAudioPacket(v.getSequenceNumber(), (byte) 0, v.getData(), source, (short) 16), u.getSecret(), p.getSocketAddress());
        }
        int cross = 0, len = 0; short last = 0;
        for (int i = pcm.size() / 4; i < pcm.size(); i++) for (short x : pcm.get(i)) { if (last < 0 && x >= 0) cross++; last = x; len++; }
        System.out.println("RESULT packets=" + n + " gaps=" + gaps + " tone=" + (len == 0 ? 0 : Math.round(cross * 48000.0 / len)) + "Hz pings=" + pings);
        System.exit(0);
    }
    static void send(DatagramSocket s, Packet<?> m, UUID secret, SocketAddress to) throws Exception {
        byte[] b = PacketUdpCodec.encodeThrowing(m, secret);
        s.send(new DatagramPacket(b, b.length, to));
    }
}
