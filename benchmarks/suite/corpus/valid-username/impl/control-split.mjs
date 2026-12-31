export function isValidUsername(value) {
  if (typeof value !== "string" || value.length > 16 || value.length < 3) return false;
  return /^[a-z]/.test(value) && value.split("_").every((part) => /^[a-z0-9]+$/.test(part));
}
