package parity;

/** Mod entrypoint for the java.lang Character / number / String part of the suite inside the translator. */
public final class EdgeEntry implements net.fabricmc.api.ModInitializer {
	@Override
	public void onInitialize() {
		EdgeSuite.run(line -> System.out.println("PARITY|" + line));
		System.out.println("PARITY-END");
	}
}
