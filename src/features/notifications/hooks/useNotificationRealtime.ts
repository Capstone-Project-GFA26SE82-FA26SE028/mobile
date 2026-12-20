import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { buildApiHubUrl } from '@/api/signalr';
import { setMobileHubConnected } from '@/api/realtimeStatus';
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
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const queryKey =
      role === 'waiter'
        ? (['waiter-api', userId, 'notifications'] as const)
        : (['inventory-notifications', userId] as const);

    const invalidate = () => {
      if (disposed) return;
      void queryClient.invalidateQueries({ queryKey });
    };

    const invalidateProfile = () => {
      if (disposed) return;
      void queryClient.invalidateQueries({ queryKey: ['staff-profile', userId] });
    };

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: async () => (await authService.token()) ?? '',
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('NotificationReceived', invalidate);
    connection.on('NotificationsUpdated', invalidate);
    connection.on('UserProfileUpdated', invalidateProfile);
    connection.onreconnected(() => {
      if (!disposed) setMobileHubConnected('notifications', true);
      invalidate();
      invalidateProfile();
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
        setMobileHubConnected('notifications', true);
        invalidate();
      } catch {
        setMobileHubConnected('notifications', false);
        scheduleRetry();
      }
    };

    if (typeof (connection as { onreconnecting?: (cb: () => void) => void }).onreconnecting === 'function') {
      connection.onreconnecting(() => {
        if (!disposed) setMobileHubConnected('notifications', false);
      });
    }

    if (typeof (connection as { onclose?: (cb: () => void) => void }).onclose === 'function') {
      connection.onclose(() => {
        setMobileHubConnected('notifications', false);
        scheduleRetry();
      });
    }
    void start();

    return () => {
      disposed = true;
      setMobileHubConnected('notifications', false);
      if (typeof clearTimeout === 'function') clearTimeout(retryTimer);
      void connection.stop().catch(() => {});
    };
  }, [active, queryClient, user?.id, user?.role]);
}
