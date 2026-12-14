import { axiosClient } from '@/api/axiosClient';
import type { Envelope, PageResult } from '../../shared/types/api';

export type StaffCall = {
  serviceRequestId: string;
  tableSessionId: string;
  status: 'Requested' | 'Acknowledged' | 'Completed' | 'Cancelled';
  requestedAt: string;
  handledByRef: string | null;
  tables: { tableId: string; tableCode: string }[];
};

function unwrap<T>(data: Envelope<T>): T {
  if (!data.isSuccess) {
    throw new Error(data.message || 'Không thể xử lý yêu cầu gọi phục vụ.');
  }
  return data.result;
}

export const staffCallsApi = {
  async list(restaurantId: string, signal: AbortSignal) {
    const calls: StaffCall[] = [];
    for (let page = 1; ; page++) {
      const { data } = await axiosClient.get<Envelope<PageResult<StaffCall>>>(
        `/api/restaurants/${restaurantId}/staff-calls`,
        { signal, params: { page, pageSize: 100 } },
      );
      const result = unwrap(data);
      calls.push(...result.items);
      if (!result.items.length || calls.length >= result.totalCount) {
        return calls;
      }
    }
  },

  async update(call: StaffCall, action: 'acknowledge' | 'complete') {
    const { data } = await axiosClient.post<Envelope<StaffCall>>(
      `/api/table-sessions/${call.tableSessionId}/staff-calls/${call.serviceRequestId}/${action}`,
    );
    return unwrap(data);
  },
};
