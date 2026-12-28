import { notFound } from "next/navigation";
import { getNamespaces, hasLocale } from "@/i18n";
import { I18nScope } from "@/i18n/client";
import { RoomHome } from "@/components/room/RoomHome";
import { PersonJsonLd } from "@/components/apps/notfound/JsonLd";

export const revalidate = 300;

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <>
      <PersonJsonLd lang={lang} />
      <I18nScope dict={getNamespaces(lang, "home")}>
        <RoomHome />
      </I18nScope>
    </>
  );
}
