import { render } from "astro:content";
import { getAllPosts } from "@/data/post";
import { collectionDateSort } from "@/utils/date";

export interface SearchEntry {
	title: string;
	url: string;
	tags: string[];
	sections: { text: string; anchor: string }[];
}

// Index rendered Markdown text only. Raw HTML, frontmatter and unpublished posts stay out.
export async function GET() {
	const posts = (await getAllPosts()).filter((p) => !p.data.draft).sort(collectionDateSort);
	const entries = await Promise.all(
		posts.map(async (post): Promise<SearchEntry> => {
			const { headings, remarkPluginFrontmatter } = await render(post);
			const sections: string[] = remarkPluginFrontmatter.searchSections ?? [];
			return {
				title: post.data.title,
				url: `/posts/${post.id}/`,
				tags: post.data.tags,
				sections: sections.map((text, i) => ({
					text: text.trim(),
					anchor: headings[i - 1]?.slug ?? "",
				})),
			};
		}),
	);
	return Response.json(entries);
}
