export type Customer = { id: string; name: string; email: string };

const byId = new Map<string, Customer>();

export function addCustomer(c: Customer) {
  byId.set(c.id, c);
}

export function getCustomer(id: string): Customer | undefined {
  return byId.get(id);
}
