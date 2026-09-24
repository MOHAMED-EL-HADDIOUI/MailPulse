export function MailPulseMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M7 12.2h18v10.2a1.4 1.4 0 0 1-1.4 1.4H8.4A1.4 1.4 0 0 1 7 22.4V12.2z"
        fill="none"
        className="stroke-primary-foreground"
        strokeWidth="1.7"
      />
      <path
        d="M7.5 12.4 16 18.4l8.5-6"
        fill="none"
        className="stroke-primary-foreground"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 8.4h4l1.4 2.5 1.7-4.2 1.5 3.1H22"
        fill="none"
        className="stroke-primary-foreground"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
