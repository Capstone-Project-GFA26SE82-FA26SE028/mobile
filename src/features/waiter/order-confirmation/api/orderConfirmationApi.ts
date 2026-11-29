import type { AxiosInstance } from 'axios';
import type { Order, OrderToConfirm } from '../types/types';

type ApiResponse<T> = { isSuccess: boolean; message: string; result: T };

export function createOrderConfirmationApi(client: Pick<AxiosInstance, 'get' | 'post'>) {
  async function get<T>(url: string, signal?: AbortSignal, params?: object) {
    const { data } = await client.get<ApiResponse<T>>(url, { signal, params });
    if (!data.isSuccess) throw new Error(data.message || 'Không thể tải dữ liệu.');
    return data.result;
  }

  async function post<T>(url: string, body: object, key?: string) {
    const { data } = await client.post<ApiResponse<T>>(url, body, {
      headers: key ? { 'Idempotency-Key': key } : undefined,
    });
    if (!data.isSuccess) throw new Error(data.message || 'Không thể thực hiện thao tác.');
    return data.result;
  }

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
    order: (sessionId: string, id: string, signal?: AbortSignal) =>
      get<Order>(`/api/table-sessions/${sessionId}/orders/${id}`, signal),
    confirmOrder: (order: OrderToConfirm) =>
      post<Order>(
        `/api/table-sessions/${order.tableSessionId}/orders/${order.orderId}/confirm`,
        { version: order.version },
      ),
  };
}
