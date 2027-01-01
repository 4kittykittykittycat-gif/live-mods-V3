// minecraft-web by chiikabu (https://github.com/chiikabu)

package net.minecraft.server.packs;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import net.minecraft.client.resources.metadata.language.LanguageMetadataSection;
import net.minecraft.client.web.WebLang;
import net.minecraft.client.web.WebPackResources;
import net.minecraft.server.packs.metadata.MetadataSectionType;
import net.minecraft.server.packs.resources.ResourceMetadata;
import org.jspecify.annotations.Nullable;

// The game's own pack. Mods know it by this name and by its two path fields; here the files come from
// the page's asset bundle, so no path belongs to it.
public class FixedPathPackResources extends WebPackResources {
	private static @Nullable LanguageMetadataSection bundledLanguages;
	private final List<Path> rootPaths = List.of();
	private final Map<PackType, List<Path>> pathsForType = Map.of();

	FixedPathPackResources(final PackLocationInfo location, final ResourceMetadata metadata, final Set<String> namespaces) {
		super(location, metadata, namespaces);
	}

	@Override
	public void listResources(
		final PackType type, final String namespace, final String directory, final PackResources.ResourceOutput output
	) {
		super.listResources(type, namespace, directory, output);
	}

	@Override
	public <T> T getMetadataSection(final MetadataSectionType<T> metadataSerializer) {
		T section = super.getMetadataSection(metadataSerializer);
		if (section == null && metadataSerializer == LanguageMetadataSection.TYPE) {
			if (bundledLanguages == null) {
				bundledLanguages = new LanguageMetadataSection(Map.copyOf(WebLang.languages()));
			}
			return (T)bundledLanguages;
		}

		return section;
	}
}
