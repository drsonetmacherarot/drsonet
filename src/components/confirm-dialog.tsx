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

export type ConfirmOptions = {
  title: string;
  /** Lines of the warning; each is its own paragraph. */
  description?: string | string[];
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for deletes. Default true. */
  destructive?: boolean;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/**
 * In-page replacement for window.confirm: resolves true when the user confirms. window.confirm
 * shows nothing in the Android app (its WebView has no WebChromeClient) and returns false there,
 * so every warning goes through this. Needs <ConfirmHost /> mounted once (in __root).
 */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...options, resolve };
    emit();
  });
}

function settle(ok: boolean) {
  const current = pending;
  pending = null;
  emit();
  current?.resolve(ok);
}

export function ConfirmHost() {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pending,
    () => null,
  );
  const lines = current?.description
    ? Array.isArray(current.description)
      ? current.description
      : [current.description]
    : [];
  return (
    <AlertDialog open={current !== null} onOpenChange={(open) => !open && settle(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{current?.title}</AlertDialogTitle>
          {lines.length > 0 && (
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                {lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => settle(false)}>
            {current?.cancelLabel ?? "না, বাতিল"}
          </AlertDialogCancel>
          <AlertDialogAction
            className={
              current?.destructive === false
                ? undefined
                : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            }
            onClick={() => settle(true)}
          >
            {current?.confirmLabel ?? "হ্যাঁ, নিশ্চিত"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
