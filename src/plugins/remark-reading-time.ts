import type { Root } from "mdast";
import { toString as mdastToString } from "mdast-util-to-string";
import getReadingTime from "reading-time";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

export function remarkPostMetadata() {
	return (tree: Root, file: VFile) => {
		const { frontmatter } = file.data.astro as { frontmatter: Record<string, unknown> };
		// The page title is h1. Close gaps in Markdown heading levels without changing anchor text.
		const levels: number[] = [];
		visit(tree, "heading", (heading) => {
			while (levels.length && (levels[levels.length - 1] ?? 0) >= heading.depth) levels.pop();
			levels.push(heading.depth);
			heading.depth = Math.min(levels.length + 1, 6) as typeof heading.depth;
		});
		const sections = [""];
		const paragraphs: string[] = [];
		visit(tree, (node) => {
			if (node.type === "heading") sections.push("");
			if (
				node.type !== "paragraph" &&
				node.type !== "heading" &&
				node.type !== "tableCell" &&
				node.type !== "code"
			)
				return;
			const text = mdastToString(node, { includeImageAlt: false, includeHtml: false })
				.replace(/\s+/g, " ")
				.trim();
			if (!text) return;
			if (node.type === "paragraph") paragraphs.push(text);
			sections[sections.length - 1] += `${text} `;
		});
		const minutes = getReadingTime(sections.join(" ")).minutes;
		frontmatter.readingTime = `${Math.max(1, Math.ceil(minutes))} 分钟`;
		frontmatter.excerpt = paragraphs.join(" ").slice(0, 140);
		frontmatter.searchSections = sections;
	};
}
