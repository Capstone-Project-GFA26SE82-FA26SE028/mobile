import { useEffect, useRef, useState } from 'react';
import { Linking, Text } from 'react-native';
import { authError } from '@/features/auth/api/authApi';
import {
  Badge,
  Button,
  Field,
  Notice,
  Sheet,
} from '../../shared/components/UI';
import { QueryStatus } from '../../shared/components/QueryStatus';
import { useNow } from '../../shared/hooks/useWaiterCommands';
import {
  useReservation,
  useReservationAction,
} from '../hooks/useReservations';
import type { ReservationAction } from '../types/types';
import {
  reservationCanCheckIn,
  reservationDateFields,
  reservationStartAt,
  reservationStatusLabel,
} from '../utils/liveReservation';

export type ReservationMode = 'detail' | ReservationAction['action'];

export function ReservationSheet({
  id,
  initialMode,
  onClose,
  onDone,
}: {
  id: string;
  initialMode: ReservationMode;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const detail = useReservation(id);
  const reservation = detail.data;
  const mutation = useReservationAction();
  const [mode, setMode] = useState(initialMode);
  const [contactError, setContactError] = useState('');
  const [fields, setFields] = useState<{ date: string; time: string } | null>(
    null,
  );
  const sending = useRef(false);
  const now = useNow();
  useEffect(() => {
    if (!reservation || fields) return;
    setFields(reservationDateFields(reservation.startAt));
  }, [reservation, fields, initialMode]);

  const startAt =
    mode === 'update' && fields
      ? reservationStartAt(fields.date, fields.time)
      : (reservation?.startAt ?? null);
  const currentStatus =
    mode === 'confirm' || mode === 'reject' ? 'Pending' : 'Confirmed';
  const allowed = reservation?.status === currentStatus;
  function switchMode(next: ReservationMode) {
    if (!reservation || mutation.isPending) return;
    mutation.reset();
    setContactError('');
    setMode(next);
    setFields(reservationDateFields(reservation.startAt));
  }

  async function submit() {
    if (
      sending.current ||
      !reservation ||
      !allowed ||
      detail.error ||
      detail.isFetching
    )
      return;
    let request: ReservationAction;
    if (mode === 'confirm') {
      request = { action: mode, id };
    } else if (mode === 'update') {
      if (!startAt) return;
      request = { action: mode, id, startAt };
    } else if (mode === 'reject' || mode === 'cancel' || mode === 'check-in') {
      if (mode === 'check-in' && !reservationCanCheckIn(reservation, now))
        return;
      request = { action: mode, id };
    } else return;
    sending.current = true;
    try {
      await mutation.mutateAsync(request);
      const messages = {
        confirm: 'Đã xác nhận đặt bàn.',
        update: 'Đã cập nhật giờ đến.',
        reject: 'Đã từ chối yêu cầu đặt bàn.',
        cancel: 'Đã hủy đặt bàn.',
        'check-in': 'Đã ghi nhận khách đến. Sắp xếp bàn riêng để bắt đầu phục vụ.',
      };
      onDone(messages[request.action]);
    } catch {
      // The mutation error remains visible. Refresh latest status after conflicts.
      void detail.refetch();
    } finally {
      sending.current = false;
    }
  }

  return (
    <Sheet
      title={
        mode === 'detail'
          ? 'Chi tiết đặt bàn'
          : mode === 'confirm'
            ? 'Xác nhận đặt bàn'
            : mode === 'update'
              ? 'Đổi giờ đến'
              : mode === 'reject'
                ? 'Từ chối yêu cầu đặt bàn'
                : mode === 'cancel'
                  ? 'Hủy đặt bàn'
                  : 'Ghi nhận khách đến'
      }
      onClose={() => {
        if (!sending.current) onClose();
      }}
    >
      <QueryStatus query={detail} />
      {reservation && (
        <>
          <Text className="text-[17px] font-[700] text-[#183B32]">
            {reservation.contactName} · {reservation.partySize} khách
          </Text>
          <Text className="text-[12px] leading-[19px] text-[#7C8983]">
            {new Date(reservation.startAt).toLocaleString('vi-VN')} –{' '}
            {new Date(reservation.endAt).toLocaleString('vi-VN')} ·{' '}
            {reservation.phone}
          </Text>
          <Badge text={reservationStatusLabel(reservation.status)} />
          <Button
            title="Gọi khách để trao đổi"
            secondary
            onPress={() => {
              void Linking.openURL('tel:' + reservation.phone.replace(/[^+0-9]/g, ''))
                .catch(() => setContactError('Không thể mở cuộc gọi. Vui lòng gọi số liên hệ của khách.'));
            }}
          />
          {!!contactError && <Notice error text={contactError} />}
          <Notice text="Việc sắp xếp bàn do nhà hàng xử lý riêng khi đón khách." />
          {reservation.holdUntil && (
            <Text className="text-[11px] leading-[16px] text-[#7C8983]">
              Hạn khách đến:{' '}
              {new Date(reservation.holdUntil).toLocaleString('vi-VN')}
            </Text>
          )}
          {reservation.confirmedAt && (
            <Text className="text-[11px] leading-[16px] text-[#7C8983]">
              Xác nhận lúc:{' '}
              {new Date(reservation.confirmedAt).toLocaleString('vi-VN')}
            </Text>
          )}
          {reservation.cancelledAt && (
            <Text className="text-[11px] leading-[16px] text-[#7C8983]">
              Hủy lúc:{' '}
              {new Date(reservation.cancelledAt).toLocaleString('vi-VN')}
            </Text>
          )}
          {mode === 'detail' ? (
            <>
              {reservation.status === 'Pending' && (
                <>
                  <Button
                    title="Duyệt đặt bàn"
                    onPress={() => switchMode('confirm')}
                  />
                  <Button
                    title="Từ chối đặt bàn"
                    secondary
                    onPress={() => switchMode('reject')}
                  />
                </>
              )}
              {reservation.status === 'Confirmed' && (
                <>
                  <Button
                    title="Khách đã đến"
                    disabled={!reservationCanCheckIn(reservation, now)}
                    onPress={() => switchMode('check-in')}
                  />
                  <Button
                    title="Đổi giờ đến"
                    secondary
                    onPress={() => switchMode('update')}
                  />
                  <Button
                    title="Hủy đặt bàn"
                    secondary
                    onPress={() => switchMode('cancel')}
                  />
                </>
              )}
            </>
          ) : (
            <>
              {!allowed && (
                <Notice
                  error
                  text="Trạng thái đặt bàn đã thay đổi. Vui lòng đóng bảng và kiểm tra lại."
                />
              )}
              {mode === 'confirm' && (
                <Notice text="Hãy kiểm tra khả năng tiếp nhận và trao đổi với khách trước khi xác nhận lịch hẹn." />
              )}
              {mode === 'update' && fields && (
                <>
                  <Field label="Ngày đến (DD/MM/YYYY)" value={fields.date}
                    editable={!mutation.isPending} maxLength={10}
                    onChangeText={(date) => setFields({ ...fields, date })} />
                  <Field label="Giờ đến (HH:mm, theo giờ thiết bị)" value={fields.time}
                    editable={!mutation.isPending} maxLength={5}
                    onChangeText={(time) => setFields({ ...fields, time })} />
                  {!startAt && <Notice error text="Nhập ngày và giờ đến hợp lệ." />}
                </>
              )}
              {mode === 'reject' && (
                <Notice text="Xác nhận từ chối yêu cầu đặt bàn của khách?" />
              )}
              {mode === 'cancel' && (
                <Notice text="Xác nhận hủy lượt đặt bàn đã duyệt?" />
              )}
              {mode === 'check-in' && (
                <Notice text="Chỉ ghi nhận khi khách đã đến. Việc xếp và mở bàn được xử lý riêng tại nhà hàng." />
              )}
              {mode === 'check-in' &&
                !reservationCanCheckIn(reservation, now) && (
                  <Notice
                    error
                    text="Chỉ ghi nhận trong khoảng từ 30 phút trước giờ hẹn đến hạn khách đến."
                  />
                )}
              {mutation.isError && (
                <Notice error text={authError(mutation.error)} />
              )}
              <Button
                title={
                  mutation.isPending
                    ? 'Đang xử lý…'
                    : mode === 'confirm'
                      ? 'Xác nhận đặt bàn'
                      : mode === 'update'
                        ? 'Lưu thay đổi'
                        : mode === 'reject'
                          ? 'Xác nhận từ chối'
                          : mode === 'cancel'
                            ? 'Xác nhận hủy đặt bàn'
                            : 'Xác nhận khách đã đến'
                }
                danger={mode === 'reject' || mode === 'cancel'}
                disabled={
                  !allowed ||
                  !!detail.error ||
                  detail.isFetching ||
                  mutation.isPending ||
                  (mode === 'update' && !startAt) ||
                  (mode === 'check-in' &&
                    !reservationCanCheckIn(reservation, now))
                }
                onPress={() => {
                  void submit();
                }}
              />
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
