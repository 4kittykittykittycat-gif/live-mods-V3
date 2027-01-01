// minecraft-web by chiikabu (https://github.com/chiikabu)
package net.minecraft.client.web.mixin;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.Handle;
import org.objectweb.asm.Opcodes;
import org.objectweb.asm.Type;
import org.objectweb.asm.tree.AbstractInsnNode;
import org.objectweb.asm.tree.AnnotationNode;
import org.objectweb.asm.tree.ClassNode;
import org.objectweb.asm.tree.FieldInsnNode;
import org.objectweb.asm.tree.InvokeDynamicInsnNode;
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
	private static final Set<String> POINTS = Set.of("INVOKE", "INVOKE_ASSIGN", "INVOKE_STRING", "FIELD", "NEW");

	/** The port's class: its methods, and for a changed one those the port added that its body calls. */
	private final Map<String, MethodNode> methods = new HashMap<>();
	private final Map<String, List<MethodNode>> helpers = new LinkedHashMap<>();
	/** Mojang's lambdas the port has under another name. */
	private final Map<String, MethodNode> lambdas = new HashMap<>();

	private Moved(String name, byte[] official, String[] changed, Set<String> added) {
		ClassNode port = new ClassNode();
		new ClassReader(WebMixin.host.classBytes(name)).accept(port, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
		for (MethodNode method : port.methods) {
			methods.put(method.name + method.desc, method);
		}
		if (official != null) {
			lambdas(official);
		}
		for (String key : changed) {
			MethodNode method = methods.get(key);
			if (method == null || method.name.startsWith("<")) {
				continue;
			}
			Set<MethodNode> found = new LinkedHashSet<>();
			reach(name, method, added, found);
			if (!found.isEmpty()) {
				helpers.put(key, List.copyOf(found));
			}
		}
	}

	/** The port's lambdas have other numbers, and some take more arguments. */
	private void lambdas(byte[] official) {
		ClassNode theirs = new ClassNode();
		new ClassReader(official).accept(theirs, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
		for (MethodNode method : theirs.methods) {
			String key = method.name + method.desc;
			if (method.name.startsWith("lambda$") && !methods.containsKey(key)) {
				String maker = method.name.substring(0, method.name.lastIndexOf('$') + 1);
				lambdas.put(key, method);
				helpers.put(key, methods.values().stream().filter(ours -> ours.name.startsWith(maker) && leads(method, ours)).toList());
			}
		}
	}

	/** The methods and lambdas only the port has that a body uses, also through each other. */
	private void reach(String name, MethodNode method, Set<String> added, Set<MethodNode> found) {
		for (AbstractInsnNode insn : method.instructions) {
			if (insn instanceof MethodInsnNode call && call.owner.equals(name)) {
				reach(name, call.name + call.desc, added, found);
			} else if (insn instanceof InvokeDynamicInsnNode dynamic) {
				for (Object argument : dynamic.bsmArgs) {
					if (argument instanceof Handle handle && handle.getOwner().equals(name)) {
						reach(name, handle.getName() + handle.getDesc(), added, found);
					}
				}
			}
		}
	}

	private void reach(String name, String key, Set<String> added, Set<MethodNode> found) {
		MethodNode helper = added.contains(key) ? methods.get(key) : null;
		if (helper != null && found.add(helper)) {
			reach(name, helper, added, found);
		}
	}

	/** A handler gets the arguments of the method around it, so those have to come first. */
	private static boolean leads(MethodNode method, MethodNode helper) {
		return helper.desc.startsWith(method.desc.substring(0, method.desc.indexOf(')'))) && helper.desc.endsWith(")V") == method.desc.endsWith(")V");
	}

	private static Moved of(String name) {
		if (!CLASSES.containsKey(name)) {
			String[] changed = WebMixin.host.changed(name);
			CLASSES.put(name, changed == null ? null : new Moved(name, WebMixin.host.officialBytes(name), changed, Set.of(WebMixin.host.added(name))));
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
					|| !(value(point, "target") instanceof String place) || !(parse(kind.equals("NEW") ? constructor(place) : place) instanceof MemberInfo info)) {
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
				List<MethodNode> found = entry.getValue().stream().filter(helper -> places.stream()
						.allMatch(place -> lambda == null ? count(helper, place) > 0 : count(helper, place) == count(body, place)) && takes(handler, annotation, places.get(0), body, helper)).toList();
				if (found.size() == 1 && places.stream().allMatch(place -> count(found.get(0), place) > 0)) {
					((List<Object>) selectors).set(i, found.get(0).name + found.get(0).desc);
					WebMixin.host.log(Level.DEBUG.ordinal(), mixin.name + "." + handler.name + ": " + selector + " is in " + found.get(0).name + " here", null);
				}
			}
		}
	}

	/**
	 * A callback takes all arguments of the method or none, and one that ends it has to return what it does. Other handlers
	 * may take arguments of the method behind their own, so those have to come first in the helper too.
	 */
	private static boolean takes(MethodNode handler, AnnotationNode annotation, MemberInfo place, MethodNode body, MethodNode helper) {
		if ((handler.access & Opcodes.ACC_STATIC) != (helper.access & Opcodes.ACC_STATIC)) {
			return false;
		}
		if (!annotation.desc.equals("Lorg/spongepowered/asm/mixin/injection/Inject;")) {
			int captured = captured(handler, annotation, place, helper);
			Type[] had = Type.getArgumentTypes(body.desc), has = Type.getArgumentTypes(helper.desc);
			return leads(body, helper) || captured >= 0 && captured <= Math.min(had.length, has.length)
					&& Arrays.equals(had, 0, captured, has, 0, captured);
		}
		return (handler.desc.startsWith("(Lorg/spongepowered/asm/mixin/injection/callback/CallbackInfo")
				|| Arrays.equals(Type.getArgumentTypes(helper.desc), Type.getArgumentTypes(body.desc)))
				&& (!Boolean.TRUE.equals(value(annotation, "cancellable")) || Type.getReturnType(helper.desc).equals(Type.getReturnType(body.desc)));
	}

	/** How many arguments of the method around it a handler takes, or -1 when that is not known. */
	private static int captured(MethodNode handler, AnnotationNode annotation, MemberInfo place, MethodNode helper) {
		int all = Type.getArgumentCount(handler.desc), sugar = 0;
		for (List<AnnotationNode>[] lists : Arrays.asList(handler.invisibleParameterAnnotations, handler.visibleParameterAnnotations)) {
			for (int i = 0; lists != null && i < lists.length; i++) {
				sugar += lists[i] != null && lists[i].stream().anyMatch(a -> a.desc.startsWith("Lcom/llamalad7/mixinextras/sugar/")) ? 1 : 0;
			}
		}
		String kind = annotation.desc.substring(annotation.desc.lastIndexOf('/') + 1, annotation.desc.length() - 1);
		int own = switch (kind) {
			case "ModifyArg", "ModifyVariable", "ModifyExpressionValue" -> 1;
			case "Redirect" -> operands(helper, place);
			case "WrapOperation" -> operands(helper, place) + 1;
			default -> -1;
		};
		return own < 0 ? -1 : all - sugar - own;
	}

	/** What the call or field access takes from the stack. */
	private static int operands(MethodNode method, MemberInfo place) {
		for (AbstractInsnNode insn : method.instructions) {
			int opcode = insn.getOpcode();
			if (insn instanceof MethodInsnNode call && place.matches(call.owner, call.name, call.desc).isMatch()) {
				return Type.getArgumentCount(call.desc) + (opcode == Opcodes.INVOKESTATIC || call.name.equals("<init>") ? 0 : 1);
			} else if (insn instanceof FieldInsnNode field && place.matches(field.owner, field.name, field.desc).isMatch()) {
				return (opcode == Opcodes.GETSTATIC || opcode == Opcodes.PUTSTATIC ? 0 : 1) + (opcode == Opcodes.PUTFIELD || opcode == Opcodes.PUTSTATIC ? 1 : 0);
			}
		}
		return -2;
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

	/** What makes an object: the class alone, or the constructor's arguments and the class as what it returns. */
	private static String constructor(String place) {
		int end = place.indexOf(')');
		String type = place.substring(end + 1);
		type = type.startsWith("L") && type.endsWith(";") ? type : "L" + type.replace('.', '/') + ";";
		return type + "<init>" + (end < 0 ? "" : place.substring(0, end + 1) + "V");
	}

	private static ITargetSelector parse(String selector) {
		if (selector.startsWith("@")) {
			return null; // a mod's own kind of selector, which needs the handler
		}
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
