export function isValidUsername(value) {
  if (typeof value !== "string" || value.length < 3 || value.length > 16) return false;
  return /^[a-z](?:_?[a-z0-9])*$/.test(value);
}
