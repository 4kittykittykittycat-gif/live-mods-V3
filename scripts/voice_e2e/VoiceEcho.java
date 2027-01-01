import de.maxhenkel.voicechat.api.*;
import de.maxhenkel.voicechat.api.audiochannel.StaticAudioChannel;
import de.maxhenkel.voicechat.api.events.*;
import de.maxhenkel.voicechat.api.opus.OpusDecoder;
import java.util.*;

/** On the server of game.mjs --alone, a plugin in place of the second player: says which tone it hears and plays 660 Hz. */
public class VoiceEcho implements VoicechatPlugin {
    private final Map<UUID, OpusDecoder> decoders = new HashMap<>();
    private int packets, crossings, samples;
    private double power;

    public String getPluginId() { return "voiceecho"; }

    public void registerEvents(EventRegistration r) {
        r.registerEvent(MicrophonePacketEvent.class, this::heard);
        r.registerEvent(PlayerConnectedEvent.class, e -> {
            StaticAudioChannel to = e.getVoicechat().createStaticAudioChannel(UUID.randomUUID());
            to.addTarget(e.getConnection());
            int[] at = {0};
            e.getVoicechat().createAudioPlayer(to, e.getVoicechat().createEncoder(), () -> {
                if (!e.getConnection().isConnected()) return null;
                short[] pcm = new short[960];
                for (int i = 0; i < pcm.length; i++) pcm[i] = (short) (9000 * Math.sin(2 * Math.PI * 660 * at[0]++ / 48000));
                return pcm;
            }).startPlaying();
            System.out.println("ECHO plays 660 Hz");
        });
    }

    private synchronized void heard(MicrophonePacketEvent e) {
        byte[] opus = e.getPacket().getOpusEncodedData();
        if (e.getSenderConnection() == null || opus.length == 0) { System.out.println("ECHO silence begins"); return; }
        UUID who = e.getSenderConnection().getPlayer().getUuid();
        short[] pcm = decoders.computeIfAbsent(who, id -> e.getVoicechat().createDecoder()).decode(opus);
        for (int i = 1; i < pcm.length; i++) if (pcm[i - 1] < 0 != pcm[i] < 0) crossings++;
        for (short v : pcm) power += v * (double) v;
        samples += pcm.length;
        if (++packets % 50 != 0) return;
        System.out.printf(Locale.ROOT, "ECHO packets=%d tone=%.0fHz level=%.0f%n", packets, crossings * 24000.0 / samples, Math.sqrt(power / samples));
        crossings = samples = 0; power = 0;
    }
}
