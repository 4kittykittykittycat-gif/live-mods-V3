// minecraft-web by chiikabu (https://github.com/chiikabu)
package net.minecraft.client.web.mixin;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.Type;
import org.objectweb.asm.tree.AbstractInsnNode;
import org.objectweb.asm.tree.AnnotationNode;
import org.objectweb.asm.tree.ClassNode;
import org.objectweb.asm.tree.FieldInsnNode;
import org.objectweb.asm.tree.MethodInsnNode;
import org.objectweb.asm.tree.MethodNode;
import org.spongepowered.asm.logging.Level;
import org.spongepowered.asm.mixin.injection.selectors.ITargetSelector;
import org.spongepowered.asm.mixin.injection.selectors.TargetSelector;
import org.spongepowered.asm.mixin.injection.struct.MemberInfo;

/**
 * Places this port moved from a method into one it added, such as the server's loop, which a frame drives here. Putting
 * Mojang's body back would bring the loop back with it, so a handler that looks for such a place looks where it is now.
 */
final class Moved {
	private static final Map<String, Moved> CLASSES = new HashMap<>();
	private static final Set<String> POINTS = Set.of("INVOKE", "INVOKE_ASSIGN", "INVOKE_STRING", "FIELD");

	/** The port's class: its methods, and for a changed one those the port added that its body calls. */
	private final Map<String, MethodNode> methods = new HashMap<>();
	private final Map<String, List<MethodNode>> helpers = new LinkedHashMap<>();
	/** Mojang's lambdas the port has under another name. */
	private final Map<String, MethodNode> lambdas = new HashMap<>();

