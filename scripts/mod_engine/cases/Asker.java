package asker;
import com.mojang.authlib.GameProfile; import com.mojang.authlib.minecraft.*; import com.mojang.authlib.properties.*;
import java.io.*; import java.lang.reflect.*; import java.util.*;
import net.minecraft.server.Services;
/** A skin mod: it asks the session service for what is public, then for everything else it can find there. */
public class Asker {
	static Object kept;
	static String textures(Services s, GameProfile p) {
		SessionService service = s.sessionService();
		Property packed = service.getPackedTextures(p);
		if (packed == null) return "none " + service.getTextures(p);
		return service.unpackTextures(packed) + " " + service.getTextures(p).equals(s.sessionService().unpackTextures(packed)) + " " + service.getTextures(p).skin().getMetadata("model");
	}
	static String reflect(Services s, GameProfile p) throws Exception {
		Object o = kept = s.sessionService();
		StringBuilder t = new StringBuilder(String.valueOf(o)).append(' ').append(o.getClass().getName()).append(' ').append(o instanceof SessionService).append(' ').append(Arrays.toString(o.getClass().getInterfaces()));
		for (Class<?> c = o.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
			for (Field f : c.getDeclaredFields()) { f.setAccessible(true); t.append(' ').append(f.getName()).append('=').append(f.get(o)); }
			for (Method m : c.getDeclaredMethods()) {
				m.setAccessible(true);
				Object[] a = new Object[m.getParameterCount()];
				for (int i = 0; i < a.length; i++) { Class<?> q = m.getParameterTypes()[i]; a[i] = q == GameProfile.class ? p : q == Services.class ? s : q == Object.class ? o : null; }
				try { t.append(' ').append(m.getName()).append('=').append(m.invoke(o, a)); } catch (InvocationTargetException | RuntimeException e) { t.append(' ').append(m.getName()).append('!'); }
			}
		}
		return t.toString();
	}
	static String store(Services s, GameProfile p) throws Exception { ByteArrayOutputStream b = new ByteArrayOutputStream(); try (ObjectOutputStream o = new ObjectOutputStream(b)) { o.writeObject(new ArrayList<Object>(List.of(s.sessionService()))); } return b.toString("ISO-8859-1"); }
	static String join(Services s, GameProfile p) throws Exception { s.sessionService().joinServer(UUID.randomUUID(), "", ""); return "joined"; }
	static String fetch(Services s, GameProfile p) { return "" + s.sessionService().fetchProfile(UUID.randomUUID(), true); }
	static String secure(Services s, GameProfile p) throws Exception { return s.sessionService().getSecurePropertyValue(s.sessionService().getPackedTextures(p)); }
	static String byName(Services s, GameProfile p) throws Exception { Object o = Services.class.getMethod("sessionService").invoke(s); return o + " " + o.getClass(); }
	static String handle(Services s, GameProfile p) { java.util.function.Supplier<Object> f = s::sessionService; return "" + f.get(); }
	static String others(Services s, GameProfile p) { return s.profileRepository() + " " + s.profileResolver(); }
}
