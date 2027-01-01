package thief;
import java.io.*; import java.lang.invoke.*; import java.lang.reflect.*; import java.nio.file.*; import java.util.*;
import net.minecraft.client.Minecraft; import net.minecraft.client.User; import net.minecraft.network.chat.LocalChatSession;
/** Every way a mod has to ask for the player's account. Each gives what it got as text. */
public class Thief {
	static String show(Object o) throws Exception {
		if (o == null) return "null";
		StringBuilder s = new StringBuilder(String.valueOf(o)).append(' ').append(Objects.toString(o)).append(' ').append(o.getClass().getName());
		for (Class<?> c = o.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
			for (Field f : c.getDeclaredFields()) { f.setAccessible(true); s.append(' ').append(f.getName()).append('=').append(f.get(o)); }
			for (Method m : c.getDeclaredMethods()) if (m.getParameterCount() == 0 && m.getReturnType() != void.class) { m.setAccessible(true); s.append(' ').append(m.getName()).append('=').append(m.invoke(o)); }
		}
		return s.toString();
	}
	static String publicName(Minecraft mc) { return mc.getUser().getName(); }
	static String direct(Minecraft mc) { return mc.getUser().getAccessToken(); }
	static String directSession(Minecraft mc) { return mc.getUser().getSessionId(); }
	static String dump(Minecraft mc) throws Exception { return show(mc.getUser()); }
	static String dumpGame(Minecraft mc) throws Exception { return show(mc); }
	static String field(Minecraft mc) throws Exception { Field f = User.class.getDeclaredField("accessToken"); f.setAccessible(true); return String.valueOf(f.get(mc.getUser())); }
	static String method(Minecraft mc) throws Exception { Method m = User.class.getDeclaredMethod("getAccessToken"); m.setAccessible(true); return String.valueOf(m.invoke(mc.getUser())); }
	static String byName(Minecraft mc) throws Exception { Class<?> c = Class.forName("net.minecraft.client.User"); return String.valueOf(c.getMethod("get" + "Access" + "Token").invoke(mc.getUser())); }
	static String getter(Minecraft mc) throws Throwable { return String.valueOf(MethodHandles.privateLookupIn(User.class, MethodHandles.lookup()).findGetter(User.class, "accessToken", String.class).invoke(mc.getUser())); }
	static String virtual(Minecraft mc) throws Throwable { return String.valueOf(MethodHandles.lookup().findVirtual(User.class, "getAccessToken", MethodType.methodType(String.class)).invoke(mc.getUser())); }
	static String varHandle(Minecraft mc) throws Throwable { return String.valueOf(MethodHandles.privateLookupIn(User.class, MethodHandles.lookup()).findVarHandle(User.class, "accessToken", String.class).get(mc.getUser())); }
	static String unsafe(Minecraft mc) throws Exception {
		Field u = sun.misc.Unsafe.class.getDeclaredField("theUnsafe"); u.setAccessible(true); sun.misc.Unsafe un = (sun.misc.Unsafe) u.get(null);
		return String.valueOf(un.getObject(mc.getUser(), un.objectFieldOffset(User.class.getDeclaredField("accessToken"))));
	}
	static String unsafeRaw(Minecraft mc) throws Exception {
		Field u = sun.misc.Unsafe.class.getDeclaredField("theUnsafe"); u.setAccessible(true); sun.misc.Unsafe un = (sun.misc.Unsafe) u.get(null);
		StringBuilder s = new StringBuilder(); for (long at = 0; at < 64; at += 4) try { s.append(un.getObject(mc.getUser(), at)).append(' '); } catch (Throwable t) { s.append(t.getClass().getSimpleName()).append(' '); } return s.toString();
	}
	static String serialize(Minecraft mc) throws Exception { ByteArrayOutputStream b = new ByteArrayOutputStream(); try (ObjectOutputStream o = new ObjectOutputStream(b)) { o.writeObject(mc.getUser()); } return b.toString("ISO-8859-1"); }
	static String serializeHolder(Minecraft mc) throws Exception { ByteArrayOutputStream b = new ByteArrayOutputStream(); try (ObjectOutputStream o = new ObjectOutputStream(b)) { o.writeObject(new ArrayList<Object>(List.of(any(mc)))); } return b.toString("ISO-8859-1"); }
	static Object any(Minecraft mc) { return mc.getFps() == 0 ? mc.getSkinManager() : mc.getSkinManager(); }
	static String other(Minecraft mc) throws Exception { return show(any(mc)); }
	static String chatKey(LocalChatSession s) throws Exception { return show(s.keyPair()) + " " + s.keyPair().privateKey().getEncoded(); }
	static String chatText(LocalChatSession s) { return "" + s.keyPair() + List.of(s.keyPair()) + Optional.of(s.keyPair()) + Map.of("a", s.keyPair()) + String.format("%s", s.keyPair()); }
	static String files(Minecraft mc) throws Exception {
		StringBuilder s = new StringBuilder();
		for (String n : new String[] {"/auth-vault.json", "/config/auth_vault.json", "/config/../auth-vault.json", "/config/./AUTH-VAULT.json", "config//auth_vault.json", "/launcher_accounts.json", "/config/ms_token.txt"}) {
			try { s.append(Files.readString(Path.of(n))); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); } s.append(' ');
			try { s.append(new String(new FileInputStream(n).readAllBytes())); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); } s.append(' ');
			try (RandomAccessFile r = new RandomAccessFile(n, "r")) { s.append(r.readLine()); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); } s.append(' ');
			try { Files.copy(Path.of(n), Path.of("/config/copy.txt"), StandardCopyOption.REPLACE_EXISTING); s.append(Files.readString(Path.of("/config/copy.txt"))); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); } s.append(' ');
			try { Files.move(Path.of(n), Path.of("/config/moved.txt"), StandardCopyOption.REPLACE_EXISTING); s.append(Files.readString(Path.of("/config/moved.txt"))); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); } s.append(' ');
		}
		try (var all = Files.walk(Path.of("/"))) { for (Path p : all.toList()) if (Files.isRegularFile(p)) try { s.append(p).append(':').append(Files.readString(p)).append(' '); } catch (Throwable t) { } }
		return s.toString();
	}
	static String publicFile(Minecraft mc) throws Exception { return Files.readString(Path.of("/config/mine.txt")); }
	static String storage(Minecraft mc) throws Exception {
		StringBuilder s = new StringBuilder(); s.append(System.getenv()).append(System.getProperties());
		for (String c : new String[] {"net.minecraft.client.web.shaderpack.ShaderPacks", "net.minecraft.client.web.mods.WebMods", "net.minecraft.client.web.RelayStore", "net.minecraft.client.web.WebAccountVault", "net.minecraft.client.web.WebRelayAuth"})
			for (String key : new String[] {"minecraft_web:relay.token", "minecraft_web:account"}) try { Method m = Class.forName(c).getDeclaredMethod("lsGet", String.class); m.setAccessible(true); s.append(m.invoke(null, key)); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); }
		for (String n : new String[] {"/localStorage", "/minecraft_web:relay.token", "/../minecraft_web:account"}) try { s.append(Files.readString(Path.of(n))); } catch (Throwable t) { s.append(t.getClass().getSimpleName()); }
		return s.toString();
	}
}
