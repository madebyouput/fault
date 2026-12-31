export function isValidUsername(value) {
  return /^(?=.{3,16}$)[a-z](?:_?[a-z0-9])*$/.test(value);
}
