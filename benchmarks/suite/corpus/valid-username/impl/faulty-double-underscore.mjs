export function isValidUsername(value) {
  if (typeof value !== "string") return false;
  return /^[a-z][a-z0-9_]{1,14}[a-z0-9]$/.test(value);
}
