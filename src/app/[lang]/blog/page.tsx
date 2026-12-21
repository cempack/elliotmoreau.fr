import { getLatestPosts } from "@/lib/ghost";
import { notFound } from "next/navigation";
import { getNamespaces, hasLocale } from "@/i18n";
import { I18nScope } from "@/i18n/client";
import { appMetadata } from "@/i18n/metadata";
import { WritingApp } from "@/components/apps/writing/WritingApp";

export const revalidate = 300;

export function generateMetadata({ params }: PageProps<"/[lang]/blog">) {
  return appMetadata(params, "writing", "/blog");
}

export default async function WritingPage({ params }: PageProps<"/[lang]/blog">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const catalog = await getLatestPosts(100, true);
  return (
    <I18nScope dict={getNamespaces(lang, "writing")}>
      <WritingApp catalog={catalog} />
    </I18nScope>
  );
}
