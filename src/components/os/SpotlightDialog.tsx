"use client";

import { useEffect } from "react";
import { useI18n } from "@/i18n/client";
import { CommandPalette, usePalette as useInner } from "@/components/ui/CommandPalette";
import { useSearchCards, useSearchFallback } from "./commands";
import { useSearchAnswers } from "./answers";

type Api = { open: () => void; close: () => void; isOpen: boolean };

function Bridge({ register, onState }: { register: (a: Api) => void; onState: (v: boolean) => void }) {
  const inner = useInner();
  useEffect(() => {
    register(inner);
  }, [inner, register]);
  useEffect(() => onState(inner.isOpen), [inner.isOpen, onState]);
  return null;
}

export default function SpotlightDialog(props: { register: (a: Api) => void; onState: (v: boolean) => void }) {
  const { t } = useI18n();
  return (
    <CommandPalette cards={useSearchCards()} words={t.shell.spotlight} fallback={useSearchFallback()} answers={useSearchAnswers()}>
      <Bridge {...props} />
    </CommandPalette>
  );
}
