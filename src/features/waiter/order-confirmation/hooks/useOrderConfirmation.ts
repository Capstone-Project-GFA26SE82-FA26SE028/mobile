import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosClient } from '@/api/axiosClient';
import { mobilePollInterval } from '@/api/realtimeStatus';
import { useAppSelector } from '@/app/hooks';
import { createOrderConfirmationApi } from '../api/orderConfirmationApi';
import type { Order, OrderToConfirm } from '../types/types';

const orderConfirmationApi = createOrderConfirmationApi(axiosClient);

function useOrderQueryScope() {
  const userId = useAppSelector((state) => state.waiter.waiter?.id);
  return ['waiter-api', userId] as const;
}

function useRefreshOrders() {
  const client = useQueryClient();
  const scope = useOrderQueryScope();
  // Bàn và Lên món cũng cần cập nhật sau khi xác nhận hoặc hủy món.
  return () => {
    void client.invalidateQueries({ queryKey: scope });
  };
}

function useSessionOrders(sessionIds: string[]) {
  const scope = useOrderQueryScope();
  const ids = [...new Set(sessionIds)].sort();
  return useQuery({
    queryKey: [...scope, 'orders', ids],
    queryFn: async ({ signal }) =>
      (
        await Promise.all(ids.map((id) => orderConfirmationApi.orders(id, signal)))
      ).flat(),
    enabled: ids.length > 0,
    refetchInterval: () => mobilePollInterval('staff', 60000),
    retry: 1,
  });
}

export function useCancelItem(sessionId: string, orderItemId: string) {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (request: { quantity: number; reason: string; key: string }) =>
      orderConfirmationApi.cancelItem(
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

export function useCustomerOrders(sessionIds: string[], status: string) {
  const query = useSessionOrders(sessionIds);
  const orders = (query.data ?? []).filter(
    (order) => order.source === 'Guest' && order.status === status,
  );
  return { query, orders };
}

export function useOrderDetail(order: Order | null) {
  const scope = useOrderQueryScope();
  return useQuery({
    queryKey: [...scope, 'order', order?.orderId],
    queryFn: ({ signal }) =>
      orderConfirmationApi.order(order!.tableSessionId, order!.orderId, signal),
    enabled: !!order,
    staleTime: 0,
  });
}

export function useConfirmOrder() {
  const refresh = useRefreshOrders();
  return useMutation({
    mutationFn: (order: OrderToConfirm) => orderConfirmationApi.confirmOrder(order),
    onSettled: refresh,
    retry: false,
  });
}
