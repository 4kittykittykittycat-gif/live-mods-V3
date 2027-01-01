import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Says what the JDK running this has of the names on standard input, one line in and one out (jdk_scan.mjs).
 * "C name" gives "flags super itf,itf" for a class; "M name desc owner" and "F name desc owner" give "flags declaringClass"
 * for a member as a call or field instruction in another class finds it. "-" stands for what this JDK lacks.
 * Flags: s static, a abstract, d default, i interface, f final, p public or protected, h throws HeadlessException,
 * 1 an interface with one abstract method.
 */
public final class JdkFacts {
    private static final Map<String, Class<?>> CLASSES = new HashMap<>();

    private static Class<?> find(String name) {
        return CLASSES.computeIfAbsent(name, n -> {
            try {
                return Class.forName(n.replace('/', '.'), false, ClassLoader.getPlatformClassLoader());
            } catch (ClassNotFoundException | LinkageError e) {
                return null;
            }
        });
    }

    private static String descriptor(Class<?>[] params, Class<?> ret) {
        StringBuilder b = new StringBuilder("(");
        for (Class<?> p : params) b.append(p.descriptorString());
        return b.append(')').append(ret.descriptorString()).toString();
    }

    private static String flags(int m, boolean isDefault) {
        return (Modifier.isStatic(m) ? "s" : "") + (Modifier.isAbstract(m) ? "a" : "") + (isDefault ? "d" : "")
            + (Modifier.isInterface(m) ? "i" : "") + (Modifier.isFinal(m) ? "f" : "") + ((m & (Modifier.PUBLIC | Modifier.PROTECTED)) != 0 ? "p" : "");
    }

    private static String single(Class<?> c) {
        if (!c.isInterface()) return "";
        Set<String> open = new HashSet<>();
        for (Method m : c.getMethods()) {
            if (!Modifier.isAbstract(m.getModifiers())) continue;
            try {
                Object.class.getMethod(m.getName(), m.getParameterTypes());
            } catch (NoSuchMethodException e) {
                open.add(m.getName() + m.getParameterCount());
            }
        }
        return open.size() == 1 ? "1" : "";
    }

    private static String headless(Class<?>[] thrown) {
        for (Class<?> c : thrown) if (c.getName().equals("java.awt.HeadlessException")) return "h";
        return "";
    }

    private static String declared(Class<?> c, String name, String desc) {
        for (Method m : c.getDeclaredMethods())
            if (m.getName().equals(name) && descriptor(m.getParameterTypes(), m.getReturnType()).equals(desc))
                return flags(m.getModifiers(), m.isDefault()) + headless(m.getExceptionTypes()) + " " + c.getName().replace('.', '/');
        return null;
    }

    private static String method(Class<?> c, String name, String desc) {
        if (name.equals("<init>")) {
            for (Constructor<?> k : c.getDeclaredConstructors())
                if (descriptor(k.getParameterTypes(), void.class).equals(desc))
                    return flags(k.getModifiers(), false) + headless(k.getExceptionTypes()) + " " + c.getName().replace('.', '/');
            return null;
        }
        // Signature polymorphic methods take any descriptor.
        if ((c.getName().equals("java.lang.invoke.MethodHandle") || c.getName().equals("java.lang.invoke.VarHandle")))
            for (Method m : c.getDeclaredMethods())
                if (m.getName().equals(name) && Modifier.isNative(m.getModifiers())) return "p " + c.getName().replace('.', '/');
        for (Class<?> k = c; k != null; k = k.getSuperclass()) {
            String r = declared(k, name, desc);
            if (r != null) return r;
        }
        Deque<Class<?>> todo = new ArrayDeque<>();
        for (Class<?> k = c; k != null; k = k.getSuperclass()) todo.addAll(List.of(k.getInterfaces()));
        Set<Class<?>> seen = new HashSet<>();
        String found = null;
        while (!todo.isEmpty()) {
            Class<?> k = todo.poll();
            if (!seen.add(k)) continue;
            String r = declared(k, name, desc);
            if (r != null && (found == null || found.startsWith("a"))) found = r;
            todo.addAll(List.of(k.getInterfaces()));
        }
        return found != null || !c.isInterface() ? found : declared(Object.class, name, desc);
    }

    private static String field(Class<?> c, String name, String desc) {
        Deque<Class<?>> todo = new ArrayDeque<>(List.of(c));
        while (!todo.isEmpty()) {
            Class<?> k = todo.poll();
            for (Field f : k.getDeclaredFields())
                if (f.getName().equals(name) && f.getType().descriptorString().equals(desc)) return flags(f.getModifiers(), false) + " " + k.getName().replace('.', '/');
            todo.addAll(List.of(k.getInterfaces()));
            if (k.getSuperclass() != null) todo.add(k.getSuperclass());
        }
        return null;
    }

    public static void main(String[] args) throws IOException {
        var in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        var out = new PrintStream(new FileOutputStream(FileDescriptor.out), false, StandardCharsets.UTF_8);
        for (String line; (line = in.readLine()) != null; ) {
            String[] p = line.split(" ");
            String r = null;
            try {
                if (p[0].equals("C")) {
                    Class<?> c = find(p[1]);
                    if (c != null) {
                        StringJoiner itf = new StringJoiner(",");
                        for (Class<?> i : c.getInterfaces()) itf.add(i.getName().replace('.', '/'));
                        r = flags(c.getModifiers(), false) + single(c) + " " + (c.getSuperclass() == null ? "-" : c.getSuperclass().getName().replace('.', '/')) + " " + itf;
                    }
                } else {
                    Class<?> c = find(p[3]);
                    if (c != null) r = p[0].equals("M") ? method(c, p[1], p[2]) : field(c, p[1], p[2]);
                }
            } catch (LinkageError e) {
                r = null;
            }
            out.println(r == null ? "-" : r);
        }
        out.flush();
    }
}
