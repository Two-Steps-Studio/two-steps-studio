"use client";

import { useSyncExternalStore } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-translation";

// The site's own window.confirm(): `if (!(await askConfirm({...}))) return;`.
// For a question asked from a handler. A button that always asks first can
// keep its own <AlertDialog>.

interface Question {
  title: string;
  description?: string;
  /** The button that says yes: name the action ("Usuń"), not "OK". */
  action: string;
  /** Says no; "Anuluj" when left out. */
  cancel?: string;
  destructive?: boolean;
}

type Asked = Question & { answer: (yes: boolean) => void };

let asked: Asked | null = null;
const listeners = new Set<() => void>();

function show(next: Asked | null) {
  asked = next;
  listeners.forEach((listener) => listener());
}

export function askConfirm(question: Question): Promise<boolean> {
  asked?.answer(false);
  return new Promise((resolve) => {
    const mine: Asked = {
      ...question,
      answer: (yes) => {
        if (asked === mine) show(null);
        resolve(yes);
      },
    };
    show(mine);
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Shows the questions. Mounted once, in Providers. */
export function ConfirmHost() {
  const { t } = useLanguage();
  const question = useSyncExternalStore(subscribe, () => asked, () => null);
  if (!question) return null;
  return (
    <AlertDialog open onOpenChange={(open) => !open && question.answer(false)}>
      <AlertDialogContent className="rounded-[var(--radius-card)] sm:max-w-md" {...(!question.description && { "aria-describedby": undefined })}>
        <AlertDialogHeader>
          <AlertDialogTitle>{question.title}</AlertDialogTitle>
          {question.description && <AlertDialogDescription>{question.description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{question.cancel ?? t.nativeUi.cancel}</AlertDialogCancel>
          <AlertDialogAction
            className={question.destructive ? buttonVariants({ variant: "destructive" }) : undefined}
            onClick={() => question.answer(true)}
          >
            {question.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
