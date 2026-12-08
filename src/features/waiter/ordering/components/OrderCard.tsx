import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Badge, Card, Notice } from '../../shared/components/UI';
import { money } from '../../shared/utils/rules';
import type { Order } from '../../shared/types/orderTypes';
import { CancelItemButton } from './CancelItemButton';

const statuses: Record<string, string> = {
  PendingConfirmation: 'Chờ xác nhận',
  Confirmed: 'Đã xác nhận',
  Pending: 'Chờ chế biến',
  Cooking: 'Đang chế biến',
  Ready: 'Sẵn sàng',
  Served: 'Đã phục vụ',
  Cancelled: 'Đã hủy',
};
export function OrderCard({
  order,
  tableCode,
  children,
  allowCancellation = false,
}: {
  order: Order;
  tableCode?: string;
  children?: ReactNode;
  allowCancellation?: boolean;
}) {
  return (
    <Card>
      <View className="gap-1">
        <View className="flex-row items-center justify-between gap-3">
          <Text
            className="flex-1 text-base font-bold text-[#183B32]"
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {order.orderNumber}
          </Text>
          {!!tableCode && <Badge text={`Bàn ${tableCode}`} tone="green" />}
        </View>
        <Text className="text-xs text-[#667870]">
          {statuses[order.status] || order.status} · {new Date(order.createdAt).toLocaleString('vi-VN')}
        </Text>
      </View>
      {order.items.map((line) => (
        <View key={line.orderItemId} className="gap-[5px] border-t border-[#E8EFEA] pt-3">
          <View className="flex-row items-center justify-between gap-[10px]">
            <Text
              className="text-[14px] leading-[21px] text-[#183B32] font-[700]"
              style={{ flex: 1 }}
            >
              {line.remainingQuantity ?? line.quantity} × {line.nameSnapshot}
            </Text>
            <Text className="text-[#12664C] text-[13px] font-[600]">
              {money(line.lineTotal)}
            </Text>
          </View>
          {line.options.map((option) => (
            <Text
              key={option.optionId}
              className="text-[11px] leading-[16px] text-[#7C8983]"
            >
              {option.quantity} × {option.name}
            </Text>
          ))}
          {!!line.note && <Notice text={`Ghi chú: ${line.note}`} />}
          {!!line.cancelledQuantity && (
            <Text className="text-[11px] leading-[16px] text-[#7C8983]">Đã hủy {line.cancelledQuantity}/{line.quantity} phần</Text>
          )}
          <View className="flex-row items-center justify-between gap-2">
            <Badge
              text={statuses[line.status] || line.status}
              tone={
                line.status === 'Ready'
                  ? 'amber'
                  : line.status === 'Cancelled'
                    ? 'gray'
                    : 'green'
              }
            />
            {allowCancellation && <CancelItemButton order={order} line={line} />}
          </View>
        </View>
      ))}
      <View className="flex-row items-center justify-between gap-3 border-t border-[#E8EFEA] pt-3">
        <Text className="text-sm font-semibold text-[#183B32]">Tổng tiền</Text>
        <Text className="text-lg font-bold text-[#12664C]">{money(order.totalAmount)}</Text>
      </View>
      {children}
    </Card>
  );
}
