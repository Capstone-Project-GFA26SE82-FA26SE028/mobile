import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { authError } from '@/features/auth/api/authApi';
import { useAppSelector } from '@/app/hooks';
import {
  Badge,
  Button,
  Card,
  Empty,
  Notice,
  Page,
  Sheet,
  Title,
} from '../../shared/components/UI';
import { money } from '../../shared/utils/rules';
import { useCloseEmptySession, useOpenTable, useServiceTables } from '../hooks/useTables';
import {
  usePendingCancellationRequests,
  useSessionOrders,
} from '../../shared/hooks/useSessionOrders';
import { OrderCard } from '../../ordering/components/OrderCard';
import { PendingCancellationRequestsSection } from '../../ordering/components/PendingCancellationRequestsSection';
import { QueryStatus } from '../../shared/components/QueryStatus';
import { cartId } from '../../ordering/store/cartSlice';
import { TableTransferPanel } from '../components/TableTransferPanel';

export default function LiveTableDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const tables = useServiceTables();
  const table = tables.data?.find((t) => t.tableId === id);
  const sessions = table?.openSessionIds ?? [];
  const orders = useSessionOrders(sessions);
  const cancellations = usePendingCancellationRequests(sessions);
  const pendingCancellations = cancellations.data ?? [];
  const open = useOpenTable();
  const close = useCloseEmptySession();
  const [closingSessionId, setClosingSessionId] = useState<string | null>(null);
  const rows = orders.data ?? [];
  const carts = useAppSelector((s) => s.waiterCart.carts);
  return (
    <Page>
      <Title
        title={table?.tableCode ? `Bàn ${table.tableCode}` : 'Chi tiết bàn'}
        subtitle={table?.areaName}
        action={
          table ? (
            <Badge
              text={
                sessions.length
                  ? 'Có khách'
                  : table.cleaningStatus === 'Clean'
                    ? 'Trống'
                    : 'Cần dọn'
              }
            />
          ) : undefined
        }
      />
      <QueryStatus query={tables} />
      {tables.isSuccess && !table && (
        <Empty text="Bàn không tồn tại hoặc không còn phục vụ." />
      )}
      {table && (
        <>
          {!sessions.length && (
            <Button
              title={open.isPending ? 'Đang mở phiên…' : 'Mở phiên phục vụ'}
              disabled={open.isPending}
              onPress={() => open.mutate(table.tableId)}
            />
          )}
          {open.isError && (
            <QueryStatus
              query={{
                error: open.error,
                isPending: false,
                refetch: () => open.mutate(table.tableId),
              }}
            />
          )}
          {sessions.length > 0 && (
            <>
              <Card>
                <View className="flex-row items-center justify-between gap-[10px]">
                  <Text className="text-base font-bold text-[#183B32]">
                    Phiên phục vụ
                  </Text>
                  <Text className="text-xs text-[#60736A]">
                    {sessions.length} phiên đang mở
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  <View className="min-w-[140px] flex-1">
                    <Button
                      title="Gọi thêm món"
                      icon="add"
                      onPress={() =>
                        router.push({
                          pathname: '/waiter/order/[id]',
                          params: { id: table.tableId },
                        })
                      }
                    />
                  </View>
                  <View className="min-w-[110px] flex-1">
                    <Button
                      title="Thu tiền"
                      icon="wallet-outline"
                      secondary
                      onPress={() => router.push('/waiter/requests')}
                    />
                  </View>
                </View>
                {sessions
                  .filter(
                    (sessionId) =>
                      carts[cartId(table.tableId, sessionId)]?.lines.length,
                  )
                  .map((sessionId) => (
                    <Button
                      key={sessionId}
                      secondary
                      icon="cart-outline"
                      title={`Giỏ đặt hộ · ${carts[cartId(table.tableId, sessionId)].lines.reduce((sum, line) => sum + line.quantity, 0)} phần`}
                      onPress={() =>
                        router.push({
                          pathname: '/waiter/cart/[id]',
                          params: { id: table.tableId, sessionId },
                        })
                      }
                    />
                  ))}
              </Card>
              {sessions.length === 1 && (
                <Button
                  title={close.isPending ? 'Đang đóng phiên…' : 'Đóng phiên bàn'}
                  icon="close-circle-outline"
                  danger
                  disabled={close.isPending}
                  onPress={() => {
                    close.reset();
                    setClosingSessionId(sessions[0]);
                  }}
                />
              )}
              {closingSessionId && sessions.includes(closingSessionId) && (
                <Sheet
                  title={`Đóng phiên bàn ${table.tableCode}`}
                  onClose={() => {
                    if (!close.isPending) setClosingSessionId(null);
                  }}
                >
                  <Text className="text-sm leading-5 text-[#60736A]">
                    Khách sẽ rời phiên gọi món hiện tại. Chỉ đóng được phiên khi
                    phiên không còn món hoặc đơn chờ xác nhận.
                  </Text>
                  {close.isError && (
                    <Text accessibilityRole="alert" className="text-sm text-[#B33A3A]">
                      {authError(close.error)}
                    </Text>
                  )}
                  <View className="flex-row gap-2">
                    <View className="flex-1">
                      <Button
                        title="Quay lại"
                        secondary
                        disabled={close.isPending}
                        onPress={() => setClosingSessionId(null)}
                      />
                    </View>
                    <View className="flex-1">
                      <Button
                        title={close.isPending ? 'Đang đóng…' : 'Đóng phiên'}
                        danger
                        disabled={close.isPending}
                        onPress={() =>
                          close.mutate(closingSessionId, {
                            onSuccess: () => setClosingSessionId(null),
                          })
                        }
                      />
                    </View>
                  </View>
                </Sheet>
              )}
              <TableTransferPanel table={table} tables={tables.data ?? []} />
              {pendingCancellations.length > 0 && (
                <>
                  <Text className="text-[17px] font-[700] text-[#183B32]">
                    Yêu cầu hủy món từ khách ({pendingCancellations.length})
                  </Text>
                  <PendingCancellationRequestsSection
                    requests={pendingCancellations}
                  />
                </>
              )}
              <QueryStatus query={orders} />
              <View className="flex-row items-center justify-between gap-[10px]">
                <Text className="text-[17px] font-[700] text-[#183B32]">
                  Món đã gọi
                </Text>
                <Text className="text-[12px] leading-[19px] text-[#7C8983]">
                  {rows.reduce((sum, order) => sum + order.items.length, 0)}{' '}
                  dòng món
                </Text>
              </View>
              {rows.map((order) => (
                <OrderCard
                  key={order.orderId}
                  order={order}
                  allowCancellation
                />
              ))}
              {orders.isSuccess && !rows.length && (
                <Empty text="Phiên bàn chưa có order." />
              )}
              {orders.isSuccess && (
                <Text className="text-[#12664C] text-[18px] font-[700]">
                  Tổng món đã xác nhận:{' '}
                  {money(
                    rows
                      .filter((o) => o.status === 'Confirmed')
                      .reduce((sum, o) => sum + o.totalAmount, 0),
                  )}
                </Text>
              )}
            </>
          )}
          <Notice text="Chọn Hủy món tại món đã gọi để hủy phần chưa chế biến. Tổng món chưa bao gồm thuế/phí hoặc xác nhận thanh toán." />
        </>
      )}
    </Page>
  );
}
