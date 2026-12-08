import { Slot } from 'expo-router';
import { RoleGate } from '@/features/auth/components/RoleGate';
export default function KitchenRoute() {
  return <RoleGate role="kitchen">
    <Slot />
  </RoleGate>;
}
