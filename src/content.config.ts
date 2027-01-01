import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineCollection, z } from "astro:content";
import { glob, type Loader, type LoaderContext } from "astro/loaders";

function removeDupsAndLowerCase(array: string[]) {
	return [...new Set(array.map((str) => str.toLowerCase()))];
}

const titleSchema = z.string().max(60);

const baseSchema = z.object({
	title: titleSchema,
});

/** Wrap the glob loader so draft posts are stripped from the collection in production builds.
 *  This guarantees drafts are never routed, never emitted in the sitemap/RSS/OG-image, and never
 *  reachable by a direct URL in production. In dev they stay available for preview.
 */
function globWithoutDrafts(options: Parameters<typeof glob>[0]): Loader {
	const inner = glob(options);
	return {
		name: `${inner.name}-no-drafts`,
		async load(context: LoaderContext) {
			await inner.load(context);
			if (import.meta.env.PROD) {
				for (const id of context.store.keys()) {
					const entry = context.store.get(id);
					if (entry && entry.data.draft === true) {
						context.store.delete(id);
					}
				}
			}
		},
	};
}

function hasMarkdownFiles(base: string | URL | undefined): boolean {
	const dir = base instanceof URL ? fileURLToPath(base) : path.resolve(process.cwd(), base ?? ".");
	try {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			if (entry.isDirectory()) {
				if (hasMarkdownFiles(path.join(dir, entry.name))) return true;
			} else if (/\.(md|mdx)$/i.test(entry.name)) {
				return true;
			}
		}
	} catch {
		return false;
	}
	return false;
}

/** Keep optional collections (for example notes that are currently empty) without the loader warning. */
function globIfPresent(options: Parameters<typeof glob>[0]): Loader {
	const inner = glob(options);
	return {
		name: `${inner.name}-if-present`,
		async load(context: LoaderContext) {
			if (!hasMarkdownFiles(options.base)) {
				for (const id of context.store.keys()) context.store.delete(id);
				return;
			}
			await inner.load(context);
		},
	};
}

const post = defineCollection({
	loader: globWithoutDrafts({ base: "./src/content/post", pattern: "**/*.{md,mdx}" }),
	schema: baseSchema.extend({
		description: z.string(),
		coverImage: z
			.object({
				alt: z.string(),
				src: z.string(),
			})
			.optional(),
		draft: z.boolean().default(false),
		ogImage: z.string().optional(),
		tags: z.array(z.string()).default([]).transform(removeDupsAndLowerCase),
		publishDate: z
			.string()
			.or(z.date())
			.transform((val) => new Date(val)),
		updatedDate: z
			.string()
			.optional()
			.transform((str) => (str ? new Date(str) : undefined)),
		pinned: z.boolean().default(false),
	}),
});

const note = defineCollection({
	loader: globIfPresent({ base: "./src/content/note", pattern: "**/*.{md,mdx}" }),
	schema: baseSchema.extend({
		description: z.string().optional(),
		draft: z.boolean().default(false),
		publishDate: z
			.string()
			.datetime({ offset: true }) // Ensures ISO 8601 format with offsets allowed (e.g. "2024-01-01T00:00:00Z" and "2024-01-01T00:00:00+02:00")
			.transform((val) => new Date(val)),
	}),
});

const tag = defineCollection({
	loader: glob({ base: "./src/content/tag", pattern: "**/*.{md,mdx}" }),
	schema: z.object({
		title: titleSchema.optional(),
		description: z.string().optional(),
	}),
});

export const collections = { post, note, tag };
