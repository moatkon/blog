import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";

const publicDir = fileURLToPath(new URL("../../public/", import.meta.url));
const dimensionsCache = new Map<string, { width: number; height: number } | null>();

async function readDimensions(src: string) {
	if (dimensionsCache.has(src)) return dimensionsCache.get(src);

	let dimensions: { width: number; height: number } | null = null;
	try {
		const cleanPath = decodeURIComponent(src.split(/[?#]/)[0] ?? "").replace(/^\/+/, "");
		const filePath = path.resolve(publicDir, cleanPath);
		if (cleanPath && filePath.startsWith(publicDir)) {
			const { default: sharp } = await import("sharp");
			const metadata = await sharp(filePath).metadata();
			if (metadata.width && metadata.height) {
				dimensions = { height: metadata.height, width: metadata.width };
			}
		}
	} catch {
		dimensions = null;
	}

	dimensionsCache.set(src, dimensions);
	return dimensions;
}

/** Lazy-load content images and reserve their natural aspect ratio to avoid layout shift. */
export function rehypeContentImages() {
	return async (tree: Root) => {
		const images: Element[] = [];
		visit(tree, "element", (node) => {
			if (node.tagName === "img") images.push(node);
		});

		await Promise.all(
			images.map(async (node) => {
				const properties = node.properties ?? {};
				node.properties = properties;
				if (!properties.loading) properties.loading = "lazy";
				if (!properties.decoding) properties.decoding = "async";
				if (properties.width !== undefined || properties.height !== undefined) return;

				const src = typeof properties.src === "string" ? properties.src : "";
				if (!src.startsWith("/")) return;
				const dimensions = await readDimensions(src);
				if (!dimensions) return;
				properties.width = dimensions.width;
				properties.height = dimensions.height;
			}),
		);
	};
}
