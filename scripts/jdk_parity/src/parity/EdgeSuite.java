package parity;

import java.util.*;
import java.util.function.Consumer;

/** Arguments out of range and other corner cases of String, StringBuilder, Arrays and System.arraycopy: the result or the exception. */
public final class EdgeSuite {
	private static final int[] AT = { Integer.MIN_VALUE, -1, 0, 1, 3, 4, 5, Integer.MAX_VALUE };
	private static final String[] TEXTS = { "", "a", "abca", "Aa\u00df\u0130", "a\ud83d\ude00b", " \t\u2003x\u00a0 ", "I\u03a3\u03a3" };

	private interface Body { Object run() throws Throwable; }

	private static String quote(final String s) {
		final StringBuilder b = new StringBuilder("\"");
		for (final char c : s.toCharArray()) {
			if (c < 32 || c > 126) b.append("\\u").append(Integer.toHexString(c | 0x10000).substring(1));
			else b.append(c);
		}
		return b.append('"').toString();
	}

	private static String show(final Object o) {
		if (o instanceof int[] a) return Arrays.toString(a);
		if (o instanceof long[] a) return Arrays.toString(a);
		if (o instanceof char[] a) return quote(new String(a));
		if (o instanceof byte[] a) return Arrays.toString(a);
		if (o instanceof double[] a) return Arrays.toString(a);
		if (o instanceof Object[] a) { final StringJoiner j = new StringJoiner(",", "[", "]"); for (final Object x : a) j.add(show(x)); return j.toString(); }
		if (o instanceof CharSequence s) return quote(s.toString());
		if (o instanceof Character c) return Integer.toString(c);
		return String.valueOf(o);
	}

	private static String t(final Body b) {
		try { return show(b.run()); }
		catch (Throwable e) { return "!" + e.getClass().getSimpleName() + ":" + e.getMessage(); }
	}

	private static void line(final String name, final Object v) { out.accept("edge." + name + "=" + v); }

	private static Consumer<String> out;

	private static StringBuilder sb(final String s) { return new StringBuilder(s); }

