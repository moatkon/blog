import { getAllPosts } from "@/data/post";
import type { SearchMetaEntry } from "@/types";
import { collectionDateSort } from "@/utils/date";

// Lightweight index for opening the search dialog and showing recent posts.
// Full section text is fetched from /search-index.json only when a query is entered.
export async function GET() {
	const posts = (await getAllPosts()).filter((post) => !post.data.draft).sort(collectionDateSort);
	const entries: SearchMetaEntry[] = posts.map((post) => ({
		title: post.data.title,
		url: `/posts/${post.id}/`,
		tags: post.data.tags,
	}));
	return Response.json(entries);
}
