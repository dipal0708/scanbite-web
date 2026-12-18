export const sample = {
  barcode: '4006381333931',
  diet: 'vegan',
  label: 'Ingredients: oats, raisins\n120 kcal per serving\nServing size: 30 g',
};
export const goals = {
  addedSugar: 'Less added sugar',
  sodium: 'Less sodium',
  fiber: 'More fiber',
  protein: 'More protein',
};

export function validBarcode(code) {
  if (typeof code !== 'string' || !/^(?:\d{8}|\d{12,14})$/.test(code)) return false;
  const total = [...code.slice(0, -1)]
    .reverse()
    .reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 1 : 3), 0);
  return (10 - (total % 10)) % 10 === Number(code.at(-1));
}
