import { useMutation } from '@tanstack/react-query';
import { orderingApi } from '../api/orderingApi';
import type { Selection } from '../types/api';
import type { Order } from '../../shared/types/orderTypes';
import { useRefreshWaiterData } from '../../shared/hooks/useWaiterScope';

export function useOrderActions() {
  const refresh = useRefreshWaiterData();
  const create = useMutation({
    mutationFn: (request: {
      sessionId: string;
      tableId: string;
      items: Selection[];
      key: string;
    }) =>
      orderingApi.createOrder(
        request.sessionId,
        request.tableId,
        request.items,
        request.key,
      ),
    onSuccess: refresh,
    retry: false,
  });
  return { create };
}

export function useServeItem() {
  const refresh = useRefreshWaiterData();
  return useMutation({
    mutationFn: ({ order, orderItemId }: { order: Order; orderItemId: string }) =>
      orderingApi.serveItem(order, orderItemId),
    onSettled: refresh,
    retry: false,
  });
}
