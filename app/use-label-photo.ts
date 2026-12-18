import { useEffect } from 'react';
import type { ScanSession } from '@scanbite/contracts/session';

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPE = /^(image\/(jpeg|png|heif|heic)|application\/octet-stream)$/;

async function recognizeLabel(url: string, signal: AbortSignal, report: (percent: number) => void) {
  const { createWorker } = await import('tesseract.js');
  if (signal.aborted) return '';

  const worker = await createWorker('eng', 1, {
    logger(event) {
      if (event.status === 'recognizing text') report(Math.round(event.progress * 100));
    },
  });

  // Cancellation can happen while the English recognition data is loading.
  if (signal.aborted) {
    await worker.terminate();
    return '';
  }
  const terminate = () => {
    void worker.terminate();
  };
  signal.addEventListener('abort', terminate, { once: true });
  try {
    const result = await worker.recognize(url);
    return result.data.text;
  } finally {
    signal.removeEventListener('abort', terminate);
    if (!signal.aborted) await worker.terminate();
  }
}

export function useLabelPhoto({ image, photo, setError }: ScanSession) {
  useEffect(() => {
    if (image) return () => URL.revokeObjectURL(image);
  }, [image]);

  return function selectFile(file?: Blob) {
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES || (file.type && !IMAGE_TYPE.test(file.type))) {
      setError('Choose a JPEG, PNG, or supported HEIC image under 20 MB.');
      return;
    }

    const url = URL.createObjectURL(file);
    void photo(url, (signal, report) => recognizeLabel(url, signal, report));
  };
}
