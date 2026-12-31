const letter = (c) => c >= "a" && c <= "z";
const digit = (c) => c >= "0" && c <= "9";
export function isValidUsername(value) {
  if (typeof value !== "string" || value.length < 3 || value.length > 16) return false;
  if (!letter(value[0])) return false;
  let previous = "";
  for (const c of value) {
    if (!letter(c) && !digit(c) && !(c === "_" && previous !== "_")) return false;
    previous = c;
  }
  return previous !== "_";
}
