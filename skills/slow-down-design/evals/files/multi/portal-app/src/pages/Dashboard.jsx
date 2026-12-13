import invoices from "../data/invoices.json";

export default function Dashboard() {
  const unpaid = invoices.filter((i) => !i.paidOn);
  return (
    <main>
      <h1>Dashboard</h1>
      <p>{unpaid.length} unpaid invoices</p>
      <ul>{unpaid.map((i) => <li key={i.id}>{i.customer}: ${i.amount} due {i.dueOn}</li>)}</ul>
    </main>
  );
}
