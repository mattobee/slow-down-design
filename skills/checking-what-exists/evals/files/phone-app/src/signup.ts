export type SignupInput = { name: string; email: string; phone: string };

export function readSignup(form: FormData): SignupInput {
  return {
    name: String(form.get("name") ?? "").trim(),
    email: String(form.get("email") ?? "").trim(),
    phone: String(form.get("phone") ?? ""),
  };
}
