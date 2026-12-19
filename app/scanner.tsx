import { useEffect, useRef, useState } from 'react';
import { useScan } from '@scanbite/contracts/session';
import { validBarcode, type Analysis } from '@scanbite/contracts';
import {
  ScanBarcode,
  Camera as CameraIcon,
  ImageUp,
  Keyboard,
  ArrowRight,
  TextSearch,
  Salad,
  Leaf,
  ScanLine,
  LoaderCircle,
} from 'lucide-react';
import { Camera, type CameraMode } from './camera';
import { recognizeLabel } from './use-label-photo';
import { LabelReview } from './label-review';
import { apiURL, request, compress, useAction, type SavedScan, type User } from './api';
import type { Navigate } from './page';
import { Status } from './ui';

const modes = {
  barcode: ['Barcode', ScanBarcode],
  photo: ['Food photo', Salad],
  label: ['Nutrition label', TextSearch],
  ingredients: ['Ingredients', Leaf],
} as const;
type Mode = keyof typeof modes;
export default function Scanner({
  user,
  edit,
  upload,
  go,
}: {
  user: User | null;
  edit?: SavedScan;
  upload: boolean;
  go: Navigate;
}) {
  const scan = useScan(apiURL),
    task = useAction();
  const [mode, choose] = useState<Mode>(upload ? 'label' : 'barcode'),
    [source, setSource] = useState(edit?.source || 'manual');
  const [camera, setCamera] = useState<CameraMode | null>(null),
    [typed, type] = useState(''),
    [manual, showManual] = useState(false);
  const [name, setName] = useState(edit?.name || ''),
    [brand, setBrand] = useState(edit?.brand || ''),
    [category, setCategory] = useState(edit?.category || '');
  const [photos, setPhotos] = useState<string[]>([]),
    [confidence, confidenceIs] = useState<number>(),
    [drag, dragging] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    retry = useRef({ body: '', id: '' }),
    alive = useRef(true);
  const { setStage, setLabel, setDiet, lookup } = scan;
  useEffect(() => {
    alive.current = true;
    const diets = user?.preferences.dietary.map((s) => s.toLowerCase());
    setDiet(
      edit?.diet ||
        (diets?.includes('vegan')
          ? 'vegan'
          : diets?.includes('vegetarian')
            ? 'vegetarian'
            : 'none'),
    );
    if (edit) {
      setStage('review');
      setLabel(edit.label);
      if (edit.barcode) void lookup(edit.barcode);
    }
    const pause = () => {
      if (document.hidden) setCamera(null);
    };
    document.addEventListener('visibilitychange', pause);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', pause);
    };
    // Only hydrate on mount. Navigation gives each new scan its own component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reviewing = scan.stage === 'review';
  const pending = task.busy || scan.busy || scan.progress !== null;
  function barcode(code: string) {
    type(code);
    setCamera(null);
    if (source !== 'photo') setSource('barcode');
    void scan.lookup(code.trim());
  }
  function photo(file?: Blob) {
    if (!file || pending) return;
    setCamera(null);
    void task.run(
      async () => {
        const url = await compress(file, mode === 'photo' ? 1280 : 2200);
        if (!alive.current) return;
        if (mode === 'barcode') {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const result = await new BrowserMultiFormatReader()
            .decodeFromImageUrl(url)
            .catch(() => null);
          if (!alive.current) return;
          if (result && validBarcode(result.getText())) {
            barcode(result.getText());
            return;
          }
          showManual(true);
          throw Error(
            'No readable barcode. Try another angle, enter the digits or select Nutrition label.',
          );
        }
        if (mode === 'photo') {
          if (!user) throw Error('Log in to use food photo estimates.');
          const data = await request<{ label: string; name: string }>('/scans/upload', {
            image: url.split(',')[1],
          });
          if (!alive.current) return;
          setName((n) => n || data.name);
          setSource('photo');
          await scan.photo(url, async () => data.label);
        } else {
          if (source !== 'photo') setSource(mode);
          confidenceIs(undefined);
          void scan.photo(url, async (signal, report) => {
            const text = await recognizeLabel(url, signal, report, confidenceIs);
            return mode === 'ingredients' && text.trim()
              ? 'Ingredients: ' +
                  text
                    .replace(/^\s*ingredients\s*:?/i, '')
                    .replace(/\s+/g, ' ')
                    .trim()
              : text;
          });
        }
        setPhotos((p) => [...p.slice(-3), url]);
      },
      '',
      false,
    );
  }
  function save() {
    if (pending) return;
    void task.run(async () => {
      const catalog = scan.useCatalog ? scan.catalog : null;
      const payload = {
        label: scan.label,
        diet: scan.diet,
        barcode: catalog ? scan.barcode : undefined,
      };
      const body = {
        ...payload,
        name: name.trim() || catalog?.name || 'Food label',
        brand: brand || catalog?.brand,
        category: category || catalog?.category,
        source,
      };
      const key = JSON.stringify(body);
      if (key !== retry.current.body) retry.current = { body: key, id: crypto.randomUUID() };
      const item = user
        ? await request<SavedScan>('/scans/review', { ...body, requestId: retry.current.id })
        : {
            ...body,
            id: '',
            createdAt: new Date().toISOString(),
            favourite: false,
            imageUrl: catalog?.imageUrl,
            analysis: await request<Analysis>('/analysis', payload),
          };
      if (alive.current) go('analysis', item);
    });
  }
  const food = mode === 'photo';
  const capture = (
    <div className="stack">
      <div className="modes">
        {(Object.keys(modes) as Mode[]).map((key) => {
          const [title, Icon] = modes[key];
          return (
            <button
              key={key}
              aria-pressed={key === mode}
              disabled={pending}
              onClick={() => {
                choose(key);
                task.setError('');
                setCamera(null);
              }}
            >
              <Icon />
              {title}
            </button>
          );
        })}
      </div>
      {food && (
        <p className="info">
          {user
            ? 'Choosing a food photo sends it to Gemini for an estimate. Only the reviewed values are saved.'
            : 'Log in to estimate meals from photos. Label recognition works as a guest.'}
        </p>
      )}
      <div className={reviewing ? 'stack' : 'capture-grid ' + (upload ? 'upload' : '')}>
        {camera ? (
          <Camera
            mode={camera}
            key={camera}
            onBarcode={barcode}
            onPhoto={photo}
            onClose={() => setCamera(null)}
            onUnavailable={() => {
              setCamera(null);
              showManual(true);
              scan.setError('Camera unavailable. Upload a photo or type the barcode instead.');
            }}
          />
        ) : (
          <section className={'scanner-card ' + (reviewing ? 'small' : '')}>
            {!reviewing && (
              <div className="art">
                <img src="/food.jpg" alt="" />
                <div aria-hidden="true" className="target">
                  <i />
                  <i />
                  <i />
                  <i />
                  <b />
                </div>
              </div>
            )}
            <div className="stack">
              <h2>{mode === 'barcode' ? 'Scan a barcode' : 'Take a photo'}</h2>
              {!reviewing && (
                <p>
                  {mode === 'barcode'
                    ? 'Line up the barcode inside the frame.'
                    : 'Keep your subject well lit and in focus.'}
                </p>
              )}
              <button
                className="primary"
                disabled={pending || (food && !user)}
                onClick={() => setCamera(mode === 'barcode' ? 'barcode' : 'photo')}
              >
                <CameraIcon />
                Open camera
              </button>
            </div>
          </section>
        )}
        <section
          className={'drop ' + (drag ? 'drag' : '')}
          onDragOver={(e) => {
            e.preventDefault();
            dragging(true);
          }}
          onDragLeave={() => dragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            dragging(false);
            photo(e.dataTransfer.files[0]);
          }}
        >
          <div className="upload-icon">
            <ImageUp />
          </div>
          <h2>{reviewing ? 'Add another image' : 'Upload an image'}</h2>
          <p>Drop a {modes[mode][0].toLowerCase()} here or choose a file.</p>
          <input
            type="file"
            aria-label="Upload label photo"
            ref={input}
            hidden
            disabled={pending || (food && !user)}
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            onChange={(e) => {
              photo(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            className="outline"
            disabled={pending || (food && !user)}
            onClick={() => input.current?.click()}
          >
            Browse files
          </button>
          <small>JPG, PNG, WebP or HEIC · Up to 20 MB</small>
        </section>
      </div>
      {!reviewing && (
        <>
          <div className="manual row">
            <button disabled={pending} onClick={() => showManual(!manual)}>
              <Keyboard />
              Type barcode
            </button>
            <span />
            <button
              disabled={pending}
              onClick={() => {
                setCamera(null);
                setStage('review');
              }}
            >
              <TextSearch />
              Enter label text
            </button>
          </div>
          {manual && (
            <form
              className="card row"
              onSubmit={(e) => {
                e.preventDefault();
                barcode(typed);
              }}
            >
              <label className="grow">
                Barcode
                <input
                  inputMode="numeric"
                  value={typed}
                  required
                  maxLength={14}
                  onChange={(e) => type(e.target.value)}
                  placeholder="Enter all barcode digits"
                />
              </label>
              <button className="dark-btn" disabled={pending}>
                Look up <ArrowRight />
              </button>
            </form>
          )}
          {process.env.NODE_ENV === 'development' && (
            <details>
              <summary>Development samples</summary>
              {(['match', 'unknown', 'conflict', 'unreadable'] as const).map((k) => (
                <button key={k} onClick={() => scan.startSample(k)}>
                  {k}
                </button>
              ))}
            </details>
          )}
        </>
      )}
    </div>
  );
  return (
    <div className="stack">
      <Status state={task} />
      {scan.error && (
        <p className="error" role="alert">
          {scan.error}
        </p>
      )}
      {(scan.busy || task.busy) && (
        <p className="row" role="status">
          <LoaderCircle className="spin" /> {food ? 'Reviewing photo…' : 'Working…'}
        </p>
      )}
      {reviewing ? (
        <div className="columns">
          <section className="card stack">
            <div className="between">
              <h2>Review label</h2>
              <button className="link" onClick={() => go('scan')}>
                Start over
              </button>
            </div>
            {source === 'photo' && (
              <p className="info">Photo estimate · Check both portion weight and calories.</p>
            )}
            <label>
              Product name
              <input
                maxLength={200}
                value={name}
                placeholder={scan.catalog?.name || 'Food label'}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="fields">
              <label>
                Brand
                <input
                  maxLength={160}
                  placeholder={scan.catalog?.brand}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
              </label>
              <label>
                Category
                <input
                  maxLength={120}
                  value={category}
                  placeholder={scan.catalog?.category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </label>
            </div>
            {confidence != null && (
              <p>OCR confidence {Math.round(confidence)}% · Verify all numbers</p>
            )}
            {photos.length > 1 && (
              <div className="row">
                {photos.slice(0, -1).map((p, i) => (
                  <a key={i} href={p} download={'label-' + i + '.jpg'}>
                    <img src={p} alt="Earlier label" className="thumb" />
                  </a>
                ))}
              </div>
            )}
            <LabelReview scan={{ ...scan, busy: scan.busy || task.busy }} onSubmit={save} />
            <small>
              {user ? 'Saving a scan does not add it to your diary.' : 'Guest scans are not saved.'}
            </small>
          </section>
          {capture}
        </div>
      ) : (
        capture
      )}
      {!reviewing && (
        <div className="tip row">
          <ScanLine />
          <span>
            {user
              ? 'Scans go to history. Only confirmed servings go to your diary.'
              : 'Guest mode · Log in to save scans and track meals.'}
          </span>
        </div>
      )}
    </div>
  );
}