	private Moved(String name, byte[] official, String[] changed) {
		ClassNode port = new ClassNode(), theirs = new ClassNode();
		new ClassReader(WebMixin.host.classBytes(name)).accept(port, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
		new ClassReader(official).accept(theirs, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
		for (MethodNode method : port.methods) {
			methods.put(method.name + method.desc, method);
		}
		Set<String> known = new HashSet<>();
		theirs.methods.forEach(method -> known.add(method.name + method.desc));
		// The port's lambdas have other numbers, and some take more arguments.
		for (MethodNode method : theirs.methods) {
			String key = method.name + method.desc;
			if (method.name.startsWith("lambda$") && !methods.containsKey(key)) {
				String maker = method.name.substring(0, method.name.lastIndexOf('$') + 1);
				lambdas.put(key, method);
				helpers.put(key, port.methods.stream().filter(ours -> ours.name.startsWith(maker) && leads(method, ours)).toList());
			}
		}
		for (String key : changed) {
			MethodNode method = methods.get(key);
			if (method == null || method.name.startsWith("<")) {
				continue;
			}
			List<MethodNode> found = new ArrayList<>();
			for (AbstractInsnNode insn : method.instructions) {
				if (insn instanceof MethodInsnNode call && call.owner.equals(name) && !known.contains(call.name + call.desc)) {
					MethodNode helper = methods.get(call.name + call.desc);
					if (helper != null && !found.contains(helper) && leads(method, helper)) {
						found.add(helper);
					}
				}
			}
			if (!found.isEmpty()) {
				helpers.put(key, found);
			}
		}
	}

	/** A handler gets the arguments of the method around it, so those have to come first. */
	private static boolean leads(MethodNode method, MethodNode helper) {
		return helper.desc.startsWith(method.desc.substring(0, method.desc.indexOf(')'))) && helper.desc.endsWith(")V") == method.desc.endsWith(")V");
	}

	private static Moved of(String name) {
		if (!CLASSES.containsKey(name)) {
			byte[] official = WebMixin.host.officialBytes(name);
			String[] changed = official == null ? null : WebMixin.host.changed(name);
			CLASSES.put(name, changed == null ? null : new Moved(name, official, changed));
		}
		return CLASSES.get(name);
	}

	/** Lets the handlers of a mixin for one class aim at the methods their places are in now. */
	static void follow(ClassNode mixin, List<String> targets) {
		if (targets.size() != 1) {
			return;
		}
		String target = targets.get(0).replace('.', '/');
		for (MethodNode handler : mixin.methods) {
			for (List<AnnotationNode> annotations : Arrays.asList(handler.visibleAnnotations, handler.invisibleAnnotations)) {
				if (annotations != null) {
					annotations.forEach(annotation -> follow(mixin, target, handler, annotation));
				}
			}
		}
	}

	@SuppressWarnings("unchecked")
	private static void follow(ClassNode mixin, String target, MethodNode handler, AnnotationNode annotation) {
		Object at = value(annotation, "at");
		if (!(value(annotation, "method") instanceof List<?> selectors) || at == null) {
			return;
		}
		List<MemberInfo> places = new ArrayList<>();
		for (Object item : at instanceof List<?> list ? list : List.of(at)) {
			if (!(item instanceof AnnotationNode point) || !(value(point, "value") instanceof String kind) || !POINTS.contains(kind)
					|| !(value(point, "target") instanceof String place) || !(parse(place) instanceof MemberInfo info)) {
				return;
			}
			places.add(info);
		}
		Moved moved = of(target);
		if (moved == null) {
			return;
		}
		for (int i = 0; i < selectors.size(); i++) {
			if (!(selectors.get(i) instanceof String selector) || !(parse(selector) instanceof MemberInfo method)) {
				continue;
			}
			for (Map.Entry<String, List<MethodNode>> entry : moved.helpers.entrySet()) {
				MethodNode lambda = moved.lambdas.get(entry.getKey()), body = lambda != null ? lambda : moved.methods.get(entry.getKey());
				if (!method.matches(null, body.name, body.desc).isMatch() || lambda == null && places.stream().anyMatch(place -> count(body, place) > 0)) {
					continue;
				}
				List<MethodNode> found = entry.getValue().stream().filter(helper -> takes(handler, annotation, body, helper) && places.stream()
						.allMatch(place -> lambda == null ? count(helper, place) > 0 : count(helper, place) == count(body, place))).toList();
				if (found.size() == 1 && places.stream().allMatch(place -> count(found.get(0), place) > 0)) {
					((List<Object>) selectors).set(i, found.get(0).name + found.get(0).desc);
					WebMixin.host.log(Level.DEBUG.ordinal(), mixin.name + "." + handler.name + ": " + selector + " is in " + found.get(0).name + " here", null);
				}
			}
		}
	}

	/** A callback takes all arguments of the method or none, and one that ends it has to return what it does. */
	private static boolean takes(MethodNode handler, AnnotationNode annotation, MethodNode body, MethodNode helper) {
		if (!annotation.desc.equals("Lorg/spongepowered/asm/mixin/injection/Inject;")) {
			return true;
		}
		return (handler.desc.startsWith("(Lorg/spongepowered/asm/mixin/injection/callback/CallbackInfo")
				|| Arrays.equals(Type.getArgumentTypes(helper.desc), Type.getArgumentTypes(body.desc)))
				&& (!Boolean.TRUE.equals(value(annotation, "cancellable")) || Type.getReturnType(helper.desc).equals(Type.getReturnType(body.desc)));
	}

	private static int count(MethodNode method, MemberInfo place) {
		int result = 0;
		for (AbstractInsnNode insn : method.instructions) {
			if (insn instanceof MethodInsnNode call && place.matches(call.owner, call.name, call.desc).isMatch()
					|| insn instanceof FieldInsnNode field && place.matches(field.owner, field.name, field.desc).isMatch()) {
				result++;
			}
		}
		return result;
	}

	private static ITargetSelector parse(String selector) {
		try {
			return TargetSelector.parse(selector, null);
		} catch (RuntimeException e) {
			return null;
		}
	}

	private static Object value(AnnotationNode annotation, String name) {
		for (int i = 0; annotation.values != null && i < annotation.values.size(); i += 2) {
			if (annotation.values.get(i).equals(name)) {
				return annotation.values.get(i + 1);
			}
		}
		return null;
	}
}
