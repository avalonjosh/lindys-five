import { kv } from '@vercel/kv';
import { revalidateTag, unstable_cache } from 'next/cache';
import type { BlogPost } from './types';

export async function getPostBySlug(slug: string): Promise<BlogPost | null> {
  const postId = await kv.get<string>(`blog:slug:${slug}`);
  if (!postId) return null;

  const post = await kv.get<BlogPost>(`blog:post:${postId}`);
  if (!post) return null;

  return post;
}

/** Hydrate posts by id in mget batches — one round trip per 50 posts instead
 * of one sequential get per post (each get is an HTTP call on Vercel KV). */
export async function getPostsByIds(postIds: string[]): Promise<(BlogPost | null)[]> {
  const out: (BlogPost | null)[] = [];
  for (let i = 0; i < postIds.length; i += 50) {
    const chunk = postIds.slice(i, i + 50);
    const posts = await kv.mget<(BlogPost | null)[]>(...chunk.map((id) => `blog:post:${id}`));
    out.push(...posts);
  }
  return out;
}

export const BLOG_POSTS_TAG = 'blog-posts';

export type BlogPostSummary = Omit<BlogPost, 'content'>;

/** Drop the cached post list and recap lookups. Call after any write to a post. */
export function revalidateBlogPosts(): void {
  try {
    revalidateTag(BLOG_POSTS_TAG, { expire: 0 });
  } catch (error) {
    console.error('Failed to revalidate blog posts cache:', error);
  }
}

async function readPublishedPosts(team?: string, type?: string): Promise<BlogPostSummary[]> {
  // blog:posts is a sorted set (zadd), so use zrange not smembers
  // Fetch all IDs in reverse score order (newest first)
  let key = 'blog:posts';
  if (team) key = `blog:posts:${team}`;
  if (type) key = `blog:posts:type:${type}`;

  const postIds = await kv.zrange<string[]>(key, 0, -1, { rev: true });
  if (!postIds || postIds.length === 0) return [];

  const posts: BlogPostSummary[] = [];

  for (const post of await getPostsByIds(postIds)) {
    if (!post || post.status !== 'published') continue;
    if (team && !key.includes(team) && post.team !== team) continue;
    if (type && !key.includes(type) && post.type !== type) continue;
    const { content: _content, ...summary } = post;
    void _content;
    posts.push(summary);
  }

  return posts;
}

/** Published posts for list views, newest first, without the markdown body.
 * Cached for 10 minutes and dropped by revalidateBlogPosts() on any post write. */
export const getPublishedPosts = unstable_cache(readPublishedPosts, ['blog-published-posts'], {
  tags: [BLOG_POSTS_TAG],
  revalidate: 600,
});

async function readGameRecapSlugs(team: string): Promise<Record<string, string>> {
  const postIds = (await kv.zrange<string[]>(`blog:posts:${team}`, 0, -1)) || [];
  const recaps: Record<string, string> = {};

  for (const post of await getPostsByIds(postIds)) {
    if (post && post.type === 'game-recap' && post.status === 'published' && post.gameId) {
      recaps[post.gameId] = post.slug;
    }
  }

  return recaps;
}

/** gameId -> slug for a team's published game recaps. Cached like the post list. */
export const getGameRecapSlugs = unstable_cache(readGameRecapSlugs, ['blog-game-recap-slugs'], {
  tags: [BLOG_POSTS_TAG],
  revalidate: 600,
});
