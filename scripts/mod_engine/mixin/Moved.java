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

	private Moved(String name, byte[] official, String[] changed) {
		ClassNode port = new ClassNode(), theirs = new ClassNode();
		new ClassReader(WebMixin.host.classBytes(name)).accept(port, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
		new ClassReader(official).accept(theirs, ClassReader.SKIP_CODE | ClassReader.SKIP_DEBUG);
		for (MethodNode method : port.methods) {
			methods.put(method.name + method.desc, method);
		}
		Set<String> known = new HashSet<>();
		theirs.methods.forEach(method -> known.add(method.name + method.desc));
		for (String key : changed) {
			MethodNode method = methods.get(key);
			if (method == null || method.name.startsWith("<")) {
				continue;
			}
			List<MethodNode> found = new ArrayList<>();
			for (AbstractInsnNode insn : method.instructions) {
				if (insn instanceof MethodInsnNode call && call.owner.equals(name) && !known.contains(call.name + call.desc)) {
					MethodNode helper = methods.get(call.name + call.desc);
					if (helper != null && !found.contains(helper) && helper.desc.startsWith(method.desc.substring(0, method.desc.indexOf(')')))) {
						found.add(helper);
					}
				}
			}
			if (!found.isEmpty()) {
				helpers.put(key, found);
			}
		}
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
				MethodNode body = moved.methods.get(entry.getKey());
				if (!method.matches(null, body.name, body.desc).isMatch() || places.stream().anyMatch(place -> has(body, place))) {
					continue;
				}
				for (MethodNode helper : entry.getValue()) {
					if (Type.getReturnType(helper.desc).equals(Type.getReturnType(body.desc)) && places.stream().allMatch(place -> has(helper, place))) {
						((List<Object>) selectors).set(i, helper.name + helper.desc);
						WebMixin.host.log(Level.DEBUG.ordinal(), mixin.name + "." + handler.name + ": " + selector + " is in " + helper.name + " here", null);
						break;
					}
				}
			}
		}
	}

	private static boolean has(MethodNode method, MemberInfo place) {
		for (AbstractInsnNode insn : method.instructions) {
			if (insn instanceof MethodInsnNode call && place.matches(call.owner, call.name, call.desc).isMatch()
					|| insn instanceof FieldInsnNode field && place.matches(field.owner, field.name, field.desc).isMatch()) {
				return true;
			}
		}
		return false;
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
