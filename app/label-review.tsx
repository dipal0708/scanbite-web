import type { Diet } from '@scanbite/contracts';
import type { ScanSession } from '@scanbite/contracts/session';

type LabelReviewProps = {
  scan: ScanSession;
  onSubmit: () => void;
};

export function LabelReview({ scan, onSubmit }: LabelReviewProps) {
  const { progress } = scan;
  const hasData = scan.label.trim() || (scan.useCatalog && scan.catalog);
  const reading = progress !== null;

  function restoreOriginal() {
    scan.setLabel(scan.original);
    scan.setPending('');
  }

  return (
    <section className="grid gap-3">
      {scan.barcode && <p>Barcode {scan.barcode}</p>}
      {scan.catalogStatus && <p>{scan.catalogStatus}</p>}
      {scan.catalog && (
        <div className="rounded-xl bg-white p-4">
          <h2 className="font-bold">{scan.catalog.name}</h2>
          <p>
            {scan.catalog.source} · {String(scan.catalog.retrievedAt).slice(0, 10)}
          </p>
          <button onClick={() => scan.setUseCatalog(!scan.useCatalog)}>
            {scan.useCatalog ? 'Continue without catalog' : 'Include catalog'}
          </button>
        </div>
      )}

      {scan.image && (
        <img
          src={scan.image}
          alt="Selected food label"
          className="max-h-56 rounded object-contain object-left"
        />
      )}
      {reading && (
        <div>
          <progress max={100} value={progress} aria-label="Reading label" />{' '}
          <button onClick={scan.cancelPhoto}>Cancel OCR</button>
        </div>
      )}
      {scan.pending && (
        <div className="grid gap-2 rounded bg-white p-3">
          <p className="whitespace-pre-wrap">{scan.pending}</p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              scan.setLabel(scan.label + '\n' + scan.pending);
              scan.setPending('');
            }}
          >
            Append to label
          </button>
          <button onClick={scan.acceptPhotoText}>Use new OCR text</button>
          <button onClick={() => scan.setPending('')}>Keep edited text</button>
        </div>
      )}

      <label>
        Package text
        <textarea
          rows={7}
          placeholder={'Ingredients: …\nServing size: … g\nPer serving\n… kcal\nProtein … g'}
          maxLength={12000}
          value={scan.label}
          onChange={(event) => scan.setLabel(event.target.value)}
        />
      </label>
      {scan.original && <button onClick={restoreOriginal}>Restore original OCR text</button>}
      <label>
        Diet preference
        <select value={scan.diet} onChange={(event) => scan.setDiet(event.target.value as Diet)}>
          <option value="none">No preference</option>
          <option value="vegetarian">Vegetarian</option>
          <option value="vegan">Vegan</option>
        </select>
      </label>
      <p>
        Use a separate line for each value and include “per serving” or “per 100 g”. Check the
        serving size and ingredients before saving.
      </p>
      <button
        className="primary"
        disabled={scan.busy || reading || Boolean(scan.pending)}
        onClick={onSubmit}
      >
        {hasData ? 'See results' : 'See what’s unknown'}
      </button>
    </section>
  );
}
