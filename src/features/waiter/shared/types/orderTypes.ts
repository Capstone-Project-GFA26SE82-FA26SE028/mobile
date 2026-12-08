export type OrderLine = {
  orderItemId: string;
  itemId: string;
  nameSnapshot: string;
  quantity: number;
  unitPriceSnapshot: number;
  cancelledQuantity?: number;
  remainingQuantity?: number;
  lineTotal: number;
  note?: string;
  status: string;
  options: {
    optionId: string;
    name: string;
    quantity: number;
    extraPrice: number;
  }[];
};
export type Order = {
  orderId: string;
  orderNumber: string;
  tableSessionId: string;
  source: string;
  status: string;
  version: string;
  createdAt: string;
  confirmedAt?: string;
  confirmedBy?: string;
  items: OrderLine[];
  totalAmount: number;
};
