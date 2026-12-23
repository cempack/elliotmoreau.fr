import { notFound } from "next/navigation";
import { getNamespaces, hasLocale } from "@/i18n";
import { I18nScope } from "@/i18n/client";
import { appMetadata } from "@/i18n/metadata";
import { TerminalApp } from "@/components/apps/terminal/TerminalApp";

export const revalidate = 300;

export function generateMetadata({ params }: PageProps<"/[lang]/terminal">) {
  return appMetadata(params, "terminal", "/terminal");
}

export default async function TerminalPage({ params }: PageProps<"/[lang]/terminal">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <I18nScope dict={getNamespaces(lang, "terminal")}>
      <TerminalApp />
    </I18nScope>
  );
}
