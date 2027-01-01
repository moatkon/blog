import { type CollectionEntry, getCollection } from "astro:content";

/** filter out draft posts based on the environment */
export async function getAllPosts(): Promise<CollectionEntry<"post">[]> {
	return await getCollection("post", ({ data }) => {
		return import.meta.env.PROD ? !data.draft : true;
	});
}

/** Get tag metadata by tag name */
export async function getTagMeta(tag: string): Promise<CollectionEntry<"tag"> | undefined> {
	const tagEntries = await getCollection("tag", (entry) => {
		return entry.id === tag;
	});
	return tagEntries[0];
}

/** groups posts by year (based on option siteConfig.sortPostsByUpdatedDate), using the year as the key
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 */
export function groupPostsByYear(posts: CollectionEntry<"post">[]) {
	return posts.reduce<Record<string, CollectionEntry<"post">[]>>((acc, post) => {
		const year = post.data.publishDate.getFullYear();
		if (!acc[year]) {
			acc[year] = [];
		}
		acc[year]?.push(post);
		return acc;
	}, {});
}

/** returns all tags created from posts (inc duplicate tags)
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 *  */
export function getAllTags(posts: CollectionEntry<"post">[]) {
	return posts.flatMap((post) => [...post.data.tags]);
}

/** returns all unique tags created from posts
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 *  */
export function getUniqueTags(posts: CollectionEntry<"post">[]) {
	return [...new Set(getAllTags(posts))];
}

/** returns a count of each unique tag - [[tagName, count], ...]
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 *  */
export function getUniqueTagsWithCount(posts: CollectionEntry<"post">[]): [string, number][] {
	return [
		...getAllTags(posts).reduce(
			(acc, t) => acc.set(t, (acc.get(t) ?? 0) + 1),
			new Map<string, number>(),
		),
	].sort((a, b) => b[1] - a[1]);
}

/** returns posts count by year - [[year, count], ...] sorted by year descending
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 *  */
export function getPostsCountByYear(posts: CollectionEntry<"post">[]): [string, number][] {
	const yearCounts = posts.reduce<Record<string, number>>((acc, post) => {
		const year = post.data.publishDate.getFullYear().toString();
		acc[year] = (acc[year] ?? 0) + 1;
		return acc;
	}, {});

	return Object.entries(yearCounts).sort(
		(a, b) => Number.parseInt(b[0], 10) - Number.parseInt(a[0], 10),
	);
}

/** returns all unique years from posts
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 *  */
export function getUniqueYears(posts: CollectionEntry<"post">[]): string[] {
	const years = posts.map((post) => post.data.publishDate.getFullYear().toString());
	return [...new Set(years)].sort(
		(a, b) => Number.parseInt(b, 10) - Number.parseInt(a, 10),
	);
}

/** Get adjacent posts (previous and next) for navigation
 *  Note: This function doesn't filter draft posts, pass it the result of getAllPosts above to do so.
 */
