import { useEffect, useRef } from 'react';
import { validBarcode } from '@scanbite/contracts';

export type CameraMode = 'barcode' | 'photo';

type CameraProps = {
  mode: CameraMode;
  onBarcode: (barcode: string) => void;
  onPhoto: (photo: Blob) => void;
  onUnavailable: () => void;
  onClose: () => void;
};

function stopStream(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

export function Camera({ mode, onBarcode, onPhoto, onUnavailable, onClose }: CameraProps) {
  const video = useRef<HTMLVideoElement>(null);

  // Editing the label changes the callbacks but should leave the camera running.
  const callbacks = useRef({ onBarcode, onUnavailable });
  useEffect(() => {
    callbacks.current = { onBarcode, onUnavailable };
  }, [onBarcode, onUnavailable]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;

    let active = true;
    let stream: MediaStream | undefined;
    let scanner: { stop(): void } | undefined;

    async function open(preview: HTMLVideoElement) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      if (!active) {
        stopStream(stream);
        return;
      }
      if (mode === 'photo') {
        preview.srcObject = stream;
        await preview.play();
        return;
      }

      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import('@zxing/browser'),
        import('@zxing/library'),
      ]);
      if (!active) return;

      const formats = [
        BarcodeFormat.EAN_8,
        BarcodeFormat.EAN_13,
        BarcodeFormat.UPC_A,
        BarcodeFormat.ITF,
      ];
      const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, formats]]);
      const reader = new BrowserMultiFormatReader(hints);
      scanner = await reader.decodeFromStream(stream, preview, (result) => {
        const value = result?.getText();
        if (!active || !value || !validBarcode(value)) return;
        active = false;
        callbacks.current.onBarcode(value);
      });
      if (!active) scanner.stop();
    }

    void open(element).catch(() => {
      if (active) callbacks.current.onUnavailable();
    });

    return () => {
      active = false;
      scanner?.stop();
      if (stream) stopStream(stream);
      element.srcObject = null;
    };
  }, [mode]);

  function capture() {
    const element = video.current;
    if (!element?.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext('2d')?.drawImage(element, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (video.current !== element) return;
        if (blob) onPhoto(blob);
        else onUnavailable();
      },
      'image/jpeg',
      0.9,
    );
  }

  return (
    <div className="stack">
      <div className="preview">
        <video ref={video} muted playsInline />
        <div aria-hidden="true" className="target">
          <i />
          <i />
          <i />
          <i />
          <b />
        </div>
      </div>
      {mode === 'photo' && (
        <button className="primary" onClick={capture}>
          Capture photo
        </button>
      )}
      <button className="outline" onClick={onClose}>
        Close camera
      </button>
    </div>
  );
}