	private static void strings() {
		for (int n = 0; n < TEXTS.length; n++) {
			final String s = TEXTS[n];
			for (final int i : AT) {
				final String at = n + "." + i;
				line("charAt." + at, t(() -> s.charAt(i)));
				line("seqCharAt." + at, t(() -> ((CharSequence) s).charAt(i)));
				line("codePointAt." + at, t(() -> s.codePointAt(i)));
				line("codePointBefore." + at, t(() -> s.codePointBefore(i)));
				line("substring." + at, t(() -> s.substring(i)));
				line("indexOfFrom." + at, t(() -> s.indexOf('a', i)) + t(() -> s.indexOf("a", i)) + t(() -> s.indexOf("", i)) + t(() -> s.indexOf(0x1f600, i)));
				line("lastIndexOfFrom." + at, t(() -> s.lastIndexOf('a', i)) + t(() -> s.lastIndexOf("a", i)) + t(() -> s.lastIndexOf("", i)) + t(() -> s.lastIndexOf(0x1f600, i)));
				line("startsWith." + at, t(() -> s.startsWith("a", i)) + t(() -> s.startsWith("", i)));
				if (i < 9) line("repeat." + at, t(() -> s.repeat(i)));
				line("offset." + at, t(() -> s.offsetByCodePoints(i, 1)) + t(() -> s.offsetByCodePoints(i, -1)));
				for (final int k : new int[] { -1, 0, 2, 4, 5 }) {
					line("range." + at + "." + k, t(() -> s.substring(i, k)) + t(() -> s.subSequence(i, k)) + t(() -> s.codePointCount(i, k)) + t(() -> s.indexOf('a', i, k))
						+ t(() -> { final char[] d = new char[4]; s.getChars(i, k, d, 1); return d; }) + t(() -> new String(s.toCharArray(), i, k))
						+ t(() -> String.valueOf(s.toCharArray(), i, k)) + t(() -> String.copyValueOf(s.toCharArray(), i, k))
						+ t(() -> new String(s.getBytes(java.nio.charset.StandardCharsets.UTF_8), i, k, java.nio.charset.StandardCharsets.UTF_8)) + t(() -> new String(s.getBytes(java.nio.charset.StandardCharsets.UTF_8), i, k)));
				}
			}
			line("case." + n, show(s.toLowerCase(Locale.ROOT)) + show(s.toUpperCase(Locale.ROOT)) + s.equalsIgnoreCase(s.toUpperCase(Locale.ROOT)) + s.compareToIgnoreCase("ABCA") + "," + s.compareTo("abd") + "," + String.CASE_INSENSITIVE_ORDER.compare(s, "b"));
			line("space." + n, s.isBlank() + show(s.strip()) + show(s.stripLeading()) + show(s.stripTrailing()) + show(s.trim()));
			line("ofChar." + n, s.indexOf(0x1f600) + "," + s.lastIndexOf(0x1f600) + "," + s.indexOf(-1) + "," + s.indexOf(0x10061) + "," + s.contains("") + s.codePointCount(0, s.length()));
			line("replace." + n, show(s.replace("", "-")) + show(s.replace("a", "")) + show(s.replace('a', 'b')) + show(s.replace("a", "$&$1\\")));
			line("regex." + n, show(s.replaceAll("a", "[$0]")) + show(s.replaceFirst("(a)", "\\$$1")) + t(() -> s.replaceAll("a", "$")) + show(s.replaceAll("", "-")) + show(s.replaceAll("x*", "-")));
			line("split." + n, show(s.split("")) + show(s.split("a")) + show(s.split("a", -1)) + show(s.split("a", 2)) + show(s.split("(a)")) + show(s.split("x*", 3)));
			line("nulls." + n, t(() -> s.contains(null)) .startsWith("!NullPointer") + "," + t(() -> s.concat(null)).startsWith("!NullPointer") + "," + t(() -> s.indexOf((String) null)).startsWith("!NullPointer") + "," + t(() -> s.startsWith(null)).startsWith("!NullPointer")
				+ "," + t(() -> s.compareTo(null)).startsWith("!NullPointer") + "," + t(() -> s.replace("a", null)).startsWith("!NullPointer") + "," + s.equals(null) + s.equalsIgnoreCase(null));
			line("lines." + n, s.lines().toList().size() + "," + show(s.indent(2)) + show(s.stripIndent()));
		}
		line("matches", "ab\n".matches("ab") + "," + "ab".matches("a|ab") + "," + "a\nb".matches("a.b") + "," + "AB".matches("(?i)ab"));
		line("badRegex", t(() -> "a".split("(")).startsWith("!PatternSyntax") + "," + t(() -> "a".matches("[")).startsWith("!PatternSyntax"));
		line("order", "a".compareToIgnoreCase("c") + "," + "abc".compareToIgnoreCase("A") + "," + "[".compareToIgnoreCase("a") + "," + "_".compareToIgnoreCase("Z"));
	}

	private static String b(final String s, final Consumer<StringBuilder> f) {
		final StringBuilder x = sb(s);
		return t(() -> { f.accept(x); return x; }) + "/" + show(x);
	}

	private static void builders() {
		line("sb.capacity", t(() -> new StringBuilder(-1)) + t(() -> new StringBuffer(-2)));
		line("sb.null", t(() -> new StringBuilder((String) null)).startsWith("!NullPointer"));
		for (final String s : new String[] { "", "abca", "a\ud83d\ude00b" }) for (final int i : AT) {
			final String at = "sb." + s.length() + "." + i + ".";
			line(at + "read", t(() -> sb(s).charAt(i)) + t(() -> sb(s).codePointAt(i)) + t(() -> sb(s).substring(i)) + t(() -> new StringBuffer(s).charAt(i)) + t(() -> sb(s).indexOf("a", i)) + t(() -> sb(s).lastIndexOf("a", i)));
			line(at + "setCharAt", b(s, x -> x.setCharAt(i, 'Z')));
			line(at + "deleteCharAt", b(s, x -> x.deleteCharAt(i)));
			if (i < 9) line(at + "setLength", b(s, x -> x.setLength(i)));
			line(at + "insert", b(s, x -> x.insert(i, "xy")) + b(s, x -> x.insert(i, 'c')) + b(s, x -> x.insert(i, 7)) + b(s, x -> x.insert(i, (Object) null)) + b(s, x -> x.insert(i, new char[] { 'p', 'q' })));
			for (final int k : new int[] { -1, 0, 2, 4, 9 }) {
				line(at + k, b(s, x -> x.delete(i, k)) + b(s, x -> x.replace(i, k, "QQQ")) + t(() -> sb(s).substring(i, k)) + b(s, x -> x.append("wxyz", i, k)) + b(s, x -> x.append(new char[] { 'w', 'x', 'y', 'z' }, i, k))
					+ t(() -> { final char[] d = new char[4]; sb(s).getChars(i, k, d, 1); return d; }));
			}
		}
		line("sb.reverse", show(sb("a\ud83d\ude00b\u00e9").reverse()) + show(sb("").reverse()));
		line("sb.codePoint", b("", x -> x.appendCodePoint(0x1f600)) + b("", x -> x.appendCodePoint(-1)));
	}

