'use client';

import { useState } from 'react';
import { useScan, type ScanSession } from '@scanbite/contracts/session';
import { Camera, type CameraMode } from './camera';
import { LabelReview } from './label-review';
import { ScanResults } from './scan-results';
import { useLabelPhoto } from './use-label-photo';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const titles = {
  home: 'Read the label',
  review: 'Review the label',
  results: 'Your results',
};

function SampleMenu({ scan }: { scan: ScanSession }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button className="primary" onClick={() => scan.setStage('review')}>
        Enter label text
      </button>
      <button onClick={() => scan.startSample()}>Try a sample</button>
      <select
        aria-label="Other sample scenarios"
        value=""
        onChange={(event) =>
          scan.startSample(event.target.value as 'unknown' | 'unreadable' | 'conflict')
        }
      >
        <option value="" disabled>
          Other samples
        </option>
        <option value="unknown">Unknown barcode</option>
        <option value="unreadable">Unreadable photo</option>
        <option value="conflict">Conflicting information</option>
      </select>
    </div>
  );
}

export default function Home() {
  const scan = useScan(API_URL);
  const selectFile = useLabelPhoto(scan);
  const [typed, setTyped] = useState('');
  const [showBarcode, setShowBarcode] = useState(false);
  const [camera, setCamera] = useState<CameraMode | null>(null);

  function reset() {
    setCamera(null);
    setTyped('');
    setShowBarcode(false);
    scan.reset();
  }

  function startAlternative(barcode: string, method: 'scan' | 'type') {
    scan.reset();
    setTyped(barcode);
    setShowBarcode(true);
    setCamera(method === 'scan' ? 'barcode' : null);
  }

  function cameraUnavailable() {
    scan.setError('Camera unavailable. Use a file or type the barcode.');
    setCamera(null);
    setShowBarcode(true);
  }

  function submitReview() {
    setCamera(null);
    void scan.submit();
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-5 py-9">
      <header>
        <p className="font-bold tracking-wide text-emerald-800">ScanBite</p>
        <h1 className="text-4xl font-bold">{titles[scan.stage]}</h1>
      </header>
      {scan.error && (
        <p role="alert" className="rounded bg-amber-100 p-3">
          {scan.error}
        </p>
      )}
      {scan.busy && <p role="status">Contacting ScanBite…</p>}

      {scan.stage !== 'results' && (
        <section
          className="grid gap-3 rounded-2xl border border-emerald-900/20 bg-white/60 p-5"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            selectFile(event.dataTransfer.files[0]);
          }}
        >
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setCamera('barcode')}>Scan barcode</button>
            <button onClick={() => setShowBarcode(!showBarcode)}>Type barcode</button>
            <button onClick={() => setCamera('photo')}>Take label photo</button>
          </div>
          <label>
            Upload label photo or drop it here
            <input
              aria-label="Upload label photo"
              type="file"
              accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
              onChange={(event) => {
                selectFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
          {scan.stage === 'home' && <SampleMenu scan={scan} />}

          {showBarcode && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void scan.lookup(typed.trim());
              }}
            >
              <label>
                Barcode
                <input
                  inputMode="numeric"
                  value={typed}
                  maxLength={14}
                  onChange={(event) => setTyped(event.target.value)}
                />
              </label>
              <button disabled={scan.busy}>Look up</button>
            </form>
          )}
          {camera && (
            <Camera
              key={camera}
              mode={camera}
              onBarcode={(value) => {
                setTyped(value);
                setCamera(null);
                void scan.lookup(value);
              }}
              onPhoto={(photo) => {
                setCamera(null);
                selectFile(photo);
              }}
              onUnavailable={cameraUnavailable}
              onClose={() => setCamera(null)}
            />
          )}
        </section>
      )}

      {scan.stage === 'review' && <LabelReview scan={scan} onSubmit={submitReview} />}
      <ScanResults scan={scan} onAlternative={startAlternative} />
      {scan.stage !== 'home' && <button onClick={reset}>Start over</button>}
    </main>
  );
}
