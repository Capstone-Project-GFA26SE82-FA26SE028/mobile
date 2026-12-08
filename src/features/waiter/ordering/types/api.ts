export type MenuOption = {
  optionId: string;
  optionName: string;
  extraPrice: number;
  canSelect: boolean;
};
export type MenuGroup = {
  optionGroupId: string;
  optionGroupName: string;
  minSelection: number;
  maxSelection: number;
  options: MenuOption[];
};
export type MenuItem = {
  itemId: string;
  itemName: string;
  categoryName: string;
  description?: string;
  imageUrl?: string;
  price: number | null;
  canOrder: boolean;
  unavailableReason?: string;
  optionGroups: MenuGroup[];
};
export type Selection = {
  itemId: string;
  quantity: number;
  note: string;
  options: { optionId: string; quantity: number }[];
};
