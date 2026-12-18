import { useState } from 'react';
import { useLabel } from './use-label';
import { useScanRequest } from './client';
import {
  sample,
  validBarcode,
  type Analysis,
  type Catalog,
  type Diet,
  type Goal,
  type Swap,
} from './index.mjs';

export function useScan(api: string) {
  const [stage, setStage] = useState<'home' | 'review' | 'results'>('home');
  const [barcode, setBarcode] = useState('');
  const [diet, setDiet] = useState<Diet>('none');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogStatus, setCatalogStatus] = useState('');
  const [useCatalog, setUseCatalog] = useState(true);
  const [error, setError] = useState('');
  const { busy, run, cancel } = useScanRequest(api, setError);
  const { resetLabel, photo: readPhoto, ...review } = useLabel(setError);
  const { label, setLabel } = review;
  const [result, setResult] = useState<Analysis | null>(null);
  const [calories, setCalories] = useState<number | null | undefined>();
  const [swaps, setSwaps] = useState<{ swaps: Swap[]; ideas: string[] } | null>(null);

  function photo(...args: Parameters<typeof readPhoto>) {
    setStage('review');
    return readPhoto(...args);
  }

  async function lookup(code: string) {
    setBarcode(code);
    setCatalog(null);
    setCatalogStatus('');
    setUseCatalog(false);
    if (!validBarcode(code)) {
      cancel();
      setError('Enter a valid EAN-8, UPC-A, EAN-13, or ITF-14 barcode.');
      return;
    }
    setStage('review');
    const data = await run<{ catalog: Catalog | null }>('/barcodes/' + code);
    if (data) {
      setCatalog(data.catalog);
      setUseCatalog(Boolean(data.catalog));
      setCatalogStatus(
        data.catalog ? '' : 'No catalog match. You can continue with the package label.',
      );
    }
  }

  function reset() {
    cancel();
    resetLabel();
    setStage('home');
    setBarcode('');
    setDiet('none');
    setCatalog(null);
    setCatalogStatus('');
    setUseCatalog(true);
    setError('');
    setResult(null);
    setCalories(undefined);
    setSwaps(null);
  }

  function startSample(kind: 'match' | 'unknown' | 'conflict' | 'unreadable' = 'match') {
    setDiet(sample.diet);
    setLabel(
      kind === 'unreadable'
        ? ''
        : kind === 'conflict'
          ? sample.label.replace('120', '180')
          : sample.label,
    );
    if (kind === 'unreadable') {
      setError('Unreadable photo. Try another photo or enter the label text.');
      setStage('review');
    } else void lookup(kind === 'unknown' ? '00000000' : sample.barcode);
  }

  const payload = { label, diet, barcode: useCatalog && catalog ? barcode : undefined };
  async function submit() {
    const data = await run<Analysis>('/analysis', payload);
    if (data) {
      setResult(data);
      setStage('results');
      setCalories(undefined);
      setSwaps(null);
    }
  }

  async function calculate(amount: number, unit: string) {
    if (!Number.isFinite(amount) || amount < 0.001 || amount > 100000) {
      setError('Enter a portion between 0.001 and 100,000.');
      return;
    }
    setCalories(undefined);
    const data = await run<{ kcal: number | null }>('/calories', { ...payload, amount, unit });
    if (data) setCalories(data.kcal);
  }

  async function suggest(goal: Goal) {
    setSwaps(null);
    const data = await run<{ swaps: Swap[]; ideas: string[] }>('/swaps', { ...payload, goal });
    if (data) setSwaps(data);
  }

  return {
    stage,
    setStage,
    barcode,
    ...review,
    diet,
    setDiet,
    catalog,
    catalogStatus,
    useCatalog,
    setUseCatalog,
    error,
    setError,
    busy,
    result,
    calories,
    swaps,
    lookup,
    photo,
    reset,
    startSample,
    submit,
    calculate,
    suggest,
  };
}

export type ScanSession = ReturnType<typeof useScan>;
