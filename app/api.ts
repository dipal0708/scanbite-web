import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { Analysis, Diet } from '@scanbite/contracts';

export const apiURL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  '',
);
export type User = {
  id: string;
  fullName: string;
  username: string;
  email: string;
  emailVerified: boolean;
  profile: {
    age?: number;
    gender?: string;
    height?: number;
    weight?: number;
    targetWeight?: number;
    activityLevel?: string;
    avatar?: string;
  };
  preferences: {
    dietary: string[];
    allergies: string[];
    goals: string[];
    language?: string;
    units?: string;
    notifications?: boolean;
    theme?: string;
    calorieTarget?: number;
    nutritionTargets?: Record<string, number>;
    onboarded?: boolean;
  };
};
export type Session = { user: User; accessToken: string };
export type SavedScan = {
  servingKcal?: number | null;
  id: string;
  name: string;
  brand?: string;
  category?: string;
  barcode?: string;
  imageUrl?: string;
  label: string;
  diet: Diet;
  source: string;
  createdAt: string;
  analysis: Analysis;
  favourite: boolean;
};
export type HistoryPage = { items: SavedScan[]; total: number };
export type Summary = {
  totals: Record<string, number>;
  missing: string[];
  waterMl: number;
  weights: { date: string; weight: number }[];
  weekly: { date: string; kcal: number }[];
};
export type Entry = {
  id: string;
  scanId: string | null;
  name: string;
  amount: number;
  unit: string;
  kcal: number;
  date: string;
  estimated: boolean;
};
export const nutrients = {
  energy: 'Calories',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
  fiber: 'Fibre',
  sugar: 'Sugar',
  sodium: 'Sodium',
  saturatedFat: 'Saturated fat',
  addedSugar: 'Added sugar',
  iron: 'Iron',
  calcium: 'Calcium',
  potassium: 'Potassium',
  vitaminD: 'Vitamin D',
  vitaminC: 'Vitamin C',
  servingWeight: 'Serving size',
  servingVolume: 'Serving volume',
  packageVolume: 'Pack volume',
  packageWeight: 'Pack size',
};
export const macros = ['protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as const;
export const nutrientName = (key: string) => nutrients[key as keyof typeof nutrients] ?? key;
export const fmt = (n?: number | null) =>
  n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
export function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
let token = '';
let accountId = '';
let epoch = 0;
let renewing: Promise<User> | null = null;
export function signIn(session: Session) {
  epoch++;
  accountId = session.user.id;
  token = session.accessToken;
  renewing = null;
  return session.user;
}
export function forget() {
  epoch++;
  token = '';
  accountId = '';
  renewing = null;
  window.dispatchEvent(new Event('signed-out'));
}
export function renew() {
  const version = epoch;
  if (!renewing)
    renewing = request<Session>('/auth/refresh', {}, 'POST', false)
      .then((s) => {
        if (version !== epoch) throw Error('Session changed.');
        if (accountId && accountId !== s.user.id) {
          forget();
          throw Error('Account changed. Sign in again.');
        }
        accountId = s.user.id;
        token = s.accessToken;
        return s.user;
      })
      .catch((err) => {
        if (version === epoch && err.status === 401 && token) forget();
        throw err;
      })
      .finally(() => {
        if (version === epoch) renewing = null;
      });
  return renewing;
}
export async function request<T>(
  path: string,
  data?: object,
  method = data ? 'POST' : 'GET',
  retry = true,
): Promise<T> {
  const sent = token,
    version = epoch;
  let response: Response;
  try {
    const web = sent || path.startsWith('/auth/');
    response = await fetch(apiURL + path, {
      method,
      credentials: web ? 'include' : 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(65000),
      headers: {
        ...(web ? { 'X-Client': 'web' } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
        ...(sent ? { Authorization: 'Bearer ' + sent } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw Error('Unable to reach ScanBite. Check your connection and try again.');
  }
  if (version !== epoch) throw Error('Session changed.');
  if (response.status === 401 && sent && retry) {
    if (sent === token) await renew();
    if (version !== epoch || !token) throw Error('Sign in again.');
    return request(path, data, method, false);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const msg =
      response.status === 429
        ? 'Too many attempts. Wait a minute and try again.'
        : response.status === 404 && path.startsWith('/auth/')
          ? 'Accounts are unavailable on this API. You can still scan as a guest.'
          : body?.message;
    throw Object.assign(
      Error(Array.isArray(msg) ? msg.join(' ') : msg || 'Unable to complete this request.'),
      { status: response.status },
    );
  }
  return body;
}
export function useData<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: [path],
    queryFn: () => request<T>(path),
    enabled,
    staleTime: 20_000,
    refetchInterval: 60_000,
    retry: 1,
  });
}
export function useAction() {
  const client = useQueryClient(),
    pending = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  async function run(action: () => Promise<unknown>, success = '', invalidate = true) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      if (invalidate) void client.invalidateQueries();
      setNotice(success);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.');
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, error, notice, setError, setNotice, run };
}
export async function compress(file: Blob, width: number) {
  if (file.size > 20 * 1024 * 1024 || !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type))
    throw Error('Choose a JPEG, PNG, WebP or supported HEIC under 20 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('This image cannot be read. Try a JPEG or PNG.');
  });
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.87);
}
