import { useQuery } from "@tanstack/react-query";
import { useRefetchWhenConnectorReady } from "@/lib/app-data/use-connector-readiness";
import { getAccountStatus } from "@/lib/server/gmail";

export function useGmailAccount() {
  const query = useQuery({
    queryKey: ["gmail-status"],
    queryFn: () => getAccountStatus(),
    retry: false,
    refetchInterval: 60_000,
  });
  const waiting = query.data?.connector.kind === "pending";
  useRefetchWhenConnectorReady(Boolean(waiting), () => query.refetch());
  return query;
}
