// Runs the page's Mixin runner over many sets of mods on a desktop JVM and writes down what did not fit. The driver is
// scripts/mod_engine/weave_corpus.mjs; its set.json is the only argument.

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.stream.JsonReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import net.fabricmc.api.EnvType;
import net.fabricmc.loader.impl.FabricLoaderImpl;
import net.fabricmc.loader.impl.ModContainerImpl;
import net.fabricmc.loader.impl.discovery.ModCandidateImpl;
import net.fabricmc.loader.impl.game.GameProvider;
import net.fabricmc.loader.impl.launch.FabricLauncher;
import net.fabricmc.loader.impl.launch.FabricLauncherBase;
import net.fabricmc.loader.impl.launch.MappingConfiguration;
import net.fabricmc.loader.impl.lib.classtweaker.api.ClassTweaker;
import net.fabricmc.loader.impl.metadata.BuiltinModMetadata;
import net.fabricmc.loader.impl.metadata.DependencyOverrides;
import net.fabricmc.loader.impl.metadata.LoaderModMetadata;
import net.fabricmc.loader.impl.metadata.ModMetadataParser;
import net.fabricmc.loader.impl.metadata.VersionOverrides;
import net.fabricmc.loader.impl.transformer.FabricTransformer;
import net.fabricmc.loader.impl.util.log.Log;
import net.fabricmc.loader.impl.util.log.LogCategory;
import net.fabricmc.loader.impl.util.log.LogHandler;
import net.fabricmc.loader.impl.util.log.LogLevel;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.FieldVisitor;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

public final class WeaveCorpus {
	private static final Gson GSON = new GsonBuilder().disableHtmlEscaping().create();
	private static final long LIMIT = 120_000;

	/** What the driver wrote. */
	static final class Settings {
		String jar, runner, packs, rules, corpus, out, digest;
		List<String> libraries, mixin, list, protectedClasses, protectedPrefixes, notNeeded;
		boolean fresh;
	}

	static final class Plan {
		String slug, side, input;
		List<String> own;
		List<Mod> mods;
		List<Config> configs;
	}

	static final class Mod {
		String id, version, file, jar, inside, changed, parent;
		transient Jar archive;
		transient Map<String, byte[]> rewritten;

		/** A file of the mod as the loader of the page gives it out. */
		byte[] read(String path, boolean asShipped) {
			byte[] own = asShipped ? null : rewritten.get(path);
			return own != null ? own : archive.read(path);
		}
	}

	static final class Config {
		String name, mod, text;
		int level;
	}

	// ---- What comes out, in the words of the report.

	/** A mixin that was left out. Without a target it failed before it was tried on any. */
	static final class Failure {
		String mod, config, mixin, target, phase, message, error, desktop;
		boolean required;
	}

	/** A handler that found no place and did not insist on one. */
	static final class Silent {
		String mod, config, mixin, target, handler, annotation;
		int found, expected, scanned;
		Integer desktop;
	}

	/** A mixin that got Mojang's bodies in place of the port's. */
	static final class Restored {
		String mod, config, mixin, target, message;
		List<String> methods;
	}

	/** A class a mixin names that is not there. */
	static final class Missing {
		String mod, config, mixin, target, why;
		boolean required, aborts;
	}

	static final class Result {
		String slug, side, input, error;
		long ms;
		int configs, mixins, targets, applied;
		List<Failure> failures = new ArrayList<>();
		List<Silent> silent = new ArrayList<>();
		List<Restored> restored = new ArrayList<>();
		List<Missing> missing = new ArrayList<>();
		List<String> log = new ArrayList<>();
		Map<String, List<String>> lost = new TreeMap<>();
		/** Whose mixins live in which package. */
		Map<String, String> packages = new TreeMap<>();
		/** The file with what became of each class, see Outcome.keep. */
		Map<String, String> woven = new TreeMap<>();
		List<Link> links = new ArrayList<>();
	}

	/** A reference of a mod's code that leads nowhere in the engine. */
	static final class Link {
		String mod, kind, owner, name, desc, status, desktop;
		int uses;
		List<String> where;
	}

	/** What became of one class with one set of mixins. */
	static final class Outcome {
		int applied;
		List<Failure> failures = new ArrayList<>();
		List<Silent> silent = new ArrayList<>();
		List<Restored> restored = new ArrayList<>();
		String id;
		Shape shape;

		/** Keeps the class for what the driver asks the translator about it: how much of it reaches the engine. */
		void keep(String signature, byte[] woven, byte[] base, String[] edits, String[] restored) throws IOException {
			shape = Shape.of(woven);
			id = HexFormat.of().formatHex(sha1(signature.getBytes(StandardCharsets.UTF_8)));
			JsonObject head = new JsonObject();
			head.add("edits", GSON.toJsonTree(edits));
			head.add("restored", GSON.toJsonTree(restored));
			head.addProperty("woven", woven.length);
			head.addProperty("base", base == null ? 0 : base.length);
			byte[] text = head.toString().getBytes(StandardCharsets.UTF_8);
			Path file = Path.of(set.out, "woven", id + ".bin"), draft = file.resolveSibling(id + ".new");
			try (var out = new java.io.DataOutputStream(new java.io.BufferedOutputStream(Files.newOutputStream(draft)))) {
				out.writeInt(text.length);
				out.write(text);
				out.write(woven);
				if (base != null) {
					out.write(base);
				}
			}
			Files.move(draft, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
		}
	}

