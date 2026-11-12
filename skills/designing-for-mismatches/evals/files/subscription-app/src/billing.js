// Billing status comes from the API: { status: "active" | "past_due" | "cancelled", renewsOn, lastFour, failureCode }
export async function getBilling() {
  const res = await fetch("/api/billing");
  return res.json();
}
