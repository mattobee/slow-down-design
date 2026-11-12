export type Order = { id: string; customerId: string; totalCents: number; placed: Date };

export function totalFor(orders: Order[]): number {
  return orders.reduce((n, o) => n + o.totalCents, 0);
}
