import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '@/app/hooks';
import { authError } from '@/features/auth/api/authApi';
import { QueryStatus } from '../../shared/components/QueryStatus';
import { Badge, Button, Card, Empty, Notice, Title } from '../../shared/components/UI';
import { useWaiterScope } from '../../shared/hooks/useWaiterScope';
import { useServiceTables } from '../../tables/hooks/useTables';
import { staffCallsApi, type StaffCall } from '../api/staffCallsApi';
import { mobilePollInterval } from '@/api/realtimeStatus';

export function StaffCallsSection() {
  const tables = useServiceTables();
  const waiterId = useAppSelector((s) => s.waiter.waiter?.id);
  const restaurants = [...new Set(tables.data?.map((table) => table.restaurantId))].sort();
  const scope = useWaiterScope();
  const queryClient = useQueryClient();
  const queryPrefix = [...scope, 'staff-calls'] as const;
  const query = useQuery({
    queryKey: [...queryPrefix, restaurants],
    queryFn: async ({ signal }) => {
      const results = await Promise.all(
        restaurants.map((id) => staffCallsApi.list(id, signal)),
      );
      return results.flat().sort((a, b) => Date.parse(a.requestedAt) - Date.parse(b.requestedAt));
    },
    enabled: restaurants.length > 0,
    refetchInterval: () => mobilePollInterval('staff', 60000),
    retry: false,
  });
  const update = useMutation({
    mutationFn: ({ call, action }: {
      call: StaffCall;
      action: 'acknowledge' | 'complete';
    }) => staffCallsApi.update(call, action),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryPrefix }),
    retry: false,
  });

  return (
    <>
      <Title title="Gọi phục vụ" />
      {restaurants.length > 0 && <QueryStatus query={query} />}
      {((tables.isSuccess && !restaurants.length) ||
        (query.isSuccess && !query.data.length)) && (
        <Empty text="Chưa có yêu cầu gọi phục vụ." />
      )}
      {update.isError && <Notice text={authError(update.error)} />}
      {query.data?.map((call) => {
        const pending = call.status === 'Requested';
        const canComplete = call.status === 'Acknowledged' && call.handledByRef === waiterId;
        return (
          <Card key={call.serviceRequestId}>
            <Title
              title={call.tables.length ? `Bàn ${call.tables.map((table) => table.tableCode).join(', ')}` : 'Yêu cầu gọi phục vụ'}
              subtitle={new Date(call.requestedAt).toLocaleString('vi-VN', {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            />
            <Badge
              text={pending ? 'Chờ tiếp nhận' : 'Đã tiếp nhận'}
              tone={pending ? 'amber' : 'green'}
            />
            {(pending || canComplete) && (
              <Button
                title={pending ? 'Tiếp nhận' : 'Hoàn thành'}
                disabled={update.isPending}
                onPress={() => update.mutate({ call, action: pending ? 'acknowledge' : 'complete' })}
              />
            )}
          </Card>
        );
      })}
    </>
  );
}
