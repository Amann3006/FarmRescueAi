import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, extractErrorMessage } from "@/services/api";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Select } from "@/components/ui/Input";
import { ErrorState, LoadingState } from "@/components/ui/States";
import type { User } from "@/types";

export function AdminUsersPage() {
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-users", roleFilter],
    queryFn: async () =>
      (
        await api.get<User[]>("/dashboard/admin/users/", {
          params: roleFilter ? { role: roleFilter } : {},
        })
      ).data,
  });

  const toggleSuspendMutation = useMutation({
    mutationFn: async (u: User) =>
      api.patch("/dashboard/admin/users/", {
        user_id: u.id,
        is_suspended: !u.is_suspended,
        suspension_reason: !u.is_suspended
          ? "Suspended by platform administrator during review"
          : "",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("User account status updated.");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <AppShell
      title="User Management"
      subtitle="Review farmer and buyer accounts and suspend suspicious activity"
      actions={
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 w-40"
        >
          <option value="">All Roles</option>
          <option value="farmer">Farmers</option>
          <option value="buyer">Buyers</option>
          <option value="admin">Admins</option>
        </Select>
      }
    >
      {isLoading ? (
        <LoadingState message="Loading platform users..." />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="space-y-3">
          {(data || []).map((u) => (
            <Card key={u.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-brand-text">
                      {u.full_name}
                    </span>
                    <Badge variant="default">{u.role.toUpperCase()}</Badge>
                    {u.is_suspended ? (
                      <Badge variant="danger">Suspended</Badge>
                    ) : (
                      <Badge variant="green">Active</Badge>
                    )}
                  </div>
                  <p className="text-xs text-brand-muted">
                    {u.email} • {u.phone || "No phone"}
                    {u.buyer_profile
                      ? ` • ${u.buyer_profile.business_name} (${u.buyer_profile.city})`
                      : u.farmer_profile
                      ? ` • ${u.farmer_profile.district}, ${u.farmer_profile.state}`
                      : ""}
                  </p>
                </div>

                {u.role !== "admin" && (
                  <Button
                    size="sm"
                    variant={u.is_suspended ? "outline" : "danger"}
                    isLoading={toggleSuspendMutation.isPending}
                    onClick={() => toggleSuspendMutation.mutate(u)}
                  >
                    {u.is_suspended ? "Reinstate Account" : "Suspend Account"}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
