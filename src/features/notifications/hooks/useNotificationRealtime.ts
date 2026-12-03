import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { buildApiHubUrl } from '@/api/signalr';
import { useAppSelector } from '@/app/hooks';
import { authService } from '@/features/auth/api/authApi';

export function useNotificationRealtime() {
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
    const hubUrl = buildApiHubUrl('/api/hubs/notifications');
    if (!userId || !role || !active || !hubUrl) return;

    let disposed = false;
    const queryKey =
      role === 'waiter'
        ? (['waiter-api', userId, 'notifications'] as const)
        : (['inventory-notifications', userId] as const);

    const invalidate = () => {
      if (disposed) return;
      void queryClient.invalidateQueries({ queryKey });
    };

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: async () => (await authService.token()) ?? '',
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('NotificationReceived', invalidate);
    connection.onreconnected(invalidate);

    void connection
      .start()
      .then(() => {
        if (disposed) {
          void connection.stop().catch(() => {});
          return;
        }
        invalidate();
      })
      .catch(() => {});

    return () => {
      disposed = true;
      void connection.stop().catch(() => {});
    };
  }, [active, queryClient, user?.id, user?.role]);
}
