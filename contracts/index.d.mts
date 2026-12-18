export type Diet = 'none' | 'vegetarian' | 'vegan';
export type Goal = 'addedSugar' | 'sodium' | 'fiber' | 'protein';
export type Nutrition = {
  key: string;
  value: number;
  unit: string;
  basis: string;
  source?: string;
};
export type Catalog = {
  name: string;
  barcode?: string;
  ingredients?: string | null;
  nutrition: Nutrition[];
  source: string;
  retrievedAt: string | Date;
  market?: string;
};
export type Scan = { barcode: string; diet: Diet; label: string };
export type Analysis = {
  market: string;
  rulesVersion: string;
  diet: { fit: string; evidence: { packageIngredients?: string; catalogIngredients?: string } };
  findings: (Omit<Nutrition, 'value'> & {
    value: number | null;
    status: string;
    evidence: Nutrition[];
  })[];
  nutrition: Nutrition[];
};
export type Swap = {
  name: string;
  barcode?: string;
  from: Nutrition;
  to: Nutrition;
  source?: string;
  retrievedAt?: string | Date;
  explanation?: string;
  improvement: number;
};
export const sample: Scan;
export const goals: Record<Goal, string>;
export function validBarcode(code: string): boolean;
