import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getInsights, getWeekdayHour } from "@/lib/server/analytics";

export const Route = createFileRoute("/_app/insights")({ component: InsightsPage });

function InsightsPage() {
  const insights = useQuery({ queryKey: ["insights"], queryFn: () => getInsights() });
  const time = useQuery({ queryKey: ["weekday-hour"], queryFn: () => getWeekdayHour() });
  return (
    <div>
      <PageHeader
        eyebrow="Patterns"
        title="Insights"
        description="Every statement is computed from synchronized Gmail data. Nothing is fabricated."
      />
      <div className="mb-5 grid gap-3 md:grid-cols-2">
        {(insights.data ?? []).map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <CardTitle>{item.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">{item.body}</CardContent>
          </Card>
        ))}
        {(insights.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Insights appear after the mailbox has been synchronized.</p>
        ) : null}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Emails by weekday</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={time.data?.weekdays ?? []}>
                <XAxis dataKey="weekday" tick={{ fontSize: 11, fill: "var(--mp-fg-subtle)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--mp-fg-subtle)" }} width={28} />
                <RTooltip />
                <Bar dataKey="count" fill="var(--mp-chart-in)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Emails by hour</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={time.data?.hours ?? []}>
                <XAxis dataKey="hour" tick={{ fontSize: 11, fill: "var(--mp-fg-subtle)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--mp-fg-subtle)" }} width={28} />
                <Bar dataKey="count" fill="var(--mp-chart-out)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