	private static void ranges() {
		for (final int f : AT) for (final int e : new int[] { -1, 0, 2, 4, 5 }) {
			final String at = f + "." + e;
			line("fill." + at, t(() -> { final int[] a = { 4, 3, 2, 1 }; Arrays.fill(a, f, e, 9); return a; }) + t(() -> { final Object[] a = { 4, 3, 2, 1 }; Arrays.fill(a, f, e, "x"); return a; }) + t(() -> { final byte[] a = { 4, 3, 2, 1 }; Arrays.fill(a, f, e, (byte) 9); return a; })
				+ t(() -> { final char[] a = { 'd', 'c', 'b', 'a' }; Arrays.fill(a, f, e, 'z'); return a; }) + t(() -> { final long[] a = { 4, 3, 2, 1 }; Arrays.fill(a, f, e, 9L); return a; }));
			line("sort." + at, t(() -> { final int[] a = { 4, 3, 2, 1 }; Arrays.sort(a, f, e); return a; }) + t(() -> { final Object[] a = { 4, 3, 2, 1 }; Arrays.sort(a, f, e); return a; }) + t(() -> { final Integer[] a = { 1, 2, 3, 4 }; Arrays.sort(a, f, e, Comparator.reverseOrder()); return a; }) + t(() -> { final double[] a = { 4, 3, 2, 1 }; Arrays.sort(a, f, e); return a; }));
			line("search." + at, t(() -> Arrays.binarySearch(new int[] { 1, 3, 5, 7 }, f, e, 5)) + "," + t(() -> Arrays.binarySearch(new Object[] { 1, 3, 5, 7 }, f, e, 4)) + "," + t(() -> Arrays.binarySearch(new char[] { 1, 3, 5, 7 }, f, e, (char) 9)) + "," + t(() -> Arrays.binarySearch(new Integer[] { 7, 5, 3, 1 }, f, e, 5, Comparator.reverseOrder())));
			if (e - (long) f < 1000) line("copy." + at, t(() -> Arrays.copyOfRange(new int[] { 1, 2, 3, 4 }, f, e)) + t(() -> Arrays.copyOfRange(new String[] { "1", "2", "3", "4" }, f, e)) + t(() -> Arrays.copyOfRange(new char[] { 'a', 'b', 'c', 'd' }, f, e)));
			line("stream." + at, t(() -> Arrays.stream(new int[] { 1, 2, 3, 4 }, f, e).sum()) + t(() -> Arrays.stream(new String[] { "1", "2", "3", "4" }, f, e).count()));
			line("two." + at, t(() -> Arrays.equals(new int[] { 1, 2, 3, 4 }, f, e, new int[] { 1, 2, 3, 4 }, f, e)) + t(() -> Arrays.mismatch(new int[] { 1, 2, 3, 4 }, f, e, new int[] { 1, 2, 9, 4 }, 0, 4)) + t(() -> Arrays.compare(new int[] { 1, 2, 3, 4 }, f, e, new int[] { 1, 2, 9, 4 }, 0, 4)));
		}
		line("copyOf", t(() -> Arrays.copyOf(new int[2], -1)) + t(() -> Arrays.copyOf(new String[2], -3)) + t(() -> Arrays.copyOf(new boolean[1], -3)) + t(() -> Arrays.copyOf(new int[] { 1 }, 3)));
		line("search.values", Arrays.binarySearch(new double[] { -0.0, 0.0, 1, Double.NaN }, 0.0) + "," + Arrays.binarySearch(new double[] { -0.0, 0.0, 1, Double.NaN }, -0.0) + "," + Arrays.binarySearch(new double[] { -0.0, 0.0, 1, Double.NaN }, Double.NaN) + "," + Arrays.binarySearch(new long[] { 1, 5 }, 4) + "," + Arrays.binarySearch(new byte[] { -3, 5 }, (byte) -3) + "," + Arrays.binarySearch(new String[] { "a", "c" }, "b"));
	}

