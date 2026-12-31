const standard = [{ from: 5000, fee: 0 }, { from: 0, fee: 500 }];
export function shippingFee(subtotalCents, express) {
  return express ? 1200 : standard.find((row) => subtotalCents >= row.from).fee;
}
