import type { AxiosInstance } from 'axios';
import type { MenuItem, Selection } from '../types/api';
import type { Order } from '../../shared/types/orderTypes';
import { createWaiterTransport } from '../../shared/api/waiterTransport';

export function createOrderingService(
  client: Pick<AxiosInstance, 'get' | 'post'>,
) {
  const { get, post, pages } = createWaiterTransport(client);
  return {
    menu: (signal?: AbortSignal) => pages<MenuItem>('/api/menu', signal),
    menuItem: (id: string, signal?: AbortSignal) =>
      get<MenuItem>(`/api/menu/${id}`, signal),
    createOrder: (
      sessionId: string,
      tableId: string,
      items: Selection[],
      key: string,
    ) =>
      post<Order>(
        `/api/table-sessions/${sessionId}/orders`,
        { tableId, items },
        key,
      ),
    serveItem: (order: Order, orderItemId: string) =>
      post<Order>(
        `/api/table-sessions/${order.tableSessionId}/orders/${order.orderId}/items/${orderItemId}/serve`,
        { version: order.version },
      ),
  };
}
