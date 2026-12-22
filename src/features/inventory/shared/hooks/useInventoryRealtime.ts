import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { buildApiHubUrl } from '@/api/signalr';
import { setMobileHubConnected } from '@/api/realtimeStatus';
import { useAppSelector } from '@/app/hooks';
import { authService } from '@/features/auth/api/authApi';

export function useInventoryRealtime() {
  const queryClient = useQueryClient();
  const user = useAppSelector((s) => s.auth.user);
  const [active, setActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const userId = user?.id;
    const role = user?.role;
    const hubUrl = buildApiHubUrl('/api/hubs/restaurant-staff');
    if (role !== 'inventory' || !userId || !active || !hubUrl) return;

    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const invalidateAll = () => {
      if (disposed) return;
      void queryClient.invalidateQueries({
        queryKey: ['inventory-stock', userId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-receipts', userId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-receipt-ingredients', userId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['inventory-receipt-units', userId],
      });
    };

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: async () => (await authService.token()) ?? '',
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('InventoryUpdated', invalidateAll);
    connection.on('KitchenUpdated', invalidateAll);
    connection.on('MenuUpdated', invalidateAll);
    // These restaurant-wide events belong to waiter/cashier views. Inventory
    // changes arrive separately through InventoryUpdated.
    connection.on('WaiterUpdated', () => {});
    connection.on('CashierUpdated', () => {});
    connection.onreconnected(() => {
      if (!disposed) setMobileHubConnected('staff', true);
      invalidateAll();
    });

    const scheduleRetry = () => {
      if (disposed || typeof setTimeout !== 'function') return;
      if (typeof clearTimeout === 'function') clearTimeout(retryTimer);
      retryTimer = setTimeout(() => void start(), 5000);
    };

    const start = async () => {
      try {
        await connection.start();
        if (disposed) {
          void connection.stop().catch(() => {});
          return;
        }
        setMobileHubConnected('staff', true);
        invalidateAll();
      } catch {
        setMobileHubConnected('staff', false);
        scheduleRetry();
      }
    };

    if (typeof (connection as { onreconnecting?: (cb: () => void) => void }).onreconnecting === 'function') {
      connection.onreconnecting(() => {
        if (!disposed) setMobileHubConnected('staff', false);
      });
    }

    if (typeof (connection as { onclose?: (cb: () => void) => void }).onclose === 'function') {
      connection.onclose(() => {
        setMobileHubConnected('staff', false);
        scheduleRetry();
      });
    }
    void start();

    return () => {
      disposed = true;
      setMobileHubConnected('staff', false);
      if (typeof clearTimeout === 'function') clearTimeout(retryTimer);
      void connection.stop().catch(() => {});
    };
  }, [active, queryClient, user?.id, user?.role]);
}
