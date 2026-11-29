import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { randomUUID } from 'expo-crypto';
import { authError } from '@/features/auth/api/authApi';
import { Button, Field, Notice, Sheet, Stepper } from '../../shared/components/UI';
import { useCancelItem } from '../hooks/useOrderConfirmation';
import type { Order, OrderLine } from '../types/types';

export function ConfirmationCancelItemButton({ order, line }: { order: Order; line: OrderLine }) {
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  // Preserve the exact request on retry, including its idempotency key.
  const [attempt, setAttempt] = useState<{ quantity: number; reason: string; key: string } | null>(null);
  const cancel = useCancelItem(order.tableSessionId, line.orderItemId);
  const remaining = line.remainingQuantity ?? line.quantity - (line.cancelledQuantity ?? 0);
  const eligible = ['PendingConfirmation', 'Confirmed', 'Ready'].includes(order.status)
    && ['PendingConfirmation', 'Pending', 'Hold'].includes(line.status) && remaining > 0;
  if (!eligible && !open) return null;
  return (
    <>
      {eligible && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Hủy món ${line.nameSnapshot}`}
          className="h-[44px] w-[44px] items-center justify-center rounded-xl bg-[#FFF0ED] active:opacity-70"
          onPress={() => {
            cancel.reset();
            setAttempt(null);
            setQuantity(1);
            setReason('');
            setOpen(true);
          }}
        >
          <Ionicons name="trash-outline" size={18} color="#A93532" />
        </Pressable>
      )}
      {open && (
        <Sheet
          title={cancel.isSuccess ? 'Đã hủy món' : 'Hủy món'}
          onClose={() => {
            if (!cancel.isPending) setOpen(false);
          }}
        >
          <View className="rounded-xl bg-[#EDF5EF] p-3">
            <Text className="text-base font-bold text-[#183B32]">{line.nameSnapshot}</Text>
            {!cancel.isSuccess && (
              <Text className="mt-0.5 text-xs text-[#496357]">{remaining} phần còn lại</Text>
            )}
          </View>
          {cancel.isSuccess ? (
            <>
              <Notice text={`Đã hủy ${attempt?.quantity} phần.`} />
              <Button title="Hoàn tất" onPress={() => setOpen(false)} />
            </>
          ) : (
            <>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-semibold text-[#183B32]">Số phần muốn hủy</Text>
                  <Text className="mt-0.5 text-xs text-[#496357]">Chỉ hủy phần chưa chế biến.</Text>
                </View>
                <Stepper
                  value={quantity}
                  max={remaining}
                  onChange={(value) => {
                    if (!attempt) setQuantity(value);
                  }}
                />
              </View>
              <Field
                label="Lý do hủy *"
                placeholder="Ví dụ: Khách gọi nhầm món"
                value={reason}
                onChangeText={setReason}
                editable={!attempt}
                multiline
                maxLength={1000}
                style={{ minHeight: 64 }}
              />
              {!!cancel.error && <Notice error text={authError(cancel.error)} />}
              {!eligible && <Notice error text="Trạng thái món đã thay đổi. Đóng bảng để kiểm tra lại món." />}
              <View className="flex-row gap-2">
                <Button secondary title="Đóng" disabled={cancel.isPending} onPress={() => setOpen(false)} />
                <View className="flex-1">
                  <Button
                    danger
                    title={cancel.isPending ? 'Đang hủy…' : attempt ? 'Thử lại' : `Hủy ${quantity} phần`}
                    disabled={cancel.isPending || !eligible || !reason.trim() || quantity > remaining}
                    onPress={() => {
                      if (cancel.isPending) return;
                      const request = attempt ?? { quantity, reason: reason.trim(), key: randomUUID() };
                      setAttempt(request);
                      cancel.mutate(request);
                    }}
                  />
                </View>
              </View>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
