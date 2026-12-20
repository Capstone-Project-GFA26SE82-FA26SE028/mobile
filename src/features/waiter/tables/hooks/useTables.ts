import { useMutation, useQuery } from '@tanstack/react-query';
import { tablesApi } from '../api/tablesApi';
import { mobilePollInterval } from '@/api/realtimeStatus';
import {
  useRefreshWaiterData,
  useWaiterScope,
} from '../../shared/hooks/useWaiterScope';

export function useServiceTables(enabled = true) {
  const scope = useWaiterScope();
  return useQuery({
    queryKey: [...scope, 'tables'],
    queryFn: ({ signal }) => tablesApi.tables(signal),
    enabled,
    refetchInterval: () => mobilePollInterval('staff', 60000),
    retry: 1,
  });
}

export function useOpenTable() {
  const refresh = useRefreshWaiterData();
  return useMutation({
    mutationFn: tablesApi.openTable,
    onSuccess: refresh,
  });
}

export function useCloseEmptySession() {
  const refresh = useRefreshWaiterData();
  return useMutation({
    mutationFn: tablesApi.closeEmptySession,
    onSuccess: refresh,
  });
}
