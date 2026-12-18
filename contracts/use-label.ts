import { useEffect, useRef, useState } from 'react';

const unreadable = 'Unreadable photo. Try another photo or enter the label text.';
type Recognize = (signal: AbortSignal, report: (percent: number) => void) => Promise<string>;

export function useLabel(setError: (message: string) => void) {
  const [label, updateLabel] = useState('');
  // OCR can finish after the user has edited the text. Compare against the latest edit.
  const labelRef = useRef('');
  function setLabel(value: string) {
    labelRef.current = value;
    updateLabel(value);
  }
  const [original, setOriginal] = useState('');
  const [pending, setPending] = useState('');
  const [image, setImage] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const ocr = useRef<AbortController | null>(null);
  useEffect(() => () => ocr.current?.abort(), []);

  function cancelPhoto() {
    ocr.current?.abort();
    ocr.current = null;
    setProgress(null);
  }

  async function photo(uri: string, recognize: Recognize) {
    cancelPhoto();
    const active = new AbortController();
    ocr.current = active;
    setImage(uri);
    setPending('');
    setError('');
    setProgress(0);
    try {
      const text = (
        await recognize(active.signal, (percent) => {
          if (!active.signal.aborted) setProgress(percent);
        })
      ).trim();
      if (active.signal.aborted) return;
      if (!text) throw new Error(unreadable);
      if (labelRef.current.trim() && text !== labelRef.current) setPending(text);
      else {
        setOriginal(text);
        setLabel(text);
      }
    } catch {
      if (!active.signal.aborted) setError(unreadable);
    } finally {
      if (!active.signal.aborted) {
        ocr.current = null;
        setProgress(null);
      }
    }
  }

  function acceptPhotoText() {
    if (!pending) return;
    setOriginal(pending);
    setLabel(pending);
    setPending('');
  }

  function resetLabel() {
    cancelPhoto();
    setLabel('');
    setOriginal('');
    setPending('');
    setImage('');
  }

  return {
    label,
    setLabel,
    original,
    pending,
    setPending,
    image,
    progress,
    cancelPhoto,
    photo,
    acceptPhotoText,
    resetLabel,
  };
}
