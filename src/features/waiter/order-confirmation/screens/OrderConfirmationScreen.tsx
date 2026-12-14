import { useState } from 'react';
import {
  Button,
  Chips,
  Empty,
  Notice,
  Page,
  Title,
} from '../../shared/components/UI';
import { ConfirmationOrderCard } from '../components/ConfirmationOrderCard';
import { PendingCancellationRequestsSection } from '../../ordering/components/PendingCancellationRequestsSection';
import { QueryStatus } from '../../shared/components/QueryStatus';
import { usePendingCancellationRequests } from '../../shared/hooks/useSessionOrders';
import { useServiceTables } from '../../tables/hooks/useTables';
import type { Order } from '../types/types';
import { useConfirmOrder, useCustomerOrders, useOrderDetail } from '../hooks/useOrderConfirmation';

export default function OrderConfirmationScreen() {
  const tables = useServiceTables();
  const sessionIds = (tables.data ?? []).flatMap((t) => t.openSessionIds);
  const [tab, setTab] = useState('Chờ xác nhận');
  const { query: orders, orders: rows } = useCustomerOrders(
    sessionIds,
    tab === 'Chờ xác nhận' ? 'PendingConfirmation' : 'Confirmed',
  );
  const cancellations = usePendingCancellationRequests(sessionIds);
  const pendingCancellations = cancellations.data ?? [];
  const [review, setReview] = useState<Order | null>(null);
  const [checked, setChecked] = useState(false);
  const detail = useOrderDetail(review);
  const confirm = useConfirmOrder();
  const changed =
    !!review &&
    (detail.data?.version !== review.version ||
      detail.data?.status !== review.status);
  return (
    <Page>
      <Title
        title="Xác nhận đơn khách"
        subtitle="Kiểm tra món, số lượng và ghi chú trước khi chuyển bếp."
      />
      <QueryStatus query={tables} />
      {!!sessionIds.length && <QueryStatus query={tab === 'Yêu cầu hủy' ? cancellations : orders} />}
      {pendingCancellations.length > 0 && tab !== 'Yêu cầu hủy' && (
        <Notice text={`Đang có ${pendingCancellations.length} yêu cầu hủy món từ khách chờ duyệt ở tab Yêu cầu hủy.`} />
      )}
      <Chips
        options={['Chờ xác nhận', 'Đã xác nhận', 'Yêu cầu hủy']}
        value={tab}
        onChange={(value) => {
          if (confirm.isPending) return;
          setTab(value);
          setReview(null);
        }}
      />
      {tab === 'Yêu cầu hủy' ? (
        <>
          <PendingCancellationRequestsSection
            requests={pendingCancellations}
            resolveTableCode={(sessionId) =>
              tables.data?.find((table) => table.openSessionIds.includes(sessionId))
                ?.tableCode
            }
          />
          {tables.isSuccess &&
            (!sessionIds.length || cancellations.isSuccess) &&
            !pendingCancellations.length && (
              <Empty text="Không có yêu cầu hủy món nào đang chờ duyệt." />
            )}
        </>
      ) : (
        <>
          {rows.map((order) => {
        const expanded = review?.orderId === order.orderId;
        const reviewedOrder = expanded ? detail.data ?? order : order;
        return (
          <ConfirmationOrderCard
            key={order.orderId}
            order={reviewedOrder}
            tableCode={tables.data?.find((table) =>
              table.openSessionIds.includes(order.tableSessionId),
            )?.tableCode}
          >
            <Button
              title={expanded ? 'Thu gọn' : 'Kiểm tra chi tiết'}
              secondary={expanded}
              disabled={confirm.isPending}
              onPress={() => {
                confirm.reset();
                setChecked(false);
                setReview(expanded ? null : order);
              }}
            />
            {expanded && (
              <>
                <QueryStatus query={detail} />
                {changed && detail.isSuccess && (
                  <Notice
                    error
                    text="Đơn đã thay đổi. Thu gọn rồi mở lại để kiểm tra dữ liệu mới."
                  />
                )}
                {reviewedOrder.status === 'PendingConfirmation' && (
                  <>
                    <Button
                      secondary
                      title={checked ? '✓ Đã kiểm tra bàn, món và ghi chú' : 'Tôi đã kiểm tra bàn, món và ghi chú'}
                      disabled={changed || !detail.isSuccess || confirm.isPending}
                      onPress={() => setChecked(!checked)}
                    />
                    <Button
                      title={confirm.isPending ? 'Đang xác nhận…' : 'Xác nhận và chuyển bếp'}
                      disabled={!checked || changed || !detail.isSuccess || confirm.isPending}
                      onPress={() =>
                        confirm.mutate(reviewedOrder, { onSuccess: () => setReview(null) })
                      }
                    />
                    {confirm.isError && (
                      <QueryStatus
                        query={{
                          error: confirm.error,
                          isPending: false,
                          refetch: () => void detail.refetch(),
                        }}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </ConfirmationOrderCard>
        );
      })}
          {tables.isSuccess &&
            (!sessionIds.length || orders.isSuccess) &&
            !rows.length && <Empty text="Không có đơn khách trong mục này." />}
        </>
      )}
    </Page>
  );
}
