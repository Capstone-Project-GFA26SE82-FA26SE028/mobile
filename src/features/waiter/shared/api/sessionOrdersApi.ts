import type { AxiosInstance } from 'axios';
import type { Order } from '../types/orderTypes';
import { createWaiterTransport } from './waiterTransport';

export type CancellationRequestItem = {
  cancellationRequestId: string;
  tableSessionId: string;
  orderId: string;
  orderNumber: string;
  orderItemId: string;
  itemName: string;
  quantity: number;
  reason: string;
  source: string;
  status: string;
  requestedAt: string;
  decidedAt: string | null;
  decisionReason: string | null;
};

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
    cancellationRequests: async (
      sessionId: string,
      status = 'Pending',
      signal?: AbortSignal,
    ): Promise<CancellationRequestItem[]> => {
      const result = await get<{ items: CancellationRequestItem[] }>(
        `/api/table-sessions/${sessionId}/cancellation-requests`,
        signal,
        { status, page: 1, pageSize: 100 },
      );
      return result.items ?? [];
    },
    approveCancellation: (sessionId: string, id: string) =>
      post<CancellationRequestItem>(
        `/api/table-sessions/${sessionId}/cancellation-requests/${id}/approve`,
        {},
      ),
    rejectCancellation: (sessionId: string, id: string, reason: string) =>
      post<CancellationRequestItem>(
        `/api/table-sessions/${sessionId}/cancellation-requests/${id}/reject`,
        { reason },
      ),
    cancelItem: (sessionId: string, orderItemId: string, quantity: number, reason: string, key: string) =>
      post<{ status: string }>(
        `/api/table-sessions/${sessionId}/cancellation-requests/staff`,
        { orderItemId, quantity, reason },
        key,
      ),
    returnItem: (sessionId: string, orderItemId: string, quantity: number, reason: string, key: string) =>
      post<{ status: string }>(
        `/api/table-sessions/${sessionId}/cancellation-requests/staff-return`,
        { orderItemId, quantity, reason },
        key,
      ),
  };
}