export function getAdjacentPosts(
	currentPost: CollectionEntry<"post">,
	allPosts: CollectionEntry<"post">[]
): { prevPost: CollectionEntry<"post"> | null; nextPost: CollectionEntry<"post"> | null } {
	// Sort a copy by publish date (newest first) so callers' arrays are not mutated.
	const sortedPosts = [...allPosts].sort(
		(a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime(),
	);

	const currentIndex = sortedPosts.findIndex((post) => post.id === currentPost.id);

	if (currentIndex === -1) {
		return { prevPost: null, nextPost: null };
	}

	// Previous post is newer (index - 1), next post is older (index + 1)
	const prevPost = currentIndex > 0 ? (sortedPosts[currentIndex - 1] ?? null) : null;
	const nextPost =
		currentIndex < sortedPosts.length - 1 ? (sortedPosts[currentIndex + 1] ?? null) : null;

	return { prevPost, nextPost };
}

/** Statistics interfaces and types */
export interface BlogStats {
	totalPosts: number;
	totalWords: number;
	totalReadingTime: number; // in minutes
	averageWordsPerPost: number;
	averageReadingTimePerPost: number; // in minutes
	postsByYear: Record<string, number>;
	postsByMonth: Record<string, number>;
	tagStats: [string, number][];
	firstPostDate: Date | null;
	lastPostDate: Date | null;
	postsThisYear: number;
	postsThisMonth: number;
	longestPost: { title: string; words: number; id: string } | null;
	shortestPost: { title: string; words: number; id: string } | null;
}

export interface MonthlyStats {
	year: number;
	month: number;
	count: number;
	monthName: string;
}

/** Calculate comprehensive blog statistics */
export async function getBlogStats(): Promise<BlogStats> {
	// Get all posts but filter out drafts for statistics (regardless of environment)
	const allPosts = await getCollection("post");
	const posts = allPosts.filter(({ data }) => !data.draft);

	if (posts.length === 0) {
		return {
			totalPosts: 0,
			totalWords: 0,
			totalReadingTime: 0,
			averageWordsPerPost: 0,
			averageReadingTimePerPost: 0,
			postsByYear: {},
			postsByMonth: {},
			tagStats: [],
			firstPostDate: null,
			lastPostDate: null,
			postsThisYear: 0,
			postsThisMonth: 0,
			longestPost: null,
			shortestPost: null,
		};
	}

	// Calculate word counts and reading times for all posts - direct character counting
	const postsWithStats = await Promise.all(
		posts.map(async (post) => {
			// Get the raw markdown content (excluding frontmatter)
			const { body } = post;
			const content = body || '';

			// Remove markdown syntax and count actual characters
			const cleanContent = content
				.replace(/```[\s\S]*?```/g, '') // Remove code blocks
				.replace(/`[^`]*`/g, '') // Remove inline code
				.replace(/!\[.*?\]\(.*?\)/g, '') // Remove images
				.replace(/\[.*?\]\(.*?\)/g, '') // Remove links
				.replace(/[#*_~`]/g, '') // Remove markdown formatting
				.replace(/\s+/g, ' ') // Normalize whitespace
				.trim();

			// Count actual characters (works well for Chinese content)
			const actualWords = cleanContent.length;
			// For reading time: assume 300 characters per minute for Chinese content
			const actualReadingMinutes = Math.max(Math.round(actualWords / 300), 1);

			return {
				post,
				words: actualWords,
				readingTime: actualReadingMinutes,
			};
		})
	);

	// Basic statistics
	const totalPosts = posts.length;
	const totalWords = postsWithStats.reduce((sum, { words }) => sum + words, 0);
	const totalReadingTime = postsWithStats.reduce((sum, { readingTime }) => sum + readingTime, 0);
	const averageWordsPerPost = totalPosts > 0 ? totalWords / totalPosts : 0;
	const averageReadingTimePerPost = totalPosts > 0 ? totalReadingTime / totalPosts : 0;

	// Date-based statistics
	const sortedPosts = posts.sort((a, b) => a.data.publishDate.getTime() - b.data.publishDate.getTime());
	const firstPostDate = sortedPosts[0]?.data.publishDate || null;
	const lastPostDate = sortedPosts[sortedPosts.length - 1]?.data.publishDate || null;

	// Current year and month statistics
	const now = new Date();
	const currentYear = now.getFullYear();
	const currentMonth = now.getMonth();

	const postsThisYear = posts.filter(post => post.data.publishDate.getFullYear() === currentYear).length;
	const postsThisMonth = posts.filter(post => {
		const postDate = post.data.publishDate;
		return postDate.getFullYear() === currentYear && postDate.getMonth() === currentMonth;
	}).length;

	// Posts by year
	const postsByYear = posts.reduce<Record<string, number>>((acc, post) => {
		const year = post.data.publishDate.getFullYear().toString();
		acc[year] = (acc[year] || 0) + 1;
		return acc;
	}, {});

	// Posts by month (format: "YYYY-MM")
	const postsByMonth = posts.reduce<Record<string, number>>((acc, post) => {
		const date = post.data.publishDate;
		const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
		acc[monthKey] = (acc[monthKey] || 0) + 1;
		return acc;
	}, {});

	// Tag statistics
	const tagStats = getUniqueTagsWithCount(posts);

	// Longest and shortest posts
	const sortedByWords = postsWithStats.sort((a, b) => b.words - a.words);
	const longestPost = sortedByWords[0] ? {
		title: sortedByWords[0].post.data.title,
		words: sortedByWords[0].words,
		id: sortedByWords[0].post.id,
	} : null;

	const shortestPostItem = sortedByWords[sortedByWords.length - 1];
	const shortestPost = shortestPostItem ? {
		title: shortestPostItem.post.data.title,
		words: shortestPostItem.words,
		id: shortestPostItem.post.id,
	} : null;

	return {
		totalPosts,
		totalWords,
		totalReadingTime,
		averageWordsPerPost: Math.round(averageWordsPerPost),
		averageReadingTimePerPost: Math.round(averageReadingTimePerPost * 10) / 10, // Round to 1 decimal
		postsByYear,
		postsByMonth,
		tagStats,
		firstPostDate,
		lastPostDate,
		postsThisYear,
		postsThisMonth,
		longestPost,
		shortestPost,
	};
}

/** Get monthly statistics for chart display */
export async function getMonthlyStats(): Promise<MonthlyStats[]> {
	const posts = await getAllPosts();
	const monthlyData = new Map<string, { year: number; month: number; count: number }>();

	posts.forEach(post => {
		const date = post.data.publishDate;
		const year = date.getFullYear();
		const month = date.getMonth();
		const key = `${year}-${month}`;

		const entry = monthlyData.get(key);
		if (entry) {
			entry.count++;
		} else {
			monthlyData.set(key, { year, month, count: 1 });
		}
	});

	const monthNames = [
		'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
		'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
	];

	return Array.from(monthlyData.values())
		.sort((a, b) => a.year - b.year || a.month - b.month)
		.map(item => ({
			...item,
			monthName: monthNames[item.month] || 'Unknown',
		}));
}
