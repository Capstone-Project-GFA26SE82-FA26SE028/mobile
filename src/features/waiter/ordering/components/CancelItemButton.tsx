import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { randomUUID } from 'expo-crypto';
import { authError } from '@/features/auth/api/authApi';
import { Button, Card, Field, Notice, Sheet, Stepper } from '../../shared/components/UI';
import { useCancelItem, useReturnItem } from '../../shared/hooks/useSessionOrders';
import type { Order, OrderLine } from '../../shared/types/orderTypes';

export function CancelItemButton({ order, line }: { order: Order; line: OrderLine }) {
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');
  // Preserve the exact request on retry, including its idempotency key.
  const [attempt, setAttempt] = useState<{ quantity: number; reason: string; key: string; mode: 'cancel' | 'return' } | null>(null);
  const cancel = useCancelItem(order.tableSessionId, line.orderItemId);
  const returnItem = useReturnItem(order.tableSessionId, line.orderItemId);
  const remaining = line.remainingQuantity ?? line.quantity - (line.cancelledQuantity ?? 0);
  const cancelEligible = ['PendingConfirmation', 'Confirmed', 'Ready'].includes(order.status)
    && ['PendingConfirmation', 'Pending', 'Hold'].includes(line.status) && remaining > 0;
  const returnEligible = !cancelEligible
    && ['Confirmed', 'Ready', 'Served'].includes(order.status)
    && line.status !== 'Cancelled'
    && remaining > 0;
  const eligible = cancelEligible || returnEligible;
  const isReturnMode = attempt ? attempt.mode === 'return' : returnEligible;
  const activeMutation = isReturnMode ? returnItem : cancel;

  if (!eligible && !open) return null;
  return (
    <>
      {eligible && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={returnEligible ? `Trả món ${line.nameSnapshot}` : `Hủy món ${line.nameSnapshot}`}
          className={`h-[44px] w-[44px] items-center justify-center rounded-xl active:opacity-70 ${
            returnEligible ? 'bg-[#FFF5E6]' : 'bg-[#FFF0ED]'
          }`}
          onPress={() => {
            cancel.reset();
            returnItem.reset();
            setAttempt(null);
            setQuantity(1);
            setReason(returnEligible ? 'Khách trả lại món / nước chưa dùng' : '');
            setOpen(true);
          }}
        >
          <Ionicons
            name={returnEligible ? 'arrow-undo-outline' : 'trash-outline'}
            size={18}
            color={returnEligible ? '#B45309' : '#A93532'}
          />
        </Pressable>
      )}
      {open && (
        <Sheet
          title={
            activeMutation.isSuccess
              ? (isReturnMode ? 'Đã trả món' : 'Đã hủy món')
              : (isReturnMode ? 'Trả lại món / nước' : 'Hủy món đã gọi')
          }
          onClose={() => { if (!activeMutation.isPending) setOpen(false); }}
        >
          <Card>
            <Text className="text-[17px] font-[700] text-[#183B32]">{line.nameSnapshot}</Text>
            <Text className="text-[12px] leading-[19px] text-[#7C8983]">Đơn {order.orderNumber} · {remaining} phần còn lại</Text>
          </Card>
          {activeMutation.isSuccess ? (
            <>
              <Notice
                text={`${isReturnMode ? 'Đã trả lại' : 'Đã hủy'} ${attempt?.quantity} phần ${line.nameSnapshot}. Danh sách món và tổng tiền sẽ được cập nhật.`}
              />
              <Button title="Hoàn tất" onPress={() => setOpen(false)} />
            </>
          ) : (
            <>
              <Notice
                text={
                  isReturnMode
                    ? 'Ghi nhận trả lại món hoặc đồ uống chưa dùng trước khi thu tiền. Không áp dụng nếu bàn đã chốt thanh toán.'
                    : 'Chỉ có thể hủy phần chưa chế biến. Hệ thống sẽ kiểm tra lại trạng thái món khi xác nhận.'
                }
              />
              <Text className="text-[14px] font-[600] text-[#183B32]">
                {isReturnMode ? 'Số lượng trả lại' : 'Số lượng muốn hủy'}
              </Text>
              <Stepper value={quantity} max={remaining} onChange={(value) => { if (!attempt) setQuantity(value); }} />
              <Field
                label={isReturnMode ? 'Lý do trả món *' : 'Lý do hủy món *'}
                placeholder={isReturnMode ? 'Ví dụ: Trả nước chưa khui…' : 'Ví dụ: Khách gọi nhầm món…'}
                value={reason}
                onChangeText={setReason}
                editable={!attempt}
                multiline
                maxLength={1000}
              />
              {!!activeMutation.error && <Notice error text={authError(activeMutation.error)} />}
              {!eligible && <Notice error text="Trạng thái món đã thay đổi. Đóng bảng để kiểm tra lại món." />}
              <Button
                danger={!isReturnMode}
                icon={isReturnMode ? 'arrow-undo-outline' : 'trash-outline'}
                title={
                  activeMutation.isPending
                    ? (isReturnMode ? 'Đang trả món…' : 'Đang hủy món…')
                    : attempt
                      ? (isReturnMode ? 'Thử lại trả món' : 'Thử lại yêu cầu hủy')
                      : `${isReturnMode ? 'Xác nhận trả' : 'Xác nhận hủy'} ${quantity} phần`
                }
                disabled={activeMutation.isPending || !eligible || !reason.trim() || quantity > remaining}
                onPress={() => {
                  if (activeMutation.isPending) return;
                  const request = attempt ?? {
                    quantity,
                    reason: reason.trim(),
                    key: randomUUID(),
                    mode: returnEligible ? ('return' as const) : ('cancel' as const),
                  };
                  setAttempt(request);
                  if (request.mode === 'return') returnItem.mutate(request);
                  else cancel.mutate(request);
                }}
              />
              <Button secondary title="Đóng" disabled={activeMutation.isPending} onPress={() => setOpen(false)} />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
