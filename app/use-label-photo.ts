export async function recognizeLabel(
  url: string,
  signal: AbortSignal,
  report: (percent: number) => void,
  confidence: (n: number) => void,
) {
  const { createWorker } = await import('tesseract.js');
  if (signal.aborted) return '';

  const worker = await createWorker('eng', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr',
    langPath: '/ocr',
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
    if (!signal.aborted) confidence(result.data.confidence);
    return result.data.text;
  } finally {
    signal.removeEventListener('abort', terminate);
    if (!signal.aborted) await worker.terminate();
  }
}
