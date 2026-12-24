import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getDict, getNamespaces, hasLocale, localePath } from "@/i18n";
import { I18nScope } from "@/i18n/client";
import { SITE_URL } from "@/i18n/config";
import { OLD_BLOG, type FullPost } from "@/lib/posts";
import { getLatestPosts, getPost } from "@/server/blog";
import { cleanPostHtml, postText } from "@/lib/postHtml";
import { FIXTURE_POSTS, FIXTURE_POST_HTML } from "@/lib/fixtures";
import { Article } from "@/components/apps/writing/Article";
import { sampleAllowed } from "@/lib/deploy";
import { FEED } from "@/i18n/metadata";

export const revalidate = 3600;

/** sample posts stand in outside production when the posts can't be read */
const fixturesAllowed = sampleAllowed;

/** the post and its neighbours, or null (404); `sample` when it's stand-in text */
async function load(slug: string) {
  const post = getPost(slug);
  if (post) {
    const list = getLatestPosts(50) ?? [];
    return { post, list, sample: false };
  }
  // (no post at all: the shelf shows samples there)
  if (!fixturesAllowed() || (post === null && getLatestPosts(1)?.length)) return null;
  const fx = FIXTURE_POSTS.find((p) => p.slug === slug);
  return fx ? { post: { ...fx, html: FIXTURE_POST_HTML[fx.slug] } as FullPost, list: FIXTURE_POSTS, sample: true } : null;
}

export async function generateStaticParams() {
  // the newest posts are built ahead; older ones render on their first visit
  const posts = getLatestPosts(12) ?? [];
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/blog/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};
  const data = await load(slug);
  if (!data) return { title: getDict(lang).meta.pages.notFound, alternates: { canonical: null }, robots: { index: false } };
  const { post } = data;
  const t = getDict(lang).meta;
  const description = post.excerpt || postText(post.html);
  return {
    title: post.title,
    description,
    // the same text under both languages: search engines credit one address
    alternates: { canonical: localePath("en", `/blog/${post.slug}`), types: FEED },
    openGraph: {
      type: "article",
      siteName: t.siteName,
      title: post.title,
      description,
      url: localePath(lang, `/blog/${post.slug}`),
      publishedTime: post.published_at,
      ...(post.feature_image ? { images: [post.feature_image] } : {}),
    },
    twitter: { card: post.feature_image ? "summary_large_image" : "summary", title: post.title, description },
  };
}

export default async function PostPage({ params }: PageProps<"/[lang]/blog/[slug]">) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();
  const data = await load(slug);
  if (!data) notFound();
  const { post, list, sample } = data;
  // an address it had before
  if (post.slug !== slug) permanentRedirect(localePath(lang, `/blog/${post.slug}`));
  const i = list.findIndex((p) => p.slug === post.slug);
  const pick = (p?: (typeof list)[number]) => (p ? { slug: p.slug, title: p.title, tags: p.tags } : null);
  const { html, ...meta } = post;
  return (
    <I18nScope dict={getNamespaces(lang, "writing")}>
      <Article
        post={meta}
        html={cleanPostHtml(html, new URL(SITE_URL).origin, { blog: OLD_BLOG, has: (s) => list.some((p) => p.slug === s), path: (s) => localePath(lang, `/blog/${s}`) })}
        newer={i > 0 ? pick(list[i - 1]) : null}
        older={i >= 0 ? pick(list[i + 1]) : null}
        sample={sample}
      />
    </I18nScope>
  );
}
