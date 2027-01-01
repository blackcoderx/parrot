"use client";

import { useCallback, useState } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import type { StudyCard, Subject } from "@/types";
import { CardDeck } from "./CardDeck";
import styles from "./Study.module.css";

/** The flashcards page: every card from every document, and spaced-repetition study. */
export function FlashcardsLibrary({
  initialCards,
  subjects,
}: {
  initialCards: StudyCard[];
  subjects: Subject[];
}) {
  const { reload } = useShell();
  const [studying, setStudying] = useState(false);
  const onStudyingChange = useCallback(
    (on: boolean) => {
      setStudying(on);
      if (!on) reload(); // fewer cards are due now
    },
    [reload],
  );

  return (
    <>
      <PageHeader
        title="Flashcards"
        subtitle={
          studying
            ? undefined
            : "Cards from every document. Each one comes back just as you're likely to forget it."
        }
      />
      <div className={styles.page}>
        <CardDeck
          initialCards={initialCards}
          subjects={subjects}
          onStudyingChange={onStudyingChange}
        />
      </div>
    </>
  );
}
