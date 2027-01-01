// minecraft-web by chiikabu (https://github.com/chiikabu)

package net.minecraft.server.packs;

import com.mojang.logging.LogUtils;
import com.mojang.serialization.DataResult;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import net.minecraft.client.resources.metadata.language.LanguageMetadataSection;
import net.minecraft.client.web.WebLang;
import net.minecraft.client.web.WebPackResources;
import net.minecraft.server.packs.metadata.MetadataSectionType;
import net.minecraft.server.packs.resources.ResourceMetadata;
import net.minecraft.util.FileUtil;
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
		// Mojang's takes the path apart first, and mods look for that call to allow more than it does.
		DataResult<List<String>> path = FileUtil.decomposePath(directory);
		if (path.isSuccess()) {
			super.listResources(type, namespace, String.join("/", path.getOrThrow()), output);
		} else {
			LogUtils.getLogger().error("Invalid path {}: {}", directory, path.error().orElseThrow().message());
		}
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
