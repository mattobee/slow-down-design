export async function getMe() {
  const res = await fetch("/api/me", { credentials: "same-origin" });
  if (!res.ok) throw new Error("Could not load profile");
  return res.json();
}
