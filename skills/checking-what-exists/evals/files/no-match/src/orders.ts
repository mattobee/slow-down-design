export type Order = { id: string; total: number; paid: boolean };

export function unpaidTotal(orders: Order[]): number {
  return orders.filter((o) => !o.paid).reduce((sum, o) => sum + o.total, 0);
}
