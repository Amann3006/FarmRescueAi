import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/States";
import { formatDateTime } from "@/lib/utils";
import type { NotificationItem, PaginatedResponse } from "@/types";

export function NotificationsPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifications-list", page],
    queryFn: async () =>
      (
        await api.get<PaginatedResponse<NotificationItem>>("/notifications/", {
          params: { page },
        })
      ).data,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: number) => api.patch(`/notifications/${id}/read/`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications-list"] });
      qc.invalidateQueries({ queryKey: ["notifications-unread-count"] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () => api.post("/notifications/mark-all-read/"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications-list"] });
      qc.invalidateQueries({ queryKey: ["notifications-unread-count"] });
      toast.success("All notifications marked as read.");
    },
  });

  return (
    <AppShell
      title="Notifications"
      subtitle="Real-time alerts for bids, outbid events, buyer matches, and dispatch updates"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => markAllMutation.mutate()}
          isLoading={markAllMutation.isPending}
        >
          <CheckCheck className="h-4 w-4" />
          Mark all read
        </Button>
      }
    >
      {isLoading ? (
        <LoadingState message="Loading notifications..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.results?.length ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="No notifications yet"
          description="Alerts for bids, buyer matches, and delivery updates will appear here."
        />
      ) : (
        <div className="space-y-3">
          {data.results.map((item) => (
            <Card
              key={item.id}
              className={
                item.is_read
                  ? "opacity-80"
                  : "border-brand-forest/30 bg-brand-cream/40"
              }
            >
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!item.is_read && <Badge variant="lime">Unread</Badge>}
                    <h4 className="text-sm font-semibold text-brand-text">
                      {item.title}
                    </h4>
                  </div>
                  <p className="text-xs text-brand-muted">{item.message}</p>
                  <p className="text-[11px] text-brand-muted">
                    {formatDateTime(item.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {item.action_url && (
                    <Link to={item.action_url}>
                      <Button variant="outline" size="sm">
                        Open
                      </Button>
                    </Link>
                  )}
                  {!item.is_read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markReadMutation.mutate(item.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          <Pagination
            page={page}
            totalCount={data.count}
            onPageChange={setPage}
          />
        </div>
      )}
    </AppShell>
  );
}
