import { Pressable, Text, View } from 'react-native';
import { Card, Icon } from '../../shared/components/UI';
import { money } from '../../shared/utils/rules';
import type { MenuGroup, MenuItem } from '../types/api';

function selectionHint(group: MenuGroup) {
  if (group.minSelection > 0 && group.minSelection === group.maxSelection) {
    return `Bắt buộc · Chọn ${group.minSelection}`;
  }
  if (group.minSelection > 0) {
    return `Bắt buộc · Chọn ${group.minSelection}–${group.maxSelection}`;
  }
  if (group.maxSelection === 1) {
    return 'Không bắt buộc · Chọn tối đa 1';
  }
  return `Không bắt buộc · Chọn tối đa ${group.maxSelection}`;
}

export function areOptionSelectionsValid(
  dish: MenuItem | undefined,
  selected: Record<string, number>,
) {
  if (!dish) return false;
  return dish.optionGroups.every((group) => {
    const count = group.options.reduce(
      (sum, option) => sum + (selected[option.optionId] || 0),
      0,
    );
    return (
      count >= group.minSelection &&
      count <= group.maxSelection &&
      group.options.every(
        (option) => !selected[option.optionId] || option.canSelect,
      )
    );
  });
}

export function computeUnitPrice(
  dish: MenuItem,
  selected: Record<string, number>,
) {
  const optionsExtra = dish.optionGroups
    .flatMap((group) => group.options)
    .reduce(
      (sum, option) => sum + option.extraPrice * (selected[option.optionId] || 0),
      0,
    );
  return (dish.price ?? 0) + optionsExtra;
}

export function extractOptionSelection(
  dish: MenuItem,
  selected: Record<string, number>,
) {
  const options: { optionId: string; quantity: number }[] = [];
  const optionNames: string[] = [];

  for (const group of dish.optionGroups) {
    for (const option of group.options) {
      const qty = selected[option.optionId] || 0;
      if (qty > 0) {
        options.push({ optionId: option.optionId, quantity: qty });
        optionNames.push(
          qty > 1 ? `${option.optionName} × ${qty}` : option.optionName,
        );
      }
    }
  }

  return { options, optionNames };
}

export function OptionGroupsPicker({
  groups,
  selected,
  onChange,
}: {
  groups: MenuGroup[];
  selected: Record<string, number>;
  onChange: (
    updater: (current: Record<string, number>) => Record<string, number>,
  ) => void;
}) {
  return (
    <>
      {groups.map((group) => {
        const total = group.options.reduce(
          (sum, option) => sum + (selected[option.optionId] || 0),
          0,
        );
        const singleChoice = group.maxSelection === 1;

        return (
          <Card key={group.optionGroupId}>
            <View className="flex-row flex-wrap items-baseline justify-between gap-2">
              <Text className="text-[16px] font-[700] text-[#183B32]">
                {group.optionGroupName}
              </Text>
              <Text className="text-[11px] font-[600] text-[#60736A]">
                {selectionHint(group)}
              </Text>
            </View>

            {group.options.map((option) => {
              const count = selected[option.optionId] || 0;
              const setCount = (qty: number) =>
                onChange((current) => ({ ...current, [option.optionId]: qty }));

              if (singleChoice && count <= 1) {
                const disabled = !option.canSelect && count === 0;
                const iconName =
                  group.minSelection === 1
                    ? count > 0
                      ? 'radio-button-on'
                      : 'radio-button-off'
                    : count > 0
                      ? 'checkbox-outline'
                      : 'square-outline';

                return (
                  <Pressable
                    key={option.optionId}
                    accessibilityRole={
                      group.minSelection === 1 ? 'radio' : 'checkbox'
                    }
                    accessibilityState={{ checked: count > 0, disabled }}
                    disabled={disabled}
                    className={`min-h-[48px] flex-row items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                      count > 0
                        ? 'border-[#83B7A2] bg-[#EAF5EF]'
                        : 'border-[#E5EBE7] bg-white'
                    } ${disabled ? 'opacity-50' : ''}`}
                    onPress={() => {
                      if (count > 0) {
                        if (group.minSelection === 0) setCount(0);
                        return;
                      }
                      onChange((current) => {
                        const next = { ...current };
                        group.options.forEach((o) => {
                          next[o.optionId] = 0;
                        });
                        return { ...next, [option.optionId]: 1 };
                      });
                    }}
                  >
                    <Icon name={iconName} size={20} />
                    <View className="min-w-0 flex-1">
                      <Text className="text-sm font-[500] text-[#183B32]">
                        {option.optionName}
                      </Text>
                      {!option.canSelect && (
                        <Text className="text-[11px] text-[#7C8983]">
                          Không khả dụng
                        </Text>
                      )}
                    </View>
                    <Text className="shrink-0 text-xs font-semibold text-[#12664C]">
                      {option.extraPrice > 0
                        ? `+${money(option.extraPrice)}`
                        : 'Đã bao gồm'}
                    </Text>
                  </Pressable>
                );
              }

              const canIncrease =
                option.canSelect && total < group.maxSelection && count < 99;

              return (
                <View
                  key={option.optionId}
                  className={`min-h-[48px] flex-row items-center gap-2 rounded-xl border px-3 py-2 ${
                    count > 0
                      ? 'border-[#83B7A2] bg-[#EAF5EF]'
                      : 'border-[#E5EBE7] bg-white'
                  }`}
                >
                  <Pressable
                    disabled={!canIncrease && count === 0}
                    onPress={() => {
                      if (count === 0 && canIncrease) setCount(1);
                    }}
                    className="min-w-0 flex-1"
                  >
                    <Text className="text-sm font-[500] text-[#183B32]">
                      {option.optionName}
                    </Text>
                    <Text className="text-xs font-semibold text-[#12664C]">
                      {!option.canSelect
                        ? 'Không khả dụng'
                        : option.extraPrice > 0
                          ? `+${money(option.extraPrice)}`
                          : 'Đã bao gồm'}
                    </Text>
                  </Pressable>

                  <View className="flex-row items-center gap-1.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Giảm ${option.optionName}`}
                      disabled={count === 0}
                      onPress={() => setCount(Math.max(0, count - 1))}
                      className={`h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCE5DF] bg-white ${
                        count === 0 ? 'opacity-35' : ''
                      }`}
                    >
                      <Icon name="remove" size={18} />
                    </Pressable>
                    <Text className="min-w-[22px] text-center text-sm font-[700] text-[#183B32]">
                      {count}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Tăng ${option.optionName}`}
                      disabled={!canIncrease}
                      onPress={() => setCount(count + 1)}
                      className={`h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCE5DF] bg-white ${
                        !canIncrease ? 'opacity-35' : ''
                      }`}
                    >
                      <Icon name="add" size={18} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </Card>
        );
      })}
    </>
  );
}
