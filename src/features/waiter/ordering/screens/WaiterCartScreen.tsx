import axios from 'axios';
import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { store } from '@/app/store';
import {
  Button,
  Card,
  Empty,
  Icon,
  Notice,
  Page,
  Sheet,
  Stepper,
  Title,
} from '../../shared/components/UI';
import { QueryStatus } from '../../shared/components/QueryStatus';
import { money } from '../../shared/utils/rules';
import { authError } from '@/features/auth/api/authApi';
import { useServiceTables } from '../../tables/hooks/useTables';
import { useOrderActions } from '../hooks/useOrders';
import {
  cartId,
  clearCart,
  completeCartSubmission,
  failCartSubmission,
  removeCartLine,
  startCartSubmission,
  updateCartLine,
} from '../store/cartSlice';

export default function WaiterCartScreen() {
  const { id, sessionId } = useLocalSearchParams<{
    id: string;
    sessionId: string;
  }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const tables = useServiceTables();
  const table = tables.data?.find((t) => t.tableId === id);
  const key = cartId(id, sessionId);
  const cart = useAppSelector((s) => s.waiterCart.carts[key]);
  const apiMode = useAppSelector((s) => s.waiter.authMode === 'api');
  const { create } = useOrderActions();
  const lines = cart?.lines ?? [];
  const [noteEdit, setNoteEdit] = useState<{ lineId: string; note: string } | null>(null);
  const locked = !!cart?.requestKey;
  const sending = cart?.status === 'sending';
  const active = !!table?.openSessionIds.includes(sessionId);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce(
    (sum, line) => sum + line.quantity * line.price,
    0,
  );
  function continueOrdering() {
    router.replace({
      pathname: '/waiter/order/[id]',
      params: { id, sessionId },
    });
  }
  async function submit() {
    // Read Redux synchronously so repeated taps or a remounted screen cannot submit twice.
    const current = store.getState().waiterCart.carts[key];
    if (
      !active ||
      !apiMode ||
      !current?.lines.length ||
      current.status === 'sending'
    )
      return;
    const requestKey =
      current.requestKey ??
      `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    dispatch(startCartSubmission({ cartId: key, key: requestKey }));
    try {
      await create.mutateAsync({
        sessionId,
        tableId: id,
        key: requestKey,
        items: current.lines.map(({ itemId, quantity, note, options }) => ({
          itemId,
          quantity,
          note,
          options,
        })),
      });
      if (store.getState().waiterCart.carts[key]?.requestKey !== requestKey)
        return;
      dispatch(completeCartSubmission({ cartId: key, key: requestKey }));
      router.replace({ pathname: '/waiter/table/[id]', params: { id } });
    } catch (error) {
      const status = axios.isAxiosError(error)
        ? error.response?.status
        : undefined;
      dispatch(
        failCartSubmission({
          cartId: key,
          key: requestKey,
          error: authError(error),
          definitive:
            status !== undefined && [400, 403, 404, 409, 422].includes(status),
        }),
      );
    }
  }
  return (
    <View style={{ flex: 1 }}>
      <Page>
        <Title
          title={table?.tableCode ? `Giỏ hàng · Bàn ${table.tableCode}` : 'Giỏ hàng'}
        />
        <QueryStatus query={tables} />
        {tables.isSuccess && !active && (
          <Notice
            error
            text="Phiên bàn đã đóng hoặc thay đổi. Giỏ này không thể gửi sang phiên khác."
          />
        )}
        {!lines.length && (
          <Empty text="Giỏ hàng chưa có món. Hãy chọn món để đặt hộ khách." />
        )}
        {lines.map((line) => (
          <Card key={line.id}>
            <View className="flex-row items-start justify-between gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-base font-bold text-[#183B32]">{line.name}</Text>
                <Text className="text-xs text-[#60736A]">{money(line.price)} / phần</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Sửa ghi chú cho ${line.name}`}
                className="h-[44px] w-[44px] items-center justify-center rounded-xl bg-[#EAF5EF] disabled:opacity-50"
                disabled={locked}
                onPress={() => setNoteEdit({ lineId: line.id, note: line.note })}
              >
                <Icon name="pencil-outline" size={18} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Xóa ${line.name} khỏi giỏ`}
                className="h-[44px] w-[44px] items-center justify-center rounded-xl bg-[#FFF0ED] disabled:opacity-50"
                disabled={locked}
                onPress={() => dispatch(removeCartLine({ cartId: key, lineId: line.id }))}
              >
                <Icon name="trash-outline" size={18} color="#A93532" />
              </Pressable>
            </View>
            {!!line.optionNames.length && (
              <Text className="text-[12px] leading-[19px] text-[#7C8983]">
                {line.optionNames.join(', ')}
              </Text>
            )}
            {!!line.note.trim() && (
              <Text className="text-xs text-[#60736A]">Ghi chú: {line.note}</Text>
            )}
            <View className="flex-row items-center justify-between gap-[10px]">
              <Stepper
                value={line.quantity}
                min={locked ? line.quantity : 1}
                max={locked ? line.quantity : 99}
                onChange={(quantity) =>
                  dispatch(
                    updateCartLine({ cartId: key, lineId: line.id, quantity }),
                  )
                }
              />
              <Text className="text-[#12664C] text-[18px] font-[700]">
                {money(line.price * line.quantity)}
              </Text>
            </View>
          </Card>
        ))}
        <Button
          title="Tiếp tục chọn món"
          secondary
          disabled={locked || !active}
          onPress={continueOrdering}
        />
        {!!lines.length && (
          <Button
            title="Xóa toàn bộ giỏ"
            secondary
            disabled={locked}
            onPress={() => dispatch(clearCart(key))}
          />
        )}
        {!!cart?.error && <Notice text={cart.error} error />}
        {cart?.status === 'uncertain' && (
          <Notice text="Chưa xác định được kết quả gửi. Kiểm tra đơn tại bàn hoặc thử lại cùng lượt gọi để tránh trùng đơn." />
        )}
        {locked && (
          <Button
            title="Kiểm tra order tại bàn"
            secondary
            onPress={() =>
              router.push({ pathname: '/waiter/table/[id]', params: { id } })
            }
          />
        )}
        {noteEdit && !locked && lines.some((line) => line.id === noteEdit.lineId) && (
          <Sheet title="Ghi chú cho bếp" onClose={() => setNoteEdit(null)}>
            <TextInput
              accessibilityLabel="Ghi chú cho bếp"
              placeholder="Ví dụ: Ít cay, không hành"
              placeholderTextColor="#60736A"
              className="min-h-[64px] rounded-xl border border-[#E5EBE7] bg-[#FAFCFA] px-3 py-2 text-sm text-[#183B32]"
              value={noteEdit.note}
              multiline
              maxLength={300}
              onChangeText={(note) => setNoteEdit({ ...noteEdit, note })}
            />
            <Button
              title="Lưu ghi chú"
              onPress={() => {
                dispatch(updateCartLine({
                  cartId: key,
                  lineId: noteEdit.lineId,
                  note: noteEdit.note.trim(),
                }));
                setNoteEdit(null);
              }}
            />
          </Sheet>
        )}
      </Page>
      <View className="gap-2 border-t border-[#E5EBE7] bg-white px-4 py-3">
        <View className="flex-row items-center justify-between gap-[10px]">
          <Text className="text-[17px] font-[700] text-[#183B32]">
            {count} phần · Tạm tính
          </Text>
          <Text className="text-[#12664C] text-[18px] font-[700]">
            {money(total)}
          </Text>
        </View>
        <Button
          title={
            sending
              ? 'Đang gửi…'
              : locked
                ? 'Thử gửi lại cùng lượt gọi'
                : 'Gửi bếp'
          }
          disabled={!apiMode || !active || !lines.length || sending}
          onPress={() => {
            void submit();
          }}
        />
      </View>
    </View>
  );
}
