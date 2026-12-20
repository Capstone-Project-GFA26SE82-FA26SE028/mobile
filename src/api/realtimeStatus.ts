export type MobileRealtimeHubName = 'notifications' | 'staff' | 'kitchen';

const hubState: Record<MobileRealtimeHubName, boolean> = {
  notifications: false,
  staff: false,
  kitchen: false,
};

export function setMobileHubConnected(hub: MobileRealtimeHubName, connected: boolean) {
  hubState[hub] = connected;
}

export function isMobileHubConnected(hub: MobileRealtimeHubName) {
  return hubState[hub];
}

export function mobilePollInterval(hub: MobileRealtimeHubName, fallbackMs: number): number | false {
  return hubState[hub] ? false : fallbackMs;
}