	private static void compares() {
		line("compare", Arrays.compare(new byte[] { 1, 9 }, new byte[] { 1, 2 }) + "," + Arrays.compare(new int[] { 1, 9 }, new int[] { 1, 2 }) + "," + Arrays.compare(new char[] { 'a' }, new char[] { 'z', 'b' }) + "," + Arrays.compare(new long[0], new long[3])
			+ "," + Arrays.compare(new double[] { 0.0 }, new double[] { -0.0 }) + "," + Arrays.compare(new float[] { Float.NaN }, new float[] { 1 }) + "," + Arrays.compare(new boolean[] { true }, new boolean[] { false }) + "," + Arrays.compare((int[]) null, new int[0]) + "," + Arrays.compare(new int[0], null));
		line("insertPart", sb("abc").insert(1, "wxyz", 1, 3) + "," + sb("abc").insert(1, new char[] { 'x', 'y', 'z' }, 1, 2) + "," + sb("abc").insert(1, (CharSequence) null) + "," + sb("abc").append((CharSequence) null, 1, 3) + "," + sb("x").repeat("ab", 2).repeat(0x1f600, 1)
			+ "," + t(() -> sb("abc").insert(1, "wxyz", 1, 9)) + t(() -> sb("abc").insert(9, "wxyz", 1, 2)) + t(() -> sb("a").repeat("b", -1)) + t(() -> { "abc".getChars(0, 2, new char[1], 0); return 0; }) + t(() -> { sb("abc").getChars(0, 2, new char[1], 0); return 0; }));
	}

	private static void copies() {
		final int[] few = { Integer.MIN_VALUE, -1, 0, 1, 4, 5, Integer.MAX_VALUE };
		for (final int s : few) for (final int d : few) for (final int n : few) {
			line("arraycopy." + s + "." + d + "." + n, t(() -> { final int[] a = { 1, 2, 3, 4 }; System.arraycopy(a, s, a, d, n); return a; }) + t(() -> { final String[] a = { "1", "2", "3", "4" }; System.arraycopy(a, s, new Object[4], d, n); return a; }));
		}
		line("arraycopy.types", t(() -> { System.arraycopy(new int[1], 0, new long[1], 0, 1); return 0; }) + t(() -> { System.arraycopy(new int[1], 0, new Object[1], 0, 1); return 0; }) + t(() -> { System.arraycopy(new Object[1], 0, new int[1], 0, 1); return 0; }) + t(() -> { System.arraycopy("a", 0, new int[1], 0, 1); return 0; }) + t(() -> { System.arraycopy(new int[1], 0, "a", 0, 1); return 0; }));
		final Object[] from = { "a", "b", 3, "d" }; final String[] to = new String[4];
		line("arraycopy.store", t(() -> { System.arraycopy(from, 0, to, 0, 4); return 0; }) + show(to));
		line("arraycopy.null", t(() -> { System.arraycopy(null, 0, to, 0, 4); return 0; }).startsWith("!NullPointer") + "," + t(() -> { System.arraycopy(from, 0, null, 0, 4); return 0; }).startsWith("!NullPointer"));
	}

	private static void nested() {
		for (final Class<?> c : new Class<?>[] { java.text.Format.Field.class, java.text.DateFormat.Field.class, Map.Entry.class, Locale.Builder.class, String.class, int.class, Map.Entry[].class })
			line("nested." + c.getName(), c.getDeclaringClass() + "," + c.getEnclosingClass() + "," + c.isMemberClass());
	}

	public static void run(final Consumer<String> live) {
		out = live;
		nested();
		strings();
		builders();
		ranges();
		compares();
		copies();
	}

	public static void main(final String[] args) {
		run(System.out::println);
	}
}
