import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { buildApiHubUrl } from '@/api/signalr';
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
    connection.onreconnected(invalidateAll);

    void connection
      .start()
      .then(() => {
        if (disposed) {
          void connection.stop().catch(() => {});
          return;
        }
        invalidateAll();
      })
      .catch(() => {});

    return () => {
      disposed = true;
      void connection.stop().catch(() => {});
    };
  }, [active, queryClient, user?.id, user?.role]);
}
