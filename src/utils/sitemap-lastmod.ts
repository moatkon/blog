import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const postDir = fileURLToPath(new URL("../content/post/", import.meta.url));

function listPostFiles(dir: string): string[] {
	const files: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...listPostFiles(fullPath));
		} else if (/\.(md|mdx)$/i.test(entry.name)) {
			files.push(fullPath);
		}
	}
	return files;
}

function readFrontmatterDate(frontmatter: string, field: string): Date | null {
	const match = frontmatter.match(new RegExp(`^${field}:\\s*(.+?)\\s*$`, "m"));
	if (!match?.[1]) return null;
	const raw = match[1]
		.replace(/\s+#.*$/, "")
		.trim()
		.replace(/^(['"])(.*)\1$/, "$2");
	const date = new Date(raw);
	return Number.isNaN(date.getTime()) ? null : date;
}

/** Map post URLs to their last meaningful content date (updatedDate, falling back to publishDate). */
export function getPostLastmods(): Map<string, string> {
	const lastmods = new Map<string, string>();
	if (!fs.existsSync(postDir)) return lastmods;

	for (const file of listPostFiles(postDir)) {
		const source = fs.readFileSync(file, "utf8");
		const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
		if (!frontmatter) continue;
		if (/^draft:\s*true\b/m.test(frontmatter)) continue;

		const date =
			readFrontmatterDate(frontmatter, "updatedDate") ??
			readFrontmatterDate(frontmatter, "publishDate");
		if (!date) continue;

		const relative = path
			.relative(postDir, file)
			.replace(/\\/g, "/")
			.replace(/\.(md|mdx)$/i, "");
		const id = relative.endsWith("/index") ? relative.slice(0, -"/index".length) : relative;
		lastmods.set(`/posts/${id}/`, date.toISOString());
	}

	return lastmods;
}
