import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { buildApiHubUrl } from '@/api/signalr';
import { setMobileHubConnected } from '@/api/realtimeStatus';
import { useAppSelector } from '@/app/hooks';
import { authService } from '@/features/auth/api/authApi';

type WaiterRealtimePayload = {
  scope?: string;
};

type KitchenRealtimePayload = {
  action?: string;
};

const MENU_SUBKEYS = ['menu', 'menu-item'] as const;

const SCOPE_SUBKEYS: Record<string, readonly string[]> = {
  tables: ['tables', 'orders', 'cancellation-requests'],
  orders: ['orders', 'order', 'tables', 'cancellation-requests'],
  'service-requests': ['staff-calls', 'cash-collection', 'tables'],
  'cash-collection': ['cash-collection', 'tables'],
  reservations: [
    'reservations',
    'reservation',
    'reservation-availability',
    'tables',
  ],
};

export function useWaiterRealtime() {
  const queryClient = useQueryClient();
  const enabled = useAppSelector(
    (s) => s.waiter.authMode === 'api' && s.waiter.signedIn,
  );
  const userId = useAppSelector((s) => s.waiter.waiter?.id);
  const [active, setActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const hubUrl = buildApiHubUrl('/api/hubs/restaurant-staff');
    if (!enabled || !userId || !active || !hubUrl) return;

    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const scopePrefix = ['waiter-api', userId] as const;

    const invalidateAll = () => {
      if (disposed) return;
      void queryClient.invalidateQueries({ queryKey: scopePrefix });
    };

    const invalidateSubkeys = (subkeys: readonly string[]) => {
      if (disposed) return;
      subkeys.forEach((subkey) => {
        void queryClient.invalidateQueries({
          queryKey: [...scopePrefix, subkey],
        });
      });
    };

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: async () => (await authService.token()) ?? '',
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('WaiterUpdated', (payload?: WaiterRealtimePayload) => {
      const subkeys = payload?.scope ? SCOPE_SUBKEYS[payload.scope] : undefined;
      if (subkeys) {
        invalidateSubkeys(subkeys);
        return;
      }
      invalidateAll();
    });

    connection.on('KitchenUpdated', (payload?: KitchenRealtimePayload) => {
      invalidateSubkeys(SCOPE_SUBKEYS.orders);
      if (payload?.action === 'item_availability') {
        invalidateSubkeys(MENU_SUBKEYS);
      }
    });

    connection.on('MenuUpdated', () => {
      invalidateSubkeys([...MENU_SUBKEYS, 'orders', 'order']);
    });

    // Stock changes are broadcast to all staff in the restaurant.
    connection.on('InventoryUpdated', () => {
      invalidateSubkeys([...MENU_SUBKEYS, 'orders', 'order']);
    });

    // Checkout and payment changes affect the waiter's table and collection views.
    connection.on('CashierUpdated', () => {
      invalidateSubkeys(['tables', 'orders', 'order', 'cash-collection']);
    });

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
  }, [active, enabled, queryClient, userId]);
}
