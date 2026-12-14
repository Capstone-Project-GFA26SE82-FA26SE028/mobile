import { Text, View } from 'react-native';
import { Card } from '../../shared/components/UI';
import { money } from '../../shared/utils/rules';
import type { PreparedBill } from '../types';

type BillItemRow = PreparedBill['bill']['items'][number];

function groupBillItems(items: BillItemRow[]) {
  const grouped = new Map<string, BillItemRow>();
  for (const line of items) {
    const label = line.item.itemName || line.item.name || 'Món ăn';
    const unitPrice =
      line.unitPriceSnapshot ?? (line.quantity > 0 ? line.lineTotal / line.quantity : 0);
    const options = (line.item.options ?? [])
      .map(({ optionId, name, quantity, extraPrice }) =>
        JSON.stringify([optionId, name, quantity, extraPrice ?? 0]),
      )
      .sort();
    const key =
      !line.comboGroupRef && (line.item.itemId || label)
        ? JSON.stringify([line.item.itemId ?? '', label, unitPrice, options])
        : line.billLineId;
    const existing = grouped.get(key);
    if (existing) {
      existing.quantity += line.quantity;
      existing.lineTotal += line.lineTotal;
    } else {
      grouped.set(key, { ...line });
    }
  }
  return [...grouped.values()];
}

export function BillCard({ value }: { value: PreparedBill }) {
  const bill = value.bill;
  const rows = groupBillItems(bill.items);
  return (
    <Card>
      <View className="gap-1">
        <Text className="text-base font-bold text-[#183B32]">Hóa đơn</Text>
        <Text selectable numberOfLines={1} ellipsizeMode="middle" className="text-xs text-[#60736A]">
          {bill.billNumber}
        </Text>
      </View>
      <View className="border-y border-[#E4EBE6] py-1">
        {rows.map((line) => (
          <View key={line.billLineId} className="gap-0.5 py-2">
            <View className="flex-row items-start gap-2">
              <Text className="font-semibold text-[#60736A]">{line.quantity}×</Text>
              <Text className="flex-1 text-[#183B32]">
                {line.item.itemName || line.item.name || 'Món ăn'}
              </Text>
              <Text className="shrink-0 font-semibold text-[#183B32]">{money(line.lineTotal)}</Text>
            </View>
            {line.item.options?.map((option) => (
              <Text key={option.optionId} className="pl-6 text-xs text-[#60736A]">
                {option.name} × {option.quantity}
              </Text>
            ))}
          </View>
        ))}
      </View>
      <View className="gap-1.5">
        {[
          { label: 'Tiền món', amount: bill.subTotal },
          { label: 'Phí dịch vụ', amount: bill.serviceAmount },
          { label: 'VAT', amount: bill.vatAmount },
        ].map(({ label, amount }) => (
          <View key={label} className="flex-row justify-between gap-2">
            <Text className="text-[#60736A]">{label}</Text>
            <Text className="text-[#183B32]">{money(amount)}</Text>
          </View>
        ))}
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EAF4ED] px-3 py-2.5">
        <Text className="font-semibold text-[#183B32]">Tổng thu</Text>
        <Text className="text-xl font-bold text-[#12664C]">{money(bill.totalAmount)}</Text>
      </View>
    </Card>
  );
}
