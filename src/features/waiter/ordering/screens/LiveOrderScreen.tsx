import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import {
  Badge,
  Button,
  Chips,
  Empty,
  Field,
  Icon,
  Notice,
  Page,
  Search,
  Sheet,
  Stepper,
  Title,
} from '../../shared/components/UI';
import { money } from '../../shared/utils/rules';
import { QueryStatus } from '../../shared/components/QueryStatus';
import { useServiceTables } from '../../tables/hooks/useTables';
import { useWaiterMenu, useMenuItem } from '../hooks/useMenu';
import {
  OptionGroupsPicker,
  areOptionSelectionsValid,
  computeUnitPrice,
  extractOptionSelection,
} from '../components/OptionGroupsPicker';
import { addCartLine, cartId } from '../store/cartSlice';

export default function LiveOrderScreen() {
  const { id, sessionId: routeSessionId } = useLocalSearchParams<{
    id: string;
    sessionId?: string;
  }>();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const tables = useServiceTables();
  const menu = useWaiterMenu();
  const table = tables.data?.find((t) => t.tableId === id);
  const sessions = table?.openSessionIds ?? [];
  const [chosenSession, setChosenSession] = useState(routeSessionId || '');
  const sessionId =
    sessions.length === 1
      ? sessions[0]
      : sessions.find((s) => s === chosenSession);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Tất cả');
  const draft = useAppSelector(
    (s) => s.waiterCart.carts[cartId(id, sessionId || '')],
  );
  const cart = draft?.lines ?? [];
  const [added, setAdded] = useState('');
  const [itemId, setItemId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<Record<string, number>>({});
  const detail = useMenuItem(itemId);
  const dish = detail.data;
  const optionsValid = areOptionSelectionsValid(dish, selected);
  const currentUnitPrice = dish ? computeUnitPrice(dish, selected) : 0;
  const locked = !!draft?.requestKey;
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const total = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  function openCart() {
    if (sessionId)
      router.push({ pathname: '/waiter/cart/[id]', params: { id, sessionId } });
  }
  const rows = (menu.data ?? []).filter(
    (d) =>
      d.itemName.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
      (category === 'Tất cả' || d.categoryName === category),
  );
  return (
    <View style={{ flex: 1 }}>
      <Page>
        <Title
          title={`Gọi món · ${table?.tableCode || ''}`}
          subtitle="Chọn món và ghi chú theo yêu cầu của khách."
        />
        {!!added && <Notice text={added} />}
        {locked && (
          <Notice text="Lượt gọi này đã gửi và đang chờ kết quả. Mở giỏ để kiểm tra hoặc thử lại." />
        )}
        <QueryStatus query={tables} />
        <QueryStatus query={menu} />
        {tables.isSuccess && !sessions.length && (
          <Notice
            error
            text="Bàn chưa mở phiên hoặc không còn phục vụ. Vui lòng quay lại bàn."
          />
        )}
        {sessions.length > 1 && (
          <>
            <Notice text="Bàn có nhiều phiên. Chọn đúng phiên trước khi gửi order." />
            <Chips
              options={sessions}
              value={chosenSession}
              onChange={(value) => {
                if (!locked) setChosenSession(value);
              }}
            />
          </>
        )}
        <Search
          value={search}
          onChange={setSearch}
          placeholder="Tìm món ăn, đồ uống…"
        />
        <Chips
          options={[
            'Tất cả',
            ...new Set((menu.data ?? []).map((d) => d.categoryName)),
          ]}
          value={category}
          onChange={setCategory}
        />
        {rows.map((item) => (
          <Pressable
            key={item.itemId}
            accessibilityRole="button"
            accessibilityLabel={`Chọn ${item.itemName}`}
            accessibilityState={{
              disabled: !item.canOrder || !sessionId || locked,
            }}
            disabled={!item.canOrder || !sessionId || locked}
            onPress={() => {
              setQuantity(1);
              setNote('');
              setSelected({});
              setItemId(item.itemId);
            }}
            className="rounded-[18px] bg-[#fff] p-[17px] border-[1px] border-[#E5EBE7] gap-[10px] flex-row items-center"
            style={{ opacity: item.canOrder ? 1 : 0.5 }}
          >
            {item.imageUrl ? (
              <Image
                source={{ uri: item.imageUrl }}
                className="w-[66px] h-[66px] rounded-[14px] bg-[#EAF5EF]"
              />
            ) : (
              <View className="w-[66px] h-[66px] rounded-[14px] bg-[#EAF5EF] items-center justify-center">
                <Icon name="restaurant-outline" />
              </View>
            )}
            <View className="gap-[6px]" style={{ flex: 1 }}>
              <Text className="text-[14px] leading-[21px] text-[#183B32] font-[600]">
                {item.itemName}
              </Text>
              <Text className="text-[#12664C] text-[13px] font-[600]">
                {item.price === null ? 'Chưa có giá' : money(item.price)}
              </Text>
              {!item.canOrder && <Badge text="Tạm hết món" tone="gray" />}
            </View>
            <View className="rounded-[10px] bg-[#EAF5EF] p-[7px]">
              <Icon name="add" size={20} />
            </View>
          </Pressable>
        ))}
        {menu.isSuccess && !rows.length && (
          <Empty text="Không có món phù hợp." />
        )}
        {itemId && (
          <Sheet
            title={dish?.itemName || 'Chi tiết món'}
            onClose={() => setItemId(null)}
          >
            <QueryStatus query={detail} />
            {dish && (
              <>
                {!!dish.imageUrl && (
                  <Image
                    source={{ uri: dish.imageUrl }}
                    className="w-[100%] h-[160px] rounded-[14px]"
                  />
                )}
                <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F0F5EF] px-3 py-2">
                  <Text className="text-lg font-bold text-[#12664C]">
                    {money(currentUnitPrice)} / phần
                  </Text>
                  <Stepper value={quantity} onChange={setQuantity} />
                </View>
                <OptionGroupsPicker
                  groups={dish.optionGroups}
                  selected={selected}
                  onChange={setSelected}
                />
                <Field
                  label="Ghi chú cho bếp"
                  value={note}
                  onChangeText={setNote}
                  multiline
                  style={{ minHeight: 48 }}
                  maxLength={300}
                />
                {!optionsValid && (
                  <Notice text="Vui lòng chọn tùy chọn đúng số lượng yêu cầu." />
                )}
                <Button
                  title={`Thêm vào giỏ · ${money(currentUnitPrice * quantity)}`}
                  disabled={
                    locked ||
                    !dish.canOrder ||
                    !optionsValid ||
                    detail.isFetching
                  }
                  onPress={() => {
                    if (!sessionId) return;
                    const { options, optionNames } = extractOptionSelection(
                      dish,
                      selected,
                    );
                    dispatch(
                      addCartLine({
                        tableId: id,
                        sessionId,
                        line: {
                          id: `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
                          itemId: dish.itemId,
                          name: dish.itemName,
                          quantity,
                          note,
                          price: currentUnitPrice,
                          optionNames,
                          options,
                        },
                      }),
                    );
                    setAdded(`Đã thêm ${quantity} × ${dish.itemName} vào giỏ.`);
                    setItemId(null);
                  }}
                />
              </>
            )}
          </Sheet>
        )}
      </Page>
      <View className="rounded-[0px] bg-[#fff] p-[17px] border-[1px] border-[#E5EBE7] gap-[12px]">
        <View className="flex-row items-center justify-between gap-[10px]">
          <Text className="text-[17px] font-[700] text-[#183B32]">
            Giỏ đặt hộ · {count} phần
          </Text>
          <Text className="text-[#12664C] text-[18px] font-[700]">
            {money(total)}
          </Text>
        </View>
        <Button
          title={count ? 'Xem giỏ hàng và đặt món' : 'Xem giỏ hàng'}
          icon="cart-outline"
          disabled={!sessionId}
          onPress={openCart}
        />
      </View>
    </View>
  );
}