	private static byte[] sha1(byte[] bytes) {
		try {
			return MessageDigest.getInstance("SHA-1").digest(bytes);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	// ---- Files.

	static final class Jar {
		private final Path path;
		private JarFile file;
		private Set<String> names;
		private static final LinkedHashMap<Path, Jar> OPEN = new LinkedHashMap<>(16, 0.75f, true);

		Jar(Path path) {
			this.path = path;
		}

		static Jar of(Path path) {
			Jar jar = OPEN.get(path);
			if (jar == null) {
				OPEN.put(path, jar = new Jar(path));
			}
			if (OPEN.size() > 400) {
				var oldest = OPEN.entrySet().iterator();
				Jar old = oldest.next().getValue();
				oldest.remove();
				old.close();
			}
			return jar;
		}

		private void close() {
			try {
				if (file != null) {
					file.close();
				}
			} catch (IOException e) {
				throw new IllegalStateException(e);
			}
			file = null;
		}

		JarFile file() {
			try {
				return file != null ? file : (file = new JarFile(path.toFile(), false, ZipFile.OPEN_READ, Runtime.version()));
			} catch (IOException e) {
				throw new IllegalStateException(path.toString(), e);
			}
		}

		boolean has(String name) {
			if (names == null) {
				names = new HashSet<>();
				file().stream().forEach(entry -> names.add(entry.getName()));
				file().versionedStream().forEach(entry -> names.add(entry.getName()));
			}
			return names.contains(name);
		}

		byte[] read(String name) {
			if (!has(name)) {
				return null;
			}
			JarEntry entry = file().getJarEntry(name);
			if (entry == null || entry.isDirectory()) {
				return null;
			}
			try (InputStream in = file().getInputStream(entry)) {
				return in.readAllBytes();
			} catch (IOException e) {
				throw new IllegalStateException(path + " " + name, e);
			}
		}
	}

	/** The classes of the game and its libraries: as Mojang made them and as the engine's pack has them. */
	static final class Pack {
		private final Map<String, Jar> mojang = new HashMap<>();
		private final Jar game, engine, mixins;
		private final Map<String, String[]> changed = new HashMap<>();
		private final Map<String, String[]> added = new HashMap<>();
		private final Map<String, Integer> kinds = new HashMap<>();
		private final Map<String, byte[]> cache = new LinkedHashMap<>(16, 0.75f, true) {
			@Override
			protected boolean removeEldestEntry(Map.Entry<String, byte[]> eldest) {
				return size() > 12_000;
			}
		};

		Pack(Settings set) {
			game = new Jar(Path.of(set.jar));
			List<String> jars = new ArrayList<>(List.of(set.jar));
			jars.addAll(set.libraries);
			for (String path : jars) {
				Jar jar = new Jar(Path.of(path));
				jar.file().stream().map(ZipEntry::getName).filter(name -> name.endsWith(".class") && !name.startsWith("META-INF/"))
					.forEach(name -> mojang.putIfAbsent(name.substring(0, name.length() - 6), jar));
			}
			engine = set.packs == null ? null : new Jar(Path.of(set.packs, "engine-classes.zip"));
			mixins = set.packs == null ? null : new Jar(Path.of(set.packs, "mixin-classes.zip"));
			if (engine != null) {
				JsonObject ported = JsonParser.parseString(new String(engine.read("port/classes.json"), StandardCharsets.UTF_8)).getAsJsonObject();
				for (Map.Entry<String, JsonElement> entry : ported.entrySet()) {
					JsonArray row = entry.getValue().getAsJsonArray();
					kinds.put(entry.getKey(), row.get(3).getAsInt());
					changed.put(entry.getKey(), GSON.fromJson(row.get(0), String[].class));
					Set<String> own = new LinkedHashSet<>(row.get(2).getAsJsonObject().keySet());
					row.get(1).getAsJsonArray().forEach(method -> own.add(method.getAsString()));
					added.put(entry.getKey(), own.toArray(String[]::new));
				}
			}
		}

		boolean has(String name) {
			return mojang.containsKey(name);
		}

		byte[] mojang(String name) {
			Jar jar = mojang.get(name);
			return jar == null ? null : cache.computeIfAbsent("m" + name, key -> jar.read(name + ".class"));
		}

		/** The class file that goes with the engine, or null when the pack has none. */
		byte[] engine(String name) {
			if (engine == null) {
				return mojang(name);
			}
			byte[] known = cache.get("e" + name);
			if (known == null) {
				known = kinds.containsKey(name) ? engine.read("port/" + name + ".class") : null;
				known = known != null ? known : engine.read(name + ".class");
				if (known != null) {
					cache.put("e" + name, known);
				}
			}
			return known;
		}

		/** The methods with the port's body; null for a class the port left alone or has for itself. */
		String[] changed(String name) {
			Integer kind = kinds.get(name);
			return kind == null || kind != 0 ? null : changed.get(name);
		}

		/** The methods and lambdas only the port has. */
		String[] added(String name) {
			return changed(name) == null ? null : added.get(name);
		}

		byte[] jdk(String name) {
			byte[] stub = mixins == null ? null : mixins.read("jdk/" + name + ".class");
			if (stub != null || mixins != null) {
				return stub;
			}
			try (InputStream in = ClassLoader.getSystemResourceAsStream(name + ".class")) {
				return in == null || !platform(name) ? null : in.readAllBytes();
			} catch (IOException e) {
				throw new IllegalStateException(e);
			}
		}

		private static boolean platform(String name) {
			return name.startsWith("java/") || name.startsWith("javax/") || name.startsWith("jdk/") || name.startsWith("sun/") || name.startsWith("com/sun/");
		}
	}

	// ---- One start of the game: its mods, and the library set up for them.

	static final class Run {
		final Plan plan;
		final Map<String, Mod> mods = new LinkedHashMap<>();
		final Map<String, Mod> owners = new HashMap<>();
		final Map<String, String> texts = new HashMap<>();
		final Path dir;

		Run(Plan plan, Settings set, Path dir) {
			this.plan = plan;
			this.dir = dir;
			for (Mod mod : plan.mods) {
				Path nested = Path.of(set.out, "jars", mod.jar + ".jar");
				mod.archive = Jar.of(Files.exists(nested) ? nested : Path.of(set.corpus, mod.jar + ".jar"));
				mod.rewritten = mod.changed == null ? Map.of() : REWRITTEN.computeIfAbsent(mod.changed, key -> rewritten(set, key));
				mods.put(mod.id, mod);
			}
			plan.configs.forEach(config -> {
				if (config.text != null) {
					texts.putIfAbsent(config.name, config.text);
				}
			});
		}

		private static final Map<String, Map<String, byte[]>> REWRITTEN = new HashMap<>();

		private static Map<String, byte[]> rewritten(Settings set, String key) {
			try {
				byte[] all = Files.readAllBytes(Path.of(set.out, "changed", key + ".bin"));
				Map<String, byte[]> result = new HashMap<>();
				JsonParser.parseString(Files.readString(Path.of(set.out, "changed", key + ".json"))).getAsJsonObject().entrySet().forEach(entry -> {
					int at = entry.getValue().getAsJsonArray().get(0).getAsInt(), size = entry.getValue().getAsJsonArray().get(1).getAsInt();
					result.put(entry.getKey(), Arrays.copyOfRange(all, at, at + size));
				});
				return result;
			} catch (IOException e) {
				throw new IllegalStateException(key, e);
			}
		}

		/** The mod a class or file comes from: the first that has it. */
		Mod owner(String path) {
			if (owners.containsKey(path)) {
				return owners.get(path);
			}
			Mod found = null;
			for (Mod mod : mods.values()) {
				if (mod.archive.has(path)) {
					found = mod;
					break;
				}
			}
			owners.put(path, found);
			return found;
		}

		byte[] file(String path, boolean asShipped) {
			Mod mod = owner(path);
			return mod == null ? null : mod.read(path, asShipped);
		}
	}

	private static Settings set;
	private static Pack pack;
	private static final Map<String, byte[]> LIBRARY = new HashMap<>();

	private static final Map<String, Boolean> GUARDED = new HashMap<>();

	static boolean isProtected(String name) {
		return GUARDED.computeIfAbsent(name, key -> {
			int dollar = name.indexOf('$');
			String base = dollar < 0 ? name : name.substring(0, dollar);
			return set.protectedClasses.contains(base) || set.protectedPrefixes.stream().anyMatch(base::startsWith);
		});
	}

	/** Loads Mixin, the classes of the mods and, when a plugin asks for them, the game's. One for each set-up: Mixin is all statics. */
	static final class RunLoader extends ClassLoader {
		final Run run;

		static {
			registerAsParallelCapable();
		}

		RunLoader(Run run) {
			super(WeaveCorpus.class.getClassLoader());
			this.run = run;
		}

		@Override
		protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
			synchronized (getClassLoadingLock(name)) {
				Class<?> known = findLoadedClass(name);
				if (known != null) {
					return known;
				}
				byte[] own = LIBRARY.get(name.replace('.', '/'));
				if (own != null) {
					return define(name, own);
				}
				try {
					return super.loadClass(name, resolve);
				} catch (ClassNotFoundException e) {
					return findClass(name);
				}
			}
		}

		@Override
		protected Class<?> findClass(String name) throws ClassNotFoundException {
			String internal = name.replace('.', '/');
			byte[] bytes = pack.mojang(internal);
			if (bytes == null) {
				bytes = run.file(internal + ".class", true);
			}
			if (bytes == null) {
				throw new ClassNotFoundException(name);
			}
			return define(name, bytes);
		}

		private Class<?> define(String name, byte[] bytes) {
			String parent = name.substring(0, Math.max(0, name.lastIndexOf('.')));
			if (getDefinedPackage(parent) == null) {
				definePackage(parent, null, null, null, null, null, null, null);
			}
			return defineClass(name, bytes, 0, bytes.length);
		}

		/** Fabric Loader's jar names services for Mixin too. Here they are the runner's. */
		@Override
		public Enumeration<URL> getResources(String name) throws IOException {
			if (!name.startsWith("META-INF/services/org.spongepowered.")) {
				return super.getResources(name);
			}
			Path file = Path.of(set.out, "services", name.substring(18));
			return Files.exists(file) ? Collections.enumeration(List.of(file.toUri().toURL())) : Collections.emptyEnumeration();
		}

		@Override
		protected URL findResource(String name) {
			for (Mod mod : run.mods.values()) {
				if (mod.archive.has(name)) {
					return url(mod.archive, name);
				}
			}
			return pack.game.has(name) ? url(pack.game, name) : null;
		}

		@Override
		protected Enumeration<URL> findResources(String name) {
			List<URL> found = new ArrayList<>();
			for (Mod mod : run.mods.values()) {
				if (mod.archive.has(name)) {
					found.add(url(mod.archive, name));
				}
			}
			if (pack.game.has(name)) {
				found.add(url(pack.game, name));
			}
			return Collections.enumeration(found);
		}

		private static URL url(Jar jar, String name) {
			try {
				return new java.net.URI("jar", jar.path.toUri() + "!/" + name, null).toURL();
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		}
	}

	/** Called from Mixin's classes, see patched. */
	public static final class Hook {
		static Env env;

		/** Mixin starts on a class, maybe once more. */
		public static void attempt(String name) {
			env.attempt();
		}

		public static void injected(Object info) {
			env.injected(info);
		}

		public static void plugin(boolean result, Object mixin, String target) {
			env.plugin(result, mixin, target);
		}

		public static void official(byte[] result, Object mixin, Throwable error) {
			env.official(result, mixin, error);
		}
	}

	/** Mixin with the configurations of one start, over the engine's classes or over Mojang's. */
	static final class Env {
		final Run run;
		final boolean desktop;
		final RunLoader loader;
		final Class<?> web;
		final Method transform, edits, base, restored, mixinsFor;
		final Map<String, Object> configs = new LinkedHashMap<>();
		final Map<String, Config> plans = new LinkedHashMap<>();
		final List<Failure> prepare = new ArrayList<>();
		final List<String> log = new ArrayList<>();
		final Map<String, Set<String>> wanted = new TreeMap<>(), refused = new TreeMap<>();
		final Map<String, String> configOf = new HashMap<>();
		// Of the class under way.
		private List<Failure> failures = new ArrayList<>();
		private List<Silent> attempts = new ArrayList<>();
		private Map<String, Restored> back = new LinkedHashMap<>();

		Env(Run run, boolean desktop) throws Exception {
			this.run = run;
			this.desktop = desktop;
			loader = new RunLoader(run);
			Hook.env = this;
			Launcher.loader = loader;
			Thread.currentThread().setContextClassLoader(loader);
			web = Class.forName(RUNNER + "WebMixin", true, loader);
			Class<?> host = Class.forName(RUNNER + "WebMixin$Host", true, loader);
			Object mine = Proxy.newProxyInstance(loader, new Class<?>[] {host}, (proxy, method, args) -> answer(method.getName(), args));
			method("start", host, boolean.class).invoke(null, mine, run.plan.side.equals("client"));
			Method add = method("addConfig", String.class, String.class, int.class);
			for (Config config : run.plan.configs) {
				if (plans.putIfAbsent(config.name, config) != null) {
					log.add("ERROR Mixin config " + config.name + " of " + config.mod + " is already taken by " + plans.get(config.name).mod);
					continue;
				}
				try {
					add.invoke(null, config.name, config.mod, config.level);
				} catch (InvocationTargetException e) {
					Failure failure = new Failure();
					failure.config = config.name;
					failure.mod = config.mod;
					failure.phase = "config";
					failure.required = true;
					describe(failure, e.getCause());
					prepare.add(failure);
				}
			}
			method("finish").invoke(null);
			transform = method("transform", String.class, byte[].class);
			edits = method("edits");
			base = method("base");
			restored = method("restored");
			mixinsFor = method("mixinsFor", String.class);
			Field list = web.getDeclaredField("CONFIGS");
			list.setAccessible(true);
			transform("net/minecraft/SharedConstants", null);
			for (Object config : (List<?>) list.get(null)) {
				configs.put((String) call(config, "getName"), config);
			}
		}

		private Method method(String name, Class<?>... types) throws NoSuchMethodException {
			Method method = web.getDeclaredMethod(name, types);
			method.setAccessible(true);
			return method;
		}

		// What the page answers the runner, in the translator's JsHost methods. On the desktop side it is what Fabric
		// Loader would: Mojang's classes with every mod's access wideners and injected interfaces.
		private Object answer(String name, Object[] args) throws Throwable {
			switch (name) {
				case "classBytes":
					return classBytes((String) args[0]);
				case "developmentMode":
					return 0;
				case "officialBytes": {
					String cls = (String) args[0];
					return desktop || KEEPS_PORT.contains(cls) || isProtected(cls) || pack.changed(cls) == null ? null : pack.mojang(cls);
				}
				case "added":
					return desktop || isProtected((String) args[0]) ? null : pack.added((String) args[0]);
				case "changed":
					return desktop || isProtected((String) args[0]) ? null : pack.changed((String) args[0]);
				case "resource":
					return resource((String) args[0]);
				case "load":
					try {
						return Class.forName((String) args[0], (Boolean) args[1], loader);
					} catch (LinkageError e) {
						throw e;
					}
				case "log": {
					int level = (Integer) args[0];
					if (level <= 2) {
						String text = List.of("FATAL", "ERROR", "WARN").get(level) + " " + args[1];
						log.add(args[2] == null ? text : text + " | " + chain((Throwable) args[2]));
					}
					return null;
				}
				case "failed":
					failed((String) args[0], (String) args[1], (String) args[2], (Throwable) args[3]);
					return null;
				case "toString":
					return "host";
				default:
					throw new UnsupportedOperationException(name);
			}
		}

		byte[] resource(String path) {
			String text = desktop ? null : run.texts.get(path);
			return text != null ? text.getBytes(StandardCharsets.UTF_8) : run.file(path, desktop);
		}

		byte[] classBytes(String name) {
			if (!desktop) {
				if (isProtected(name)) {
					return null;
				}
				byte[] bytes = pack.engine(name);
				bytes = bytes != null ? bytes : run.file(name + ".class", false);
				return bytes != null ? bytes : pack.jdk(name);
			}
			byte[] bytes = pack.mojang(name);
			bytes = bytes != null ? bytes : run.file(name + ".class", true);
			if (bytes == null) {
				return pack.jdk(name);
			}
			try {
				return FabricTransformer.transform(false, Launcher.side, name.replace('/', '.'), bytes);
			} catch (RuntimeException e) {
				return null;
			}
		}

		private void failed(String target, String mixin, String config, Throwable error) {
			Failure failure = new Failure();
			failure.config = config;
			failure.mixin = mixin;
			failure.target = target;
			failure.mod = modOf(config);
			failure.phase = target == null ? "prepare" : "apply";
			failure.required = required(config);
			describe(failure, error);
			(target == null ? prepare : failures).add(failure);
			if (target != null) {
				back.values().removeIf(row -> row.mixin.equals(mixin));
			}
		}

		/** The mod a configuration belongs to. Some add more of them while Mixin starts. */
		String modOf(String config) {
			Config plan = plans.get(config);
			Mod owner = plan != null ? null : run.owner(config);
			return plan != null ? plan.mod : owner == null ? null : owner.id;
		}

		boolean required(String config) {
			Object live = configs.get(config);
			if (live != null) {
				return (Boolean) call(live, "isRequired");
			}
			byte[] text = run.file(config, desktop);
			if (text == null) {
				return false;
			}
			JsonElement json = JsonParser.parseString(new String(text, StandardCharsets.UTF_8));
			return json.isJsonObject() && json.getAsJsonObject().has("required") && json.getAsJsonObject().get("required").getAsBoolean();
		}

		void attempt() {
			attempts = new ArrayList<>();
		}

		void injected(Object info) {
			int found = (Integer) get(info, "injectedCallbackCount"), expected = (Integer) get(info, "expectedCallbackCount");
			if (found > 0 || expected <= 0) {
				return;
			}
			Object context = get(info, "mixin"), mixin = call(context, "getMixin");
			Silent row = new Silent();
			row.mixin = (String) call(mixin, "getClassName");
			row.config = (String) call(call(mixin, "getConfig"), "getName");
			row.mod = modOf(row.config);
			row.target = (String) call(context, "getTargetClassRef");
			row.handler = get(info, "methodName") + (String) get(get(info, "method"), "desc");
			row.annotation = (String) get(info, "annotationType");
			row.found = found;
			row.expected = expected;
			row.scanned = (Integer) get(info, "targetCount");
			attempts.add(row);
		}

		void plugin(boolean result, Object mixin, String target) {
			String name = (String) call(mixin, "getClassName");
			(result ? wanted : refused).computeIfAbsent(name, key -> new TreeSet<>()).add(target.replace('.', '/'));
			configOf.put(name, (String) call(call(mixin, "getConfig"), "getName"));
		}

		void official(byte[] result, Object mixin, Throwable error) {
			if (result == null) {
				return;
			}
			String name = (String) call(mixin, "getClassName");
			Restored row = back.computeIfAbsent(name, key -> new Restored());
			if (row.mixin == null) {
				row.mixin = name;
				row.config = (String) call(call(mixin, "getConfig"), "getName");
				row.mod = modOf(row.config);
				row.message = innermost(error);
			}
		}

		/** One class through Mixin. With a signature the result is kept. */
		Outcome transform(String name, String signature) throws Exception {
			Hook.env = this;
			Launcher.loader = loader;
			Thread.currentThread().setContextClassLoader(loader);
			failures = new ArrayList<>();
			attempts = new ArrayList<>();
			back = new LinkedHashMap<>();
			Outcome outcome = new Outcome();
			byte[] bytes = classBytes(name);
			if (bytes == null) {
				return null;
			}
			byte[] result = null;
			try {
				result = (byte[]) transform.invoke(null, name.replace('/', '.'), bytes);
			} catch (InvocationTargetException e) {
				Failure failure = new Failure();
				failure.target = name.replace('/', '.');
				failure.phase = "class";
				failure.required = true;
				describe(failure, e.getCause());
				failures.add(failure);
			}
			outcome.failures = failures;
			outcome.silent = attempts;
			outcome.applied = mixins(name).size();
			String[] methods = result == null ? null : (String[]) restored.invoke(null);
			if (signature != null && result != null && result != bytes) {
				outcome.keep(signature, result, (byte[]) base.invoke(null), (String[]) edits.invoke(null), methods);
			}
			if (methods != null) {
				for (Restored row : back.values()) {
					row.target = name;
					row.methods = List.of(methods);
					outcome.restored.add(row);
				}
			}
			return outcome;
		}

		List<Object> mixins(String name) {
			try {
				List<Object> result = new ArrayList<>();
				((List<?>) mixinsFor.invoke(null, name.replace('/', '.'))).forEach(list -> result.addAll((List<?>) list));
				return result;
			} catch (ReflectiveOperationException e) {
				throw new IllegalStateException(e);
			}
		}

		Set<String> targets() {
			Set<String> result = new TreeSet<>();
			for (Object config : configs.values()) {
				for (Object target : (Collection<?>) call(config, "getTargets")) {
					result.add(((String) target).replace('.', '/'));
				}
			}
			return result;
		}
	}

	// ---- Small things.

	private static final String RUNNER = "net.minecraft.client.web.mixin.";
	/** The screens of the port that never get Mojang's bodies back: WEB_UI_NO_OFFICIAL_FALLBACK of the translator. */
	private static final Set<String> KEEPS_PORT = new HashSet<>();
	/** Members found by reflection. Emptied after each target, as it holds the target's classes. */
	private static final Map<Class<?>, Map<String, Object>> MEMBERS = new IdentityHashMap<>();

	private static Object get(Object of, String name) {
		try {
			Field field = (Field) MEMBERS.computeIfAbsent(of.getClass(), key -> new HashMap<>()).computeIfAbsent(name, key -> {
				for (Class<?> c = of.getClass(); c != null; c = c.getSuperclass()) {
					for (Field each : c.getDeclaredFields()) {
						if (each.getName().equals(name)) {
							each.setAccessible(true);
							return each;
						}
					}
				}
				throw new IllegalStateException("No field " + name + " in " + of.getClass());
			});
			return field.get(of);
		} catch (IllegalAccessException e) {
			throw new IllegalStateException(e);
		}
	}

	private static Object call(Object of, String name) {
		try {
			Method method = (Method) MEMBERS.computeIfAbsent(of.getClass(), key -> new HashMap<>()).computeIfAbsent(name + "()", key -> {
				for (Class<?> c = of.getClass(); c != null; c = c.getSuperclass()) {
					for (Method each : c.getDeclaredMethods()) {
						if (each.getName().equals(name) && each.getParameterCount() == 0 && !each.isBridge()) {
							each.setAccessible(true);
							return each;
						}
					}
				}
				throw new IllegalStateException("No method " + name + " in " + of.getClass());
			});
			return method.invoke(of);
		} catch (InvocationTargetException e) {
			throw new IllegalStateException(e.getCause());
		} catch (IllegalAccessException e) {
			throw new IllegalStateException(e);
		}
	}

	private static String innermost(Throwable error) {
		Throwable cause = error;
		for (int i = 0; i < 16 && cause.getCause() != null; i++) {
			cause = cause.getCause();
		}
		return cause.getClass().getSimpleName() + ": " + cause.getMessage();
	}

	private static String chain(Throwable error) {
		StringBuilder text = new StringBuilder();
		for (Throwable cause = error; cause != null && text.length() < 4000; cause = cause.getCause()) {
			text.append(text.isEmpty() ? "" : " <- ").append(cause.getClass().getSimpleName()).append(": ").append(cause.getMessage());
			if (cause.getCause() == null && cause.getStackTrace().length > 0) {
				text.append(" at ").append(cause.getStackTrace()[0]);
			}
		}
		return text.toString();
	}

	private static void describe(Failure failure, Throwable error) {
		failure.message = innermost(error);
		failure.error = chain(error);
	}

	// ---- Fabric Loader as the plugins of the mods see it.

	static final class Launcher extends FabricLauncherBase {
		static RunLoader loader;
		static EnvType side;
		private final MappingConfiguration mappings = new MappingConfiguration();

		@Override
		public MappingConfiguration getMappingConfiguration() {
			return mappings;
		}

		@Override
		public void addToClassPath(Path path, String... prefixes) {
		}

		@Override
		public void setAllowedPrefixes(Path path, String... prefixes) {
		}

		@Override
		public void setValidParentClassPath(Collection<Path> paths) {
		}

		@Override
		public EnvType getEnvironmentType() {
			return side;
		}

		@Override
		public boolean isClassLoaded(String name) {
			return false;
		}

		@Override
		public Class<?> loadIntoTarget(String name) throws ClassNotFoundException {
			return loader.loadClass(name);
		}

		@Override
		public InputStream getResourceAsStream(String name) {
			return loader.getResourceAsStream(name);
		}

		@Override
		public ClassLoader getTargetClassLoader() {
			return loader;
		}

		@Override
		public byte[] getClassByteArray(String name, boolean runTransformers) {
			return Hook.env.classBytes(name.replace('.', '/'));
		}

		@Override
		public java.util.jar.Manifest getManifest(Path path) {
			return null;
		}

		@Override
		public String getEntrypoint() {
			return "net.minecraft.client.main.Main";
		}

		@Override
		public List<Path> getClassPath() {
			return List.of();
		}
	}

	/** The real loader, filled with the mods of one start. Its class is shared, so its state is replaced. */
	static final class Fabric {
		private static final Map<String, LoaderModMetadata> METADATA = new HashMap<>();
		private static VersionOverrides versions;
		private static DependencyOverrides dependencies;

		static void enter(Run run) throws Exception {
			Launcher.side = run.plan.side.equals("client") ? EnvType.CLIENT : EnvType.SERVER;
			if (FabricLauncherBase.getLauncher() == null) {
				new Launcher();
				versions = new VersionOverrides();
				dependencies = new DependencyOverrides(run.dir);
			}
			FabricLoaderImpl loader = FabricLoaderImpl.INSTANCE;
			Object mixins = get(loader, "modMap");
			((Map<?, ?>) mixins).clear();
			put(loader, "mods", new ArrayList<>());
			for (String name : List.of("adapterMap")) {
				((Map<?, ?>) get(loader, name)).clear();
			}
			put(loader, "classTweaker", ClassTweaker.newInstance());
			put(loader, "entrypointStorage", make("net.fabricmc.loader.impl.entrypoint.EntrypointStorage"));
			put(loader, "objectShare", make("net.fabricmc.loader.impl.ObjectShareImpl"));
			loader.setGameProvider((GameProvider) Proxy.newProxyInstance(WeaveCorpus.class.getClassLoader(), new Class<?>[] {GameProvider.class},
				(proxy, method, args) -> provider(run, method, args)));
			for (String[] builtin : new String[][] {{"minecraft", "26.3", "Minecraft"}, {"java", "25", "OpenJDK 64-Bit Server VM"},
					{"fabricloader", "0.20.0", "Fabric Loader"}, {"mixinextras", "0.5.5", "MixinExtras"}}) {
				var metadata = new BuiltinModMetadata.Builder(builtin[0], builtin[1]).setName(builtin[2]).build();
				add(loader, (ModCandidateImpl) invoke(ModCandidateImpl.class, "createBuiltin",
					new GameProvider.BuiltinMod(List.of(Path.of(set.jar)), metadata), versions, dependencies));
			}
			Map<String, ModCandidateImpl> candidates = new HashMap<>();
			List<Mod> order = new ArrayList<>(run.mods.values());
			Map<String, List<Mod>> inside = new HashMap<>();
			order.forEach(mod -> {
				if (mod.parent != null) {
					inside.computeIfAbsent(mod.parent, key -> new ArrayList<>()).add(mod);
				}
			});
			for (Mod mod : order) {
				add(loader, candidate(mod, inside, candidates));
			}
		}

		private static ModCandidateImpl candidate(Mod mod, Map<String, List<Mod>> inside, Map<String, ModCandidateImpl> made) throws Exception {
			ModCandidateImpl known = made.get(mod.id);
			if (known != null) {
				return known;
			}
			List<ModCandidateImpl> nested = new ArrayList<>();
			for (Mod inner : inside.getOrDefault(mod.id, List.of())) {
				nested.add(candidate(inner, inside, made));
			}
			LoaderModMetadata metadata = METADATA.get(mod.jar);
			if (metadata == null) {
				metadata = ModMetadataParser.parseMetadata(new ByteArrayInputStream(mod.archive.read("fabric.mod.json")), mod.file, List.of(), versions, dependencies, false);
				METADATA.put(mod.jar, metadata);
			}
			known = (ModCandidateImpl) invoke(ModCandidateImpl.class, "createPlain", List.of(mod.archive.path), metadata, false, nested);
			made.put(mod.id, known);
			return known;
		}

		private static void add(FabricLoaderImpl loader, ModCandidateImpl candidate) throws Exception {
			invoke(loader, "addMod", candidate);
		}

		private static Object provider(Run run, Method method, Object[] args) throws Throwable {
			return switch (method.getName()) {
				case "getGameId" -> "minecraft";
				case "getGameName" -> "Minecraft";
				case "getRawGameVersion", "getNormalizedGameVersion" -> "26.3";
				case "getLaunchDirectory" -> run.dir;
				case "getLaunchArguments" -> new String[0];
				case "getEntrypoint" -> "net.minecraft.client.main.Main";
				case "getBuiltinMods" -> List.of();
				case "getRuntimeNamespace", "getDefaultModDistributionNamespace" -> "official";
				case "getBuiltinTransforms" -> {
					String name = (String) args[0];
					boolean game = name.indexOf('.') < 0 || name.startsWith("net.minecraft.") || name.startsWith("com.mojang.blaze3d.")
						|| name.startsWith("com.mojang.renderpearl.") || name.startsWith("com.mojang.math.") || name.startsWith("com.mojang.realmsclient.");
					yield game ? Set.of(GameProvider.BuiltinTransform.WIDEN_ALL_PACKAGE_ACCESS, GameProvider.BuiltinTransform.CLASS_TWEAKS)
						: Set.of(GameProvider.BuiltinTransform.STRIP_ENVIRONMENT);
				}
				case "isEnabled" -> true;
				case "requiresUrlClassLoader", "displayCrash", "canOpenErrorGui", "hasAwtSupport" -> false;
				case "toString" -> "provider";
				case "hashCode" -> 1;
				case "equals" -> false;
				default -> null;
			};
		}

		private static Object make(String name) throws Exception {
			var constructor = Class.forName(name).getDeclaredConstructor();
			constructor.setAccessible(true);
			return constructor.newInstance();
		}

		private static void put(Object of, String name, Object value) throws Exception {
			Field field = of.getClass().getDeclaredField(name);
			field.setAccessible(true);
			field.set(of, value);
		}

		private static Object invoke(Object of, String name, Object... args) throws Exception {
			Class<?> type = of instanceof Class<?> c ? c : of.getClass();
			for (Method method : type.getDeclaredMethods()) {
				if (method.getName().equals(name) && method.getParameterCount() == args.length) {
					method.setAccessible(true);
					return method.invoke(of instanceof Class<?> ? null : of, args);
				}
			}
			throw new NoSuchMethodException(type + "." + name);
		}
	}

	// ---- The library, with the calls to Hook put in.

	private static void library() throws IOException {
		if (set.packs != null) {
			try (ZipFile zip = new ZipFile(Path.of(set.packs, "mixin-classes.zip").toFile())) {
				for (ZipEntry entry : Collections.list(zip.entries())) {
					String name = entry.getName();
					if (name.endsWith(".class") && !name.startsWith("jdk/") && !name.startsWith("javax/") && !name.startsWith("org/objectweb/asm/")) {
						LIBRARY.put(name.substring(0, name.length() - 6), patched(name, zip.getInputStream(entry).readAllBytes()));
					}
				}
			}
		}
		for (String path : set.mixin) {
			try (ZipFile zip = new ZipFile(path)) {
				for (ZipEntry entry : Collections.list(zip.entries())) {
					String name = entry.getName();
					if (name.endsWith(".class") && !name.startsWith("META-INF/")) {
						LIBRARY.putIfAbsent(name.substring(0, name.length() - 6), patched(name, zip.getInputStream(entry).readAllBytes()));
					}
				}
			}
		}
		Path runner = Path.of(set.runner);
		try (var files = Files.walk(runner)) {
			for (Path file : (Iterable<Path>) files.filter(Files::isRegularFile)::iterator) {
				String name = runner.relativize(file).toString();
				LIBRARY.put(name.substring(0, name.length() - 6), patched(name, Files.readAllBytes(file)));
			}
		}
	}

	private static byte[] patched(String file, byte[] bytes) {
		String hook = "WeaveCorpus$Hook";
		return switch (file) {
			case "org/spongepowered/asm/mixin/injection/struct/InjectionInfo.class" -> insert(bytes, "postInject", false, mv -> {
				mv.visitVarInsn(Opcodes.ALOAD, 0);
				mv.visitMethodInsn(Opcodes.INVOKESTATIC, hook, "injected", "(Ljava/lang/Object;)V", false);
			});
			case "org/spongepowered/asm/mixin/transformer/MixinInfo.class" -> insert(bytes, "shouldApplyMixin", true, mv -> {
				mv.visitInsn(Opcodes.DUP);
				mv.visitVarInsn(Opcodes.ALOAD, 0);
				mv.visitVarInsn(Opcodes.ALOAD, 2);
				mv.visitMethodInsn(Opcodes.INVOKESTATIC, hook, "plugin", "(ZLjava/lang/Object;Ljava/lang/String;)V", false);
			});
			case "net/minecraft/client/web/mixin/WebMixin.class" -> insert(bytes, "apply", false, mv -> {
				mv.visitVarInsn(Opcodes.ALOAD, 0);
				mv.visitMethodInsn(Opcodes.INVOKESTATIC, hook, "attempt", "(Ljava/lang/String;)V", false);
			});
			case "net/minecraft/client/web/mixin/Official.class" -> insert(bytes, "with", true, mv -> {
				mv.visitInsn(Opcodes.DUP);
				mv.visitVarInsn(Opcodes.ALOAD, 1);
				mv.visitVarInsn(Opcodes.ALOAD, 2);
				mv.visitMethodInsn(Opcodes.INVOKESTATIC, hook, "official", "([BLjava/lang/Object;Ljava/lang/Throwable;)V", false);
			});
			default -> bytes;
		};
	}

	private interface Code {
		void write(MethodVisitor mv);
	}

	/** Puts code at the start of a method or in front of its returns. */
	private static byte[] insert(byte[] bytes, String method, boolean atEnd, Code code) {
		int[] places = {0};
		ClassReader reader = new ClassReader(bytes);
		ClassWriter writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
		reader.accept(new ClassVisitor(Opcodes.ASM9, writer) {
			@Override
			public MethodVisitor visitMethod(int access, String name, String desc, String signature, String[] exceptions) {
				MethodVisitor mv = super.visitMethod(access, name, desc, signature, exceptions);
				return !name.equals(method) ? mv : new MethodVisitor(Opcodes.ASM9, mv) {
					@Override
					public void visitCode() {
						super.visitCode();
						if (!atEnd) {
							code.write(mv);
							places[0]++;
						}
					}

					@Override
					public void visitInsn(int opcode) {
						if (atEnd && opcode >= Opcodes.IRETURN && opcode <= Opcodes.RETURN) {
							code.write(mv);
							places[0]++;
						}
						super.visitInsn(opcode);
					}
				};
			}
		}, 0);
		if (places[0] == 0) {
			throw new IllegalStateException("No method " + method);
		}
		return writer.toByteArray();
	}

	// ---- One target on one side.

	private static final Map<String, Outcome> KNOWN = new HashMap<>();
	private static final Map<String, String[]> PARENTS = new HashMap<>();
	private static final Map<String, Boolean> HOOKED = new HashMap<>();

	/** The classes above a class, as the engine has them. */
	private static String[] parents(Env env, String name) {
		if (Pack.platform(name)) {
			return new String[0];
		}
		boolean game = pack.has(name);
		String[] known = game ? PARENTS.get(name) : null;
		if (known != null) {
			return known;
		}
		byte[] bytes = env.classBytes(name);
		String[] result = {};
		if (bytes != null) {
			ClassReader reader = new ClassReader(bytes);
			List<String> up = new ArrayList<>(List.of(reader.getInterfaces()));
			if (reader.getSuperName() != null) {
				up.add(reader.getSuperName());
			}
			result = up.toArray(String[]::new);
		}
		if (game) {
			PARENTS.put(name, result);
		}
		return result;
	}

	/** Names a class with its mixins and those of the classes above it: what comes out is the same wherever this is. */
	private static String signature(Env env, String name) {
		StringBuilder text = new StringBuilder(env.run.plan.side).append(' ');
		Set<String> seen = new LinkedHashSet<>(Set.of(name));
		List<String> queue = new ArrayList<>(seen);
		for (int i = 0; i < queue.size(); i++) {
			String cls = queue.get(i);
			List<Object> mixins = env.mixins(cls);
			if (i == 0 || !mixins.isEmpty()) {
				Mod mod = pack.has(cls) ? null : env.run.owner(cls + ".class");
				text.append(cls).append('@').append(mod == null ? "" : mod.jar).append('[');
				for (Object mixin : mixins) {
					Object config = call(mixin, "getConfig");
					Config plan = env.plans.get((String) call(config, "getName"));
					Mod from = env.run.mods.get(env.modOf((String) call(config, "getName")));
					text.append(call(mixin, "getClassName")).append('/').append(from == null ? "" : from.jar).append('/').append(plan == null ? 0 : plan.level).append(',');
					Object plugin = call(config, "getPlugin");
					// A plugin that touches classes itself may do it differently among other mods.
					if (plugin != null && HOOKED.computeIfAbsent((from == null ? "" : from.jar) + plugin.getClass().getName(), key -> hooks(env, plugin.getClass()))) {
						text.append(env.run.plan.slug).append(',');
					}
				}
				text.append(']');
			}
			for (String up : parents(env, cls)) {
				if (seen.add(up)) {
					queue.add(up);
				}
			}
		}
		return text.toString();
	}

	/** Whether a config plugin does anything around the application of a mixin. */
	private static boolean hooks(Env env, Class<?> plugin) {
		for (Class<?> c = plugin; c != null && c != Object.class; c = c.getSuperclass()) {
			byte[] bytes = env.classBytes(c.getName().replace('.', '/'));
			if (bytes == null) {
				return true;
			}
			boolean[] busy = {false};
			new ClassReader(bytes).accept(new ClassVisitor(Opcodes.ASM9) {
				@Override
				public MethodVisitor visitMethod(int access, String name, String desc, String signature, String[] exceptions) {
					return !name.equals("preApply") && !name.equals("postApply") ? null : new MethodVisitor(Opcodes.ASM9) {
						@Override
						public void visitInsn(int opcode) {
							busy[0] |= opcode != Opcodes.RETURN;
						}

						@Override
						public void visitVarInsn(int opcode, int index) {
							busy[0] = true;
						}

						@Override
						public void visitFieldInsn(int opcode, String owner, String name, String desc) {
							busy[0] = true;
						}

						@Override
						public void visitMethodInsn(int opcode, String owner, String name, String desc, boolean itf) {
							busy[0] = true;
						}
					};
				}
			}, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
			if (busy[0]) {
				return true;
			}
		}
		return false;
	}

	private static Result check(Plan plan, Path dir) throws Exception {
		long start = System.nanoTime();
		Result result = new Result();
		result.slug = plan.slug;
		result.side = plan.side;
		result.input = plan.input + set.digest;
		result.configs = plan.configs.size();
		Run run = new Run(plan, set, dir);
		Map<String, Shape> shapes = new HashMap<>();
		if (plan.configs.isEmpty()) {
			links(run, shapes, result);
			result.ms = (System.nanoTime() - start) / 1_000_000;
			return result;
		}
		Fabric.enter(run);
		Env env = new Env(run, false);
		Env[] other = {null};
		for (String name : env.targets()) {
			if (env.mixins(name).isEmpty()) {
				continue;
			}
			String key = signature(env, name);
			Outcome outcome = KNOWN.get(key);
			if (outcome == null && !KNOWN.containsKey(key)) {
				outcome = env.transform(name, key);
				if (outcome != null && !(outcome.failures.isEmpty() && outcome.silent.isEmpty() && outcome.restored.isEmpty())) {
					compare(outcome, name, desktop(run, other));
				}
				KNOWN.put(key, outcome);
			}
			if (outcome == null) {
				result.log.add("No class file for " + name);
				continue;
			}
			result.targets++;
			result.applied += outcome.applied;
			result.failures.addAll(outcome.failures);
			result.silent.addAll(outcome.silent);
			result.restored.addAll(outcome.restored);
			if (outcome.id != null) {
				result.woven.put(name, outcome.id);
				shapes.put(name, outcome.shape);
			}
		}
		lost(env, result, run, other);
		links(run, shapes, result);
		result.mixins = env.wanted.size();
		for (Map.Entry<String, Object> config : env.configs.entrySet()) {
			result.packages.put((String) call(config.getValue(), "getMixinPackage"), env.modOf(config.getKey()));
		}
		result.log.addAll(env.log.stream().distinct().limit(200).toList());
		result.ms = (System.nanoTime() - start) / 1_000_000;
		return result;
	}

	private static Env desktop(Run run, Env[] holder) throws Exception {
		if (holder[0] == null) {
			FabricLoaderImpl.INSTANCE.loadClassTweakers();
			holder[0] = new Env(run, true);
		}
		return holder[0];
	}

	/** Whether the same happens with Mojang's classes. */
	private static void compare(Outcome outcome, String name, Env desktop) throws Exception {
		Outcome there = desktop.transform(name, null);
		for (Failure failure : outcome.failures) {
			failure.desktop = there == null ? "no such class" : "fits";
			for (Failure same : there == null ? List.<Failure>of() : there.failures) {
				if (java.util.Objects.equals(same.mixin, failure.mixin)) {
					failure.desktop = same.message;
				}
			}
			if (desktop.prepare.stream().anyMatch(same -> java.util.Objects.equals(same.mixin, failure.mixin))) {
				failure.desktop = "not prepared";
			}
		}
		for (Silent row : outcome.silent) {
			row.desktop = there == null ? null : 1;
			for (Silent same : there == null ? List.<Silent>of() : there.silent) {
				if (same.mixin.equals(row.mixin) && same.handler.equals(row.handler)) {
					row.desktop = same.found;
				}
			}
		}
	}

	/** Mixins that never got to a class: their target is not there, or their configuration was given up. */
	private static void lost(Env env, Result result, Run run, Env[] other) throws Exception {
		Map<String, Failure> aborted = new HashMap<>();
		for (Failure failure : env.prepare) {
			Env desktop = desktop(run, other);
			failure.desktop = "fits";
			for (Failure same : desktop.prepare) {
				if (java.util.Objects.equals(same.mixin, failure.mixin) && java.util.Objects.equals(same.config, failure.config)) {
					failure.desktop = same.message;
				}
			}
			result.failures.add(failure);
			if (failure.required) {
				aborted.put(failure.config, failure);
			}
		}
		for (Map.Entry<String, Set<String>> mixin : env.wanted.entrySet()) {
			for (String target : mixin.getValue()) {
				if (env.classBytes(target) != null) {
					continue;
				}
				Missing row = new Missing();
				row.target = target;
				row.mixin = mixin.getKey();
				row.config = env.configOf.get(row.mixin);
				row.mod = env.modOf(row.config);
				row.required = env.required(row.config);
				row.aborts = aborted.containsKey(row.config) && aborted.get(row.config).message.contains(target.replace('/', '.'));
				row.why = isProtected(target) ? "guard" : pack.has(target) ? "not in the pack" : "not in the game";
				if (row.aborts || !row.why.equals("not in the game")) {
					result.missing.add(row);
				}
			}
		}
		for (Map.Entry<String, Object> config : env.configs.entrySet()) {
			if (!aborted.containsKey(config.getKey())) {
				continue;
			}
			Set<String> alive = new HashSet<>();
			for (Object mixin : (List<?>) get(config.getValue(), "mixins")) {
				alive.add((String) call(mixin, "getClassName"));
			}
			JsonObject json = JsonParser.parseString(new String(env.resource(config.getKey()), StandardCharsets.UTF_8)).getAsJsonObject();
			String prefix = json.has("package") ? json.get("package").getAsString() + "." : "";
			List<String> gone = new ArrayList<>();
			for (String list : List.of("mixins", run.plan.side)) {
				for (JsonElement item : json.has(list) ? json.getAsJsonArray(list) : new JsonArray()) {
					String name = prefix + item.getAsString();
					if (!alive.contains(name) && !env.refused.containsKey(name)) {
						gone.add(name);
					}
				}
			}
			result.lost.put(config.getKey(), gone);
		}
	}

	// ---- What the code of the mods refers to.

	/** The names a class has, without its code. */
	static final class Shape {
		String name, parent;
		String[] interfaces;
		int access;
		final Map<String, Integer> methods = new HashMap<>(), fields = new HashMap<>();

		static Shape of(byte[] bytes) {
			Shape shape = new Shape();
			new ClassReader(bytes).accept(new ClassVisitor(Opcodes.ASM9) {
				@Override
				public void visit(int version, int access, String name, String signature, String parent, String[] interfaces) {
					shape.name = name;
					shape.access = access;
					shape.parent = parent;
					shape.interfaces = interfaces == null ? new String[0] : interfaces;
				}

				@Override
				public FieldVisitor visitField(int access, String name, String desc, String signature, Object value) {
					shape.fields.put(name + ":" + desc, access);
					return null;
				}

				@Override
				public MethodVisitor visitMethod(int access, String name, String desc, String signature, String[] exceptions) {
					shape.methods.put(name + desc, access);
					return null;
				}
			}, ClassReader.SKIP_CODE | ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
			return shape;
		}

		Shape with(Collection<String> more) {
			Shape shape = new Shape();
			shape.name = name;
			shape.parent = parent;
			shape.access = access;
			Set<String> all = new LinkedHashSet<>(List.of(interfaces));
			all.addAll(more);
			shape.interfaces = all.toArray(String[]::new);
			shape.methods.putAll(methods);
			shape.fields.putAll(fields);
			return shape;
		}
	}

	private interface World {
		Shape shape(String name);

		default boolean engine() {
			return true;
		}
	}

	private static final Map<String, Shape> ENGINE = new HashMap<>(), MOJANG = new HashMap<>(), ROWS = new HashMap<>(), PLATFORM = new HashMap<>();

	private static Shape shape(Map<String, Shape> known, String name, byte[] bytes) {
		if (!known.containsKey(name)) {
			known.put(name, bytes == null ? null : Shape.of(bytes));
		}
		return known.get(name);
	}

	private static Shape platform(String name) {
		if (!Pack.platform(name)) {
			return null;
		}
		if (!PLATFORM.containsKey(name)) {
			try (InputStream in = ClassLoader.getSystemResourceAsStream(name + ".class")) {
				PLATFORM.put(name, in == null ? null : Shape.of(in.readAllBytes()));
			} catch (IOException e) {
				throw new IllegalStateException(e);
			}
		}
		return PLATFORM.get(name);
	}

	/** A class as the engine has it: from the pack, or from the call table when the pack keeps its file out. */
	private static Shape engineShape(String name) {
		Shape shape = ENGINE.containsKey(name) ? ENGINE.get(name) : shape(ENGINE, name, pack.engine(name));
		return shape != null ? shape : ROWS.get(name);
	}

	private static Shape mojangShape(String name) {
		return MOJANG.containsKey(name) ? MOJANG.get(name) : shape(MOJANG, name, pack.mojang(name));
	}

	/** The classes of the table that have no file in the pack. */
	private static void rows() throws IOException {
		if (set.packs == null) {
			return;
		}
		try (JsonReader in = new JsonReader(Files.newBufferedReader(Path.of(set.packs, "engine-table.json")))) {
			List<String> strings = new ArrayList<>();
			in.beginObject();
			while (in.hasNext()) {
				String key = in.nextName();
				if (key.equals("strings")) {
					in.beginArray();
					while (in.hasNext()) {
						strings.add(in.nextString());
					}
					in.endArray();
				} else if (key.equals("classes")) {
					in.beginArray();
					while (in.hasNext()) {
						row(in, strings);
					}
					in.endArray();
				} else {
					in.skipValue();
				}
			}
		}
	}

	private static void row(JsonReader in, List<String> strings) throws IOException {
		Shape shape = new Shape();
		in.beginArray();
		shape.name = strings.get(in.nextInt());
		int parent = in.nextInt();
		shape.parent = parent < 0 ? null : strings.get(parent);
		shape.access = in.nextInt();
		int kind = in.nextInt();
		List<String> interfaces = new ArrayList<>();
		in.beginArray();
		while (in.hasNext()) {
			interfaces.add(strings.get(in.nextInt()));
		}
		in.endArray();
		shape.interfaces = interfaces.toArray(String[]::new);
		for (Map<String, Integer> members : List.of(shape.methods, shape.fields)) {
			in.beginArray();
			while (in.hasNext()) {
				String name = strings.get(in.nextInt()), desc = strings.get(in.nextInt());
				int access = in.nextInt(), bits = in.nextInt();
				String key = members == shape.fields ? name + ":" + desc : name + desc, full = shape.name + "." + key;
				members.put(key, access);
				if (kind == 1) {
					continue;
				}
				if (members == shape.methods) {
					// Neither callable nor left to the bytecode: a SecurityException for mods.
					if ((bits & 9) == 0 && (access & Opcodes.ACC_ABSTRACT) == 0) {
						SHUT.add(full);
					}
				} else {
					if ((bits & 1) == 0) {
						UNREAD.add(full);
					}
					if ((bits & 2) == 0) {
						UNWRITTEN.add(full);
					}
				}
			}
			in.endArray();
		}
		in.endArray();
		TABLE.add(shape.name);
		if (kind != 1 && pack.engine(shape.name) == null) {
			ROWS.put(shape.name, shape);
		}
	}

	private static final Set<String> TABLE = new HashSet<>(), SHUT = new HashSet<>(), UNREAD = new HashSet<>(), UNWRITTEN = new HashSet<>();

	/** Finds a member the way the JVM resolves it. */
	private static final class Search {
		/** The class that declares it, or null. */
		Shape in;
		int access;
		/** A class above that nobody has. */
		String gap;
		private final World world;
		private final String key;
		private final boolean field;

		Search(World world, Shape from, String key, boolean field) {
			this.world = world;
			this.key = key;
			this.field = field;
			if (field) {
				fields(from, new HashSet<>());
				return;
			}
			List<Shape> chain = new ArrayList<>();
			for (Shape at = from; at != null; at = up(at.parent)) {
				if (own(at)) {
					return;
				}
				chain.add(at);
			}
			Set<String> seen = new HashSet<>();
			for (Shape at : chain) {
				if (interfaces(at, seen)) {
					return;
				}
			}
			if ((from.access & Opcodes.ACC_INTERFACE) != 0) {
				own(platform("java/lang/Object"));
			}
		}

		private Shape up(String name) {
			Shape shape = name == null ? null : world.shape(name);
			if (shape == null && name != null && gap == null) {
				gap = name;
			}
			return shape;
		}

		private boolean own(Shape at) {
			Integer found = (field ? at.fields : at.methods).get(key);
			if (found == null) {
				return false;
			}
			in = at;
			access = found;
			return true;
		}

		private boolean interfaces(Shape of, Set<String> seen) {
			for (String name : of.interfaces) {
				Shape shape = seen.add(name) ? up(name) : null;
				if (shape != null && (own(shape) || interfaces(shape, seen))) {
					return true;
				}
			}
			return false;
		}

		private boolean fields(Shape of, Set<String> seen) {
			if (of == null || !seen.add(of.name)) {
				return false;
			}
			if (own(of)) {
				return true;
			}
			for (String name : of.interfaces) {
				if (fields(up(name), seen)) {
					return true;
				}
			}
			return of.parent != null && fields(up(of.parent), seen);
		}
	}

	/** The rules of engine.txt that keep something from mods, in the words of EngineWeaver. */
	static final class Rules {
		final List<String> skip = new ArrayList<>(), keep = new ArrayList<>(), noPeer = new ArrayList<>(), noProxy = new ArrayList<>();
		final Map<String, Set<String>> only = new HashMap<>();
		final Set<String> deny = new HashSet<>();

		Rules(Path file) throws IOException {
			for (String raw : Files.readAllLines(file)) {
				String[] part = raw.strip().split("\\s+");
				switch (part[0]) {
					case "skip" -> skip.add(part[1]);
					case "keep" -> keep.add(part[1]);
					case "nopeer" -> noPeer.add(part[1]);
					case "noproxy" -> noProxy.add(part[1]);
					case "deny" -> deny.add(part[1] + "." + part[2]);
					case "only" -> only.computeIfAbsent(part[1], key -> new HashSet<>()).addAll(List.of(part).subList(2, part.length));
					default -> {
					}
				}
			}
		}

		static String match(List<String> rules, String name) {
			for (String rule : rules) {
				if (rule.endsWith("/") ? name.startsWith(rule) : rule.endsWith("*") ? name.startsWith(rule.substring(0, rule.length() - 1))
						: name.equals(rule) || name.startsWith(rule + "$")) {
					return rule;
				}
			}
			return null;
		}

		/** The rule that keeps a class out of the table, or null. */
		String skipped(String name) {
			String rule = match(skip, name);
			if (rule != null && match(keep, name) == null) {
				return "skip " + rule;
			}
			for (int at = name.lastIndexOf('$'); at > 0 && !only.containsKey(name); at = name.lastIndexOf('$', at - 1)) {
				if (only.containsKey(name.substring(0, at))) {
					return "only " + name.substring(0, at);
				}
			}
			return null;
		}
	}

	private static Rules rules;

	/** What one file of a mod refers to and its own classes and the pack do not answer. */
	static final class Refs {
		String key;
		int classes;
		List<Link> open = new ArrayList<>();
		/** Rules of engine.txt by what they say, with the places that touch what they name. */
		Map<String, Hits> rules = new TreeMap<>();
	}

	static final class Hits {
		int uses;
		Map<String, Integer> what = new TreeMap<>();
		List<String> where = new ArrayList<>();
	}

	private static final Map<String, Refs> REFS = new HashMap<>();

	private static boolean checked(String owner) {
		return pack.has(owner) || owner.startsWith("net/minecraft/") || owner.startsWith("com/mojang/") || owner.startsWith("it/unimi/dsi/fastutil/")
			|| owner.startsWith("com/google/common/") || owner.startsWith("com/google/gson/") || owner.startsWith("org/joml/") || owner.startsWith("io/netty/buffer/");
	}

	private static Refs refs(Mod mod) throws IOException {
		String key = mod.jar + (mod.changed == null ? "" : mod.changed.substring(40));
		Refs refs = REFS.get(key);
		if (refs != null) {
			return refs;
		}
		Path file = Path.of(set.out, "refs", key + ".json");
		if (!set.fresh && Files.exists(file)) {
			refs = GSON.fromJson(Files.readString(file), Refs.class);
			if (set.digest.equals(refs.key)) {
				REFS.put(key, refs);
				return refs;
			}
		}
		refs = new Scan(mod).refs;
		refs.key = set.digest;
		write(file, GSON.toJson(refs));
		REFS.put(key, refs);
		return refs;
	}

	/** Reads all classes of a mod's file. */
	private static final class Scan {
		final Refs refs = new Refs();
		private final Map<String, Shape> own = new HashMap<>();
		private final Set<String> mixins = new HashSet<>();
		private final Map<String, Link> open = new LinkedHashMap<>();
		private final World world = name -> own.containsKey(name) ? own.get(name) : engineShape(name) != null ? engineShape(name) : WeaveCorpus.platform(name);
		private String cls, method;

		Scan(Mod mod) {
			List<byte[]> files = new ArrayList<>();
			for (JarEntry entry : Collections.list(mod.archive.file().entries())) {
				String path = entry.getName();
				if (!path.endsWith(".class") || path.startsWith("META-INF/") || path.endsWith("-info.class") || pack.has(path.substring(0, path.length() - 6))) {
					continue;
				}
				byte[] bytes = mod.read(path, false);
				try {
					Shape shape = Shape.of(bytes);
					own.put(shape.name, shape);
					files.add(bytes);
				} catch (RuntimeException e) {
					continue;
				}
			}
			refs.classes = files.size();
			for (byte[] bytes : files) {
				new ClassReader(bytes).accept(new Reader(), ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
			}
			refs.open.addAll(open.values());
		}

		private void hit(String rule, String what) {
			if (rule == null) {
				return;
			}
			Hits hits = refs.rules.computeIfAbsent(rule, key -> new Hits());
			hits.uses++;
			if (hits.what.size() < 60 || hits.what.containsKey(what)) {
				hits.what.merge(what, 1, Integer::sum);
			}
			String at = cls + "." + method;
			if (hits.where.size() < 6 && !hits.where.contains(at)) {
				hits.where.add(at);
			}
		}

		private void leave(String kind, String owner, String name, String desc, String status) {
			Link link = open.computeIfAbsent(kind + owner + "." + name + desc, key -> new Link());
			link.kind = kind;
			link.owner = owner;
			link.name = name;
			link.desc = desc;
			link.status = status;
			link.uses++;
			link.where = link.where == null ? new ArrayList<>() : link.where;
			String at = cls + "." + method;
			if (link.where.size() < 4 && !link.where.contains(at)) {
				link.where.add(at);
			}
		}

		private void type(String kind, String name) {
			while (name != null && name.startsWith("[")) {
				name = name.substring(1);
				if (!name.startsWith("[")) {
					name = name.startsWith("L") ? name.substring(1, name.length() - 1) : null;
				}
			}
			if (name == null || own.containsKey(name) || !checked(name)) {
				return;
			}
			if (world.shape(name) == null) {
				leave("class", name, "", "", "no class");
			}
			hit(rules.skipped(name), name);
		}

		private void member(boolean field, int opcode, String owner, String name, String desc) {
			if (owner.startsWith("[") || mixins.contains(owner)) {
				return;
			}
			boolean mine = own.containsKey(owner);
			if (!mine && !checked(owner)) {
				return;
			}
			if (!mine) {
				type("class", owner);
			}
			Shape shape = world.shape(owner);
			if (shape == null) {
				leave(field ? "field" : "method", owner, name, desc, "no class");
				return;
			}
			boolean wantStatic = opcode == Opcodes.INVOKESTATIC || opcode == Opcodes.GETSTATIC || opcode == Opcodes.PUTSTATIC;
			Search found = new Search(world, shape, field ? name + ":" + desc : name + desc, field);
			if (found.in == null) {
				leave(field ? "field" : "method", owner, name, desc, found.gap != null ? "above " + found.gap : "no member");
				return;
			}
			if (own.containsKey(found.in.name) || Pack.platform(found.in.name)) {
				return;
			}
			if (wantStatic != ((found.access & Opcodes.ACC_STATIC) != 0)) {
				leave(field ? "field" : "method", owner, name, desc, wantStatic ? "not static" : "static");
			}
			String entry = found.in.name + "." + (field ? name + ":" + desc : name + desc);
			boolean put = opcode == Opcodes.PUTFIELD || opcode == Opcodes.PUTSTATIC;
			if (!field && SHUT.contains(entry)) {
				leave("method", owner, name, desc, "not for mods");
			} else if (field && (put ? UNWRITTEN : UNREAD).contains(entry)) {
				leave("field", owner, name, desc, put ? "not writable" : "not readable");
			}
			String full = found.in.name + "." + name;
			if (rules.deny.contains(full)) {
				hit("deny " + full.replace("." + name, " " + name), name + desc);
			}
			Set<String> named = rules.only.get(found.in.name);
			if (named != null && !named.contains(name)) {
				hit("only " + found.in.name, name + desc);
			}
		}

		/** The first class of the game above one of the mod's. */
		private String above(Shape shape) {
			for (Shape at = shape; at != null && at.parent != null; at = world.shape(at.parent)) {
				if (!own.containsKey(at.parent)) {
					return at.parent;
				}
			}
			return null;
		}

		private final class Reader extends ClassVisitor {
			Reader() {
				super(Opcodes.ASM9);
			}

			@Override
			public void visit(int version, int access, String name, String signature, String parent, String[] interfaces) {
				cls = name;
				method = "";
				type("extends", parent);
				for (String itf : interfaces) {
					type("implements", itf);
					String rule = Rules.match(rules.noProxy, itf);
					hit(rule == null ? null : "noproxy " + rule, itf);
				}
				String up = above(own.get(name));
				String rule = up == null ? null : Rules.match(rules.noPeer, up);
				hit(rule == null ? null : "nopeer " + rule, name + " extends " + up);
			}

			@Override
			public org.objectweb.asm.AnnotationVisitor visitAnnotation(String desc, boolean visible) {
				if (desc.equals("Lorg/spongepowered/asm/mixin/Mixin;")) {
					mixins.add(cls);
				}
				return null;
			}

			@Override
			public MethodVisitor visitMethod(int access, String name, String desc, String signature, String[] exceptions) {
				return new MethodVisitor(Opcodes.ASM9) {
					{
						method = name;
					}

					@Override
					public void visitTypeInsn(int opcode, String type) {
						type("class", type);
					}

					@Override
					public void visitMultiANewArrayInsn(String desc, int dimensions) {
						type("class", desc);
					}

					@Override
					public void visitTryCatchBlock(org.objectweb.asm.Label start, org.objectweb.asm.Label end, org.objectweb.asm.Label handler, String type) {
						type("class", type);
					}

					@Override
					public void visitLdcInsn(Object value) {
						constant(value);
					}

					@Override
					public void visitFieldInsn(int opcode, String owner, String name, String desc) {
						member(true, opcode, owner, name, desc);
					}

					@Override
					public void visitMethodInsn(int opcode, String owner, String name, String desc, boolean itf) {
						member(false, opcode, owner, name, desc);
					}

					@Override
					public void visitInvokeDynamicInsn(String name, String desc, org.objectweb.asm.Handle bootstrap, Object... args) {
						if (bootstrap.getOwner().equals("java/lang/invoke/LambdaMetafactory")) {
							String itf = org.objectweb.asm.Type.getReturnType(desc).getInternalName(), rule = Rules.match(rules.noProxy, itf);
							type("class", itf);
							hit(rule == null ? null : "noproxy " + rule, itf);
						}
						for (Object arg : args) {
							constant(arg);
						}
					}

					private void constant(Object value) {
						if (value instanceof org.objectweb.asm.Type type && (type.getSort() == org.objectweb.asm.Type.OBJECT || type.getSort() == org.objectweb.asm.Type.ARRAY)) {
							type("class", type.getInternalName());
						} else if (value instanceof org.objectweb.asm.Handle handle) {
							int tag = handle.getTag();
							boolean field = tag <= Opcodes.H_PUTSTATIC;
							member(field, tag == Opcodes.H_INVOKESTATIC ? Opcodes.INVOKESTATIC : tag == Opcodes.H_GETSTATIC || tag == Opcodes.H_PUTSTATIC ? Opcodes.GETSTATIC
								: Opcodes.INVOKEVIRTUAL, handle.getOwner(), handle.getName(), handle.getDesc());
						}
					}
				};
			}
		}
	}

	/** Looks again at what a file alone could not answer: with the other mods, and with what mixins and tweakers added. */
	private static void links(Run run, Map<String, Shape> woven, Result result) throws IOException {
		Map<String, Set<String>> injected = injected(run);
		Map<String, Shape> mine = new HashMap<>(), shipped = new HashMap<>();
		World engine = name -> mine.computeIfAbsent(name, key -> {
			Shape shape = woven.get(key);
			shape = shape != null ? shape : engineShape(key);
			if (shape == null) {
				byte[] bytes = run.file(key + ".class", false);
				shape = bytes != null ? Shape.of(bytes) : platform(key);
			}
			return shape != null && injected.containsKey(key) ? shape.with(injected.get(key)) : shape;
		});
		World desktop = new World() {
			@Override
			public boolean engine() {
				return false;
			}

			@Override
			public Shape shape(String name) {
				return shipped.computeIfAbsent(name, key -> {
					Shape shape = mojangShape(key), changed = woven.get(key);
					if (shape == null) {
						byte[] bytes = run.file(key + ".class", true);
						shape = bytes != null ? Shape.of(bytes) : platform(key);
					}
					if (shape != null && changed != null) {
						// What mixins add, they add there too.
						shape = shape.with(List.of(changed.interfaces));
						changed.methods.forEach(shape.methods::putIfAbsent);
						changed.fields.forEach(shape.fields::putIfAbsent);
					}
					return shape != null && injected.containsKey(key) ? shape.with(injected.get(key)) : shape;
				});
			}
		};
		for (Mod mod : run.mods.values()) {
			for (Link link : refs(mod).open) {
				String status = look(engine, link);
				if (status == null) {
					continue;
				}
				Link row = new Link();
				row.mod = mod.id;
				row.kind = link.kind;
				row.owner = link.owner;
				row.name = link.name;
				row.desc = link.desc;
				row.uses = link.uses;
				row.where = link.where;
				row.status = status;
				row.desktop = look(desktop, link);
				result.links.add(row);
			}
		}
	}

	private static String look(World world, Link link) {
		Shape shape = world.shape(link.owner);
		if (shape == null) {
			return "no class";
		}
		if (link.kind.equals("class")) {
			return null;
		}
		boolean field = link.kind.equals("field");
		Search found = new Search(world, shape, field ? link.name + ":" + link.desc : link.name + link.desc, field);
		if (found.in == null) {
			return found.gap != null ? "above " + found.gap : "no member";
		}
		if (link.status.startsWith("not for") || link.status.endsWith("able")) {
			return world.engine() ? link.status : null;
		}
		boolean isStatic = (found.access & Opcodes.ACC_STATIC) != 0;
		return link.status.equals("not static") && !isStatic || link.status.equals("static") && isStatic ? link.status : null;
	}

	/** The interfaces class tweakers give to classes. */
	private static Map<String, Set<String>> injected(Run run) {
		Map<String, Set<String>> result = new HashMap<>();
		for (Mod mod : run.mods.values()) {
			result.putAll(INJECTED.computeIfAbsent(mod.jar, key -> tweaks(mod)).entrySet().stream().collect(HashMap::new, (map, entry) -> {
				Set<String> all = new LinkedHashSet<>(result.getOrDefault(entry.getKey(), Set.of()));
				all.addAll(entry.getValue());
				map.put(entry.getKey(), all);
			}, HashMap::putAll));
		}
		return result;
	}

	private static final Map<String, Map<String, Set<String>>> INJECTED = new HashMap<>();

	private static Map<String, Set<String>> tweaks(Mod mod) {
		Map<String, Set<String>> result = new HashMap<>();
		byte[] json = mod.archive.read("fabric.mod.json");
		JsonElement root = json == null ? null : JsonParser.parseString(new String(json, StandardCharsets.UTF_8));
		JsonElement path = root == null || !root.isJsonObject() ? null : root.getAsJsonObject().get("accessWidener");
		byte[] text = path == null || !path.isJsonPrimitive() ? null : mod.archive.read(path.getAsString());
		if (text != null) {
			for (String line : new String(text, StandardCharsets.UTF_8).split("\\R")) {
				String[] part = line.split("#", 2)[0].trim().split("\\s+");
				if (part[0].replaceFirst("^transitive-", "").equals("inject-interface") && part.length > 2) {
					result.computeIfAbsent(part[1], key -> new LinkedHashSet<>()).add(part[2].replaceFirst("<.*$", ""));
				}
			}
		}
		return result;
	}

	// ---- All of them.

	private static void delete(Path dir) throws IOException {
		if (!Files.exists(dir)) {
			return;
		}
		try (var files = Files.walk(dir)) {
			for (Path file : files.sorted(Collections.reverseOrder()).toList()) {
				Files.delete(file);
			}
		}
	}

	private static void write(Path file, String text) throws IOException {
		Path draft = file.resolveSibling(file.getFileName() + ".new");
		Files.writeString(draft, text);
		Files.move(draft, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
	}

	public static void main(String[] args) throws Exception {
		set = GSON.fromJson(Files.readString(Path.of(args[0])), Settings.class);
		System.setProperty("fabric.runtimeMappingNamespace", "official");
		System.setProperty("log4j2.disableJmx", "true");
		Path out = Path.of(set.out), results = out.resolve("result"), at = out.resolve("at"), temp = out.resolve("run");
		PrintStream console = System.out;
		PrintStream noise = new PrintStream(Files.newOutputStream(out.resolve("plugins.log")), true, StandardCharsets.UTF_8);
		System.setOut(noise);
		System.setErr(noise);
		Thread.currentThread().setUncaughtExceptionHandler((thread, error) -> error.printStackTrace(console));
		Log.init(new LogHandler() {
			@Override
			public void log(long time, LogLevel level, LogCategory category, String text, Throwable error, boolean replay, boolean suppressed) {
				noise.println(level + " " + text + (error == null ? "" : " " + chain(error)));
			}

			@Override
			public boolean shouldLog(LogLevel level, LogCategory category) {
				return level.ordinal() <= LogLevel.WARN.ordinal();
			}

			@Override
			public void close() {
			}
		});
		pack = new Pack(set);
		rules = new Rules(Path.of(set.rules));
		for (String dir : List.of("woven", "refs")) {
			Files.createDirectories(out.resolve(dir));
		}
		rows();
		library();
		Path services = Files.createDirectories(out.resolve("services"));
		for (String[] service : new String[][] {{"IMixinService", ""}, {"IMixinServiceBootstrap", "$Bootstrap"}, {"IGlobalPropertyService", "$Properties"}}) {
			Files.writeString(services.resolve("org.spongepowered.asm.service." + service[0]), RUNNER + "WebMixinService" + service[1]);
		}
		KEEPS_PORT.addAll(List.of("TitleScreen", "PauseScreen", "worldselection/CreateWorldScreen", "worldselection/SelectWorldScreen",
			"multiplayer/JoinMultiplayerScreen", "options/OptionsScreen", "packs/PackSelectionScreen", "inventory/CreativeModeInventoryScreen").stream()
			.map(name -> "net/minecraft/client/gui/screens/" + name).toList());
		// The target the last JVM ended at.
		String broken = Files.exists(at) ? Files.readString(at) : "";
		int done = 0, reused = 0;
		long began = System.currentTimeMillis();
		for (String name : set.list) {
			Path file = results.resolve(name + ".json");
			Plan plan = GSON.fromJson(Files.readString(out.resolve("plan").resolve(name + ".json")), Plan.class);
			if (!set.fresh && Files.exists(file) && Files.readString(file).contains("\"input\":\"" + plan.input + set.digest + "\"")) {
				reused++;
				continue;
			}
			Result[] result = {null};
			if (name.equals(broken)) {
				result[0] = new Result();
				result[0].slug = plan.slug;
				result[0].side = plan.side;
				result[0].input = plan.input + set.digest;
				result[0].error = "ended the JVM";
				write(file, GSON.toJson(result[0]));
				Files.delete(at);
				continue;
			}
			write(at, name);
			delete(temp);
			Files.createDirectories(temp);
			Thread thread = new Thread(null, () -> {
				try {
					result[0] = check(plan, temp);
				} catch (Throwable error) {
					Result bad = new Result();
					bad.slug = plan.slug;
					bad.side = plan.side;
					bad.input = plan.input + set.digest;
					Throwable cause = error instanceof InvocationTargetException ? error.getCause() : error;
					bad.error = chain(cause);
					cause.printStackTrace(noise);
					result[0] = bad;
				}
			}, name, 64L << 20);
			thread.start();
			thread.join(LIMIT);
			if (thread.isAlive()) {
				for (StackTraceElement frame : thread.getStackTrace()) {
					noise.println("  hangs at " + frame);
				}
				console.println(name + " does not end");
				Runtime.getRuntime().halt(3);
			}
			write(file, GSON.toJson(result[0]));
			Files.delete(at);
			done++;
			if (done % 25 == 0 || result[0].error != null) {
				console.printf("%4d %-50s %5d ms, %d known classes, %d s%s%n", done + reused, name, result[0].ms, KNOWN.size(),
					(System.currentTimeMillis() - began) / 1000, result[0].error == null ? "" : " ERROR " + result[0].error);
			}
			Hook.env = null;
			Launcher.loader = null;
			MEMBERS.clear();
		}
		console.printf("checked %d, kept %d, %d s%n", done, reused, (System.currentTimeMillis() - began) / 1000);
		console.flush();
		// Threads of plugins do not hold anything up.
		Runtime.getRuntime().halt(0);
	}
}
