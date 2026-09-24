import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

const FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";

/**
 * Route errors can carry server internals (SQLSTATE messages, paths, driver
 * detail) — TanStack Start serializes thrown `Error.message` to the client.
 * Only render messages from error classes whose text is a deliberate,
 * user-safe contract; everything else gets the generic fallback.
 */
const SAFE_ERROR_NAMES = new Set(["UnauthorizedError", "CrossSiteRequestError"]);

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message && SAFE_ERROR_NAMES.has(error.name)) {
    return error.message;
  }
  if (error instanceof Error && error.message && error.message.startsWith("Campaign not found")) {
    return error.message;
  }
  if (error instanceof Error && error.message && error.message.startsWith("List not found")) {
    return error.message;
  }
  return FALLBACK_MESSAGE;
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  return (
    <main
      className={
        "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center " +
        "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      }
    >
      <span className="text-red-500" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400">
        {errorMessage(error)}
      </p>
    </main>
  );
}
