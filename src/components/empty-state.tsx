import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  title,
  body,
  action,
  actionLabel,
  icon,
}: {
  title: string;
  body: string;
  action?: () => void;
  actionLabel?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-card/50 px-6 py-10">
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <div>
        <h2 className="text-base font-medium tracking-tight">{title}</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      </div>
      {action && actionLabel ? (
        <Button onClick={action}>{actionLabel}</Button>
      ) : null}
    </div>
  );
}
