import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosClient } from '@/api/axiosClient';
import { mobilePollInterval } from '@/api/realtimeStatus';
import { createSessionOrdersApi } from '../api/sessionOrdersApi';
import { useRefreshWaiterData, useWaiterScope } from './useWaiterScope';

const sessionOrdersApi = createSessionOrdersApi(axiosClient);

export function useSessionOrders(sessionIds: string[]) {
  const scope = useWaiterScope();
  const ids = [...new Set(sessionIds)].sort();
  return useQuery({
    queryKey: [...scope, 'orders', ids],
    queryFn: async ({ signal }) =>
      (
        await Promise.all(ids.map((id) => sessionOrdersApi.orders(id, signal)))
      ).flat(),
    enabled: ids.length > 0,
    refetchInterval: () => mobilePollInterval('staff', 60000),
    retry: 1,
  });
}

export function useCancelItem(sessionId: string, orderItemId: string) {
  const refresh = useRefreshWaiterData();
  return useMutation({
    mutationFn: (request: { quantity: number; reason: string; key: string }) =>
      sessionOrdersApi.cancelItem(
        sessionId,
        orderItemId,
        request.quantity,
        request.reason,
        request.key,
      ),
    onSettled: refresh,
    retry: false,
  });
}

export function useReturnItem(sessionId: string, orderItemId: string) {
  const refresh = useRefreshWaiterData();
  return useMutation({
    mutationFn: (request: { quantity: number; reason: string; key: string }) =>
      sessionOrdersApi.returnItem(
        sessionId,
        orderItemId,
        request.quantity,
        request.reason,
        request.key,
      ),
    onSettled: refresh,
    retry: false,
  });
}

export function usePendingCancellationRequests(sessionIds: string[]) {
  const scope = useWaiterScope();
  const ids = [...new Set(sessionIds)].sort();
  return useQuery({
    queryKey: [...scope, 'cancellation-requests', ids],
    queryFn: async ({ signal }) =>
      (
        await Promise.all(
          ids.map((id) =>
            sessionOrdersApi.cancellationRequests(id, 'Pending', signal),
          ),
        )
      )
        .flat()
        .sort(
          (a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt),
        ),
    enabled: ids.length > 0,
    refetchInterval: () => mobilePollInterval('staff', 30000),
    retry: 1,
  });
}

export function useDecideCancellationRequest() {
  const refresh = useRefreshWaiterData();
  return useMutation({
    mutationFn: (
      request:
        | { action: 'approve'; sessionId: string; id: string }
        | { action: 'reject'; sessionId: string; id: string; reason: string },
    ) =>
      request.action === 'approve'
        ? sessionOrdersApi.approveCancellation(request.sessionId, request.id)
        : sessionOrdersApi.rejectCancellation(
            request.sessionId,
            request.id,
            request.reason,
          ),
    onSettled: refresh,
    retry: false,
  });
}
