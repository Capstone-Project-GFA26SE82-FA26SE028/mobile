import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { useAppSelector } from '@/app/hooks';
import { authService } from '@/features/auth/api/authApi';
import { buildApiHubUrl } from '@/api/signalr';
import { setMobileHubConnected } from '@/api/realtimeStatus';
import { kdsApi, kdsError, kdsReadPolicy, kdsPollInterval } from '../api/kdsApi';
import type { KdsCommand } from '../types';
export function useKitchenData() {
  const user = useAppSelector(s => s.auth.user);
  const client = useQueryClient();
  const key = ['kitchen-mobile', user?.id];
  const [stationId, setStationId] = useState('');
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [connected, setConnected] = useState(false);
  const options = { ...kdsReadPolicy, enabled: active && user?.role === 'kitchen', refetchInterval: kdsPollInterval(30000) };
  const stations = useQuery({ ...options, queryKey: [...key, 'stations'], queryFn: ({ signal }) => kdsApi.stations(signal) });
  const tasks = useQuery({ ...options, queryKey: [...key, 'tasks'], queryFn: ({ signal }) => kdsApi.allTasks(signal) });
  const items = useQuery({ ...options, queryKey: [...key, 'items'], queryFn: ({ signal }) => kdsApi.items(signal) });
  const summary = useQuery({ ...options, queryKey: [...key, 'summary', stationId], queryFn: ({ signal }) => kdsApi.summary(stationId, signal) });
  const batches = useQuery({ ...options, queryKey: [...key, 'batches', stationId], queryFn: ({ signal }) => kdsApi.batches(stationId, signal) });
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const url = buildApiHubUrl('/api/hubs/restaurant-staff');
    if (!active || !user || !url)
      return;
    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!disposed)
        void client.invalidateQueries({ queryKey: ['kitchen-mobile', user.id] });
    };
    const connection = new HubConnectionBuilder().withUrl(url, { accessTokenFactory: async () => await authService.token() ?? '' }).withAutomaticReconnect().configureLogging(LogLevel.Warning).build();
    connection.on('KitchenUpdated', (event: {
      action?: string;
    }) => {
      refresh();
      if (!disposed && ['order_created', 'order_confirmed', 'item_cancelled'].includes(event?.action ?? ''))
        setNotice(event.action === 'item_cancelled' ? 'Có món vừa được hủy.' : 'Có món mới cần chế biến.');
    });
    for (const name of ['MenuUpdated', 'InventoryUpdated', 'WaiterUpdated', 'CashierUpdated'])
      connection.on(name, refresh);
    const scheduleRetry = () => {
      if (disposed) return;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => void start(), 5000);
    };
    const start = async () => {
      try {
        await connection.start();
        if (disposed) {
          void connection.stop();
          return;
        }
        setConnected(true);
        setMobileHubConnected('kitchen', true);
        refresh();
      } catch {
        if (!disposed) {
          setConnected(false);
          setMobileHubConnected('kitchen', false);
          scheduleRetry();
        }
      }
    };
    connection.onreconnecting(() => {
      if (!disposed) {
        setConnected(false);
        setMobileHubConnected('kitchen', false);
      }
    });
    connection.onclose(() => {
      if (!disposed) {
        setConnected(false);
        setMobileHubConnected('kitchen', false);
        scheduleRetry();
      }
    });
    connection.onreconnected(() => {
      if (!disposed) {
        setConnected(true);
        setMobileHubConnected('kitchen', true);
        refresh();
      }
    });
    void start();
    return () => { disposed = true; clearTimeout(retryTimer); setConnected(false); setMobileHubConnected('kitchen', false); void connection.stop().catch (() => { }); };
  }, [active, user?.id, client]);
  const stationTasks = (tasks.data ?? []).filter(t => !stationId || t.kitchenStationId === stationId);
  const stationItems = (items.data ?? []).filter(i => !stationId || i.kitchenStationId === stationId || stationTasks.some(t => t.itemId === i.itemId));
  async function refresh() { await client.invalidateQueries({ queryKey: key }); }
  async function run(command: KdsCommand) {
    if (lock.current)
      return false;
    lock.current = true;
    setPending(true);
    setNotice('');
    try {
      if (command.type === 'transition' || command.type === 'priority') {
        const task = stationTasks.find(t => t.kitchenTaskId === command.id);
        if (!task?.version)
          throw new Error('Hãy tải lại món trước khi cập nhật.');
        await kdsApi.update(task, command.type === 'priority' ? 'priority' : 'status', command.type === 'priority' ? command.priority : command.status);
      }
      else if (command.type === 'availability') {
        const item = stationItems.find(i => i.itemId === command.id);
        if (!item?.version)
          throw new Error('Hãy tải lại thực đơn trước khi cập nhật.');
        await kdsApi.availability(item, command.availability);
      }
      else if (command.type === 'batch') {
        const result = await kdsApi.batch(command.action, command.taskIds);
        if (!result.affectedCount)
          throw new Error('Không có món phù hợp. Hãy tải lại dữ liệu.');
      }
      else if (command.type === 'remake')
        await kdsApi.remake(command.id, command.reason);
      else if (command.type === 'fire') {
        const result = await kdsApi.fire(command.tableSessionId, command.orderId, command.course);
        if (!result.activatedCount)
          throw new Error(result.message);
      }
      await client.cancelQueries({ queryKey: key });
      await refresh();
      setNotice('Đã cập nhật thành công.');
      return true;
    }
    catch (error) {
      setNotice(kdsError(error));
      await refresh();
      return false;
    }
    finally {
      lock.current = false;
      setPending(false);
    }
  }
  return {
    user, stationId, setStationId, stations: stations.data ?? [], tasks: stationTasks, items: stationItems, summary: summary.data, batches: batches.data ?? [], pending, notice, setNotice, run, refresh, connected,
    loading: stations.isLoading || tasks.isLoading || items.isLoading,
    refreshing: tasks.isRefetching,
    errors: [stations, tasks, items, summary, batches].filter(q => q.isError).map(q => kdsError(q.error)),
  };
}
