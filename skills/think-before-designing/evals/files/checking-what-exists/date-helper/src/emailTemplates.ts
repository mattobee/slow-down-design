export function welcomeEmail(name: string) {
  return { subject: "Welcome", body: `Hi ${name}, thanks for signing up.` };
}

export function passwordResetEmail(link: string) {
  return { subject: "Reset your password", body: `Use this link: ${link}` };
}
