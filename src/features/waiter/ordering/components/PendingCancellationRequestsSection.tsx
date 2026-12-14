import { useState } from 'react';
import { Text, View } from 'react-native';
import { authError } from '@/features/auth/api/authApi';
import type { CancellationRequestItem } from '../../shared/api/sessionOrdersApi';
import {
  Badge,
  Button,
  Card,
  Field,
  Notice,
  Sheet,
} from '../../shared/components/UI';
import { useDecideCancellationRequest } from '../../shared/hooks/useSessionOrders';

const REJECT_PRESETS = [
  'Món đã bắt đầu chế biến',
  'Bếp đã làm xong món',
  'Không thể hủy ở thời điểm này',
];

export function PendingCancellationRequestsSection({
  requests,
  resolveTableCode,
}: {
  requests: CancellationRequestItem[];
  resolveTableCode?: (tableSessionId: string) => string | undefined;
}) {
  const decide = useDecideCancellationRequest();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<CancellationRequestItem | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState(REJECT_PRESETS[0]);

  if (!requests.length) return null;

  return (
    <>
      {requests.map((req) => {
        const tableCode = resolveTableCode?.(req.tableSessionId);
        const busy = decide.isPending && activeId === req.cancellationRequestId;
        return (
          <Card key={req.cancellationRequestId}>
            <View className="flex-row items-start justify-between gap-2">
              <View className="min-w-0 flex-1">
                <Text className="text-[16px] font-[700] text-[#183B32]">
                  {req.quantity} × {req.itemName}
                </Text>
                <Text className="mt-0.5 text-xs text-[#667870]">
                  Đơn {req.orderNumber} ·{' '}
                  {new Date(req.requestedAt).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
              <Badge
                text={tableCode ? `Bàn ${tableCode} · Chờ duyệt hủy` : 'Chờ duyệt hủy'}
                tone="amber"
              />
            </View>
            <Notice text={`Lý do khách: ${req.reason}`} />
            {decide.isError && activeId === req.cancellationRequestId && (
              <Notice error text={authError(decide.error)} />
            )}
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Button
                  secondary
                  title="Từ chối"
                  disabled={decide.isPending}
                  onPress={() => {
                    decide.reset();
                    setActiveId(req.cancellationRequestId);
                    setRejectReason(REJECT_PRESETS[0]);
                    setRejecting(req);
                  }}
                />
              </View>
              <View className="flex-1">
                <Button
                  danger
                  title={busy ? 'Đang duyệt…' : 'Duyệt hủy'}
                  disabled={decide.isPending}
                  onPress={() => {
                    decide.reset();
                    setActiveId(req.cancellationRequestId);
                    decide.mutate({
                      action: 'approve',
                      sessionId: req.tableSessionId,
                      id: req.cancellationRequestId,
                    });
                  }}
                />
              </View>
            </View>
          </Card>
        );
      })}

      {rejecting && (
        <Sheet
          title="Từ chối yêu cầu hủy món"
          onClose={() => {
            if (!decide.isPending) setRejecting(null);
          }}
        >
          <Card>
            <Text className="text-[16px] font-[700] text-[#183B32]">
              {rejecting.quantity} × {rejecting.itemName}
            </Text>
            <Text className="text-xs text-[#667870]">
              Đơn {rejecting.orderNumber} · Lý do khách: {rejecting.reason}
            </Text>
          </Card>
          <View className="flex-row flex-wrap gap-2">
            {REJECT_PRESETS.map((preset) => (
              <Button
                key={preset}
                secondary={rejectReason !== preset}
                title={preset}
                disabled={decide.isPending}
                onPress={() => setRejectReason(preset)}
              />
            ))}
          </View>
          <Field
            label="Lý do từ chối *"
            placeholder="Nhập lý do gửi cho khách..."
            value={rejectReason}
            onChangeText={setRejectReason}
            editable={!decide.isPending}
            multiline
            maxLength={1000}
          />
          {decide.isError && <Notice error text={authError(decide.error)} />}
          <Button
            danger
            title={decide.isPending ? 'Đang xử lý…' : 'Xác nhận từ chối'}
            disabled={decide.isPending || !rejectReason.trim()}
            onPress={() => {
              if (decide.isPending) return;
              setActiveId(rejecting.cancellationRequestId);
              decide.mutate(
                {
                  action: 'reject',
                  sessionId: rejecting.tableSessionId,
                  id: rejecting.cancellationRequestId,
                  reason: rejectReason.trim(),
                },
                {
                  onSuccess: () => setRejecting(null),
                },
              );
            }}
          />
          <Button
            secondary
            title="Đóng"
            disabled={decide.isPending}
            onPress={() => setRejecting(null)}
          />
        </Sheet>
      )}
    </>
  );
}
