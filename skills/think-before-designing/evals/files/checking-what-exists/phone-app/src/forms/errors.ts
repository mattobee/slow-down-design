export type FieldError = { field: string; message: string };

export function fieldError(field: string, message: string): FieldError {
  return { field, message };
}
