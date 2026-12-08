import type { AxiosInstance } from 'axios';
import type { Order } from '../types/orderTypes';
import { createWaiterTransport } from './waiterTransport';

export function createSessionOrdersApi(client: Pick<AxiosInstance, 'get' | 'post'>) {
  const { get, post } = createWaiterTransport(client);
  return {
    async orders(sessionId: string, signal?: AbortSignal): Promise<Order[]> {
      const rows: Order[] = [];
      for (let page = 1; ; page++) {
        const result = await get<Order[]>(
          `/api/table-sessions/${sessionId}/orders`,
          signal,
          { page, pageSize: 100 },
        );
        rows.push(...result);
        if (result.length < 100) return rows;
      }
    },
    cancelItem: (sessionId: string, orderItemId: string, quantity: number, reason: string, key: string) =>
      post<{ status: string }>(
        `/api/table-sessions/${sessionId}/cancellation-requests/staff`,
        { orderItemId, quantity, reason },
        key,
      ),
  };
}
