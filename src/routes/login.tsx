import { createFileRoute, Link } from "@tanstack/react-router";
import { MailPulseMark } from "@/components/logo";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-6 text-foreground">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-8 shadow-[var(--shadow-soft)]">
        <MailPulseMark className="size-10" />
        <div>
          <h1 className="text-xl font-semibold tracking-tight">MailPulse</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Personal Gmail intelligence. Open this app from Grok so your Gmail connector
            and identity arrive automatically. There is no separate Google login here —
            mailbox access stays on the Grok Gmail connector.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Back to console
        </Link>
      </div>
    </main>
  );
}
