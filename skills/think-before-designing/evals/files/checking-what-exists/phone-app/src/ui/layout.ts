export function page(title: string, body: string) {
  return `<!doctype html><title>${title}</title><main>${body}</main>`;
}
