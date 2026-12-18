import { useState } from 'react';
import { goals, type Analysis, type Goal } from '@scanbite/contracts';
import type { ScanSession } from '@scanbite/contracts/session';

type ResultsProps = {
  scan: ScanSession;
  onAlternative: (barcode: string, method: 'scan' | 'type') => void;
};

function NutritionSummary({ result }: { result: Analysis }) {
  return (
    <div className="rounded-xl bg-white p-4">
      <h2 className="font-bold">Diet fit · {result.diet.fit}</h2>
      <p>
        Market {result.market} · Rules {result.rulesVersion}
      </p>
      {Object.entries(result.diet.evidence).map(
        ([key, ingredients]) =>
          ingredients && (
            <p key={key}>
              {key === 'packageIngredients' ? 'Package' : 'Catalog'} · {ingredients}
            </p>
          ),
      )}

      <details open>
        <summary>Nutrition and evidence</summary>
        <ul>
          {result.findings.map((item) => (
            <li key={item.key + item.basis}>
              {item.key} per {item.basis} ·{' '}
              {item.value === null ? 'Unknown' : `${item.value} ${item.unit}`}
              {item.evidence.map((entry, index) => (
                <small className="ml-2" key={index}>
                  {entry.source} {entry.value} {entry.unit} per {entry.basis}
                </small>
              ))}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function ScanResults({ scan, onAlternative }: ResultsProps) {
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState('servings');
  const [goal, setGoal] = useState<Goal>('addedSugar');

  // Keep portion and goal selections while the user edits the label.
  if (scan.stage !== 'results' || !scan.result) return null;

  return (
    <section className="grid gap-4">
      <NutritionSummary result={scan.result} />

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void scan.calculate(Number(amount), unit);
        }}
      >
        <label>
          Portion
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
          />
        </label>
        <label>
          Unit
          <select value={unit} onChange={(event) => setUnit(event.target.value)}>
            <option>servings</option>
            <option>grams</option>
          </select>
        </label>
        <button disabled={scan.busy}>Calculate calories</button>
      </form>
      {scan.calories !== undefined && (
        <p>
          {scan.calories === null
            ? 'Calories unknown for this portion.'
            : `${Number(scan.calories.toFixed(2))} kcal`}
        </p>
      )}

      <h2 className="text-xl font-bold">AI Food Swaps</h2>
      <label>
        Goal
        <select value={goal} onChange={(event) => setGoal(event.target.value as Goal)}>
          {Object.entries(goals).map(([key, value]) => (
            <option value={key} key={key}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <button disabled={scan.busy} onClick={() => void scan.suggest(goal)}>
        Find alternatives
      </button>
      {scan.swaps?.ideas.map((idea) => (
        <p key={idea}>General food idea · {idea}</p>
      ))}
      {scan.swaps?.swaps.map((item) => (
        <div className="rounded-xl bg-white p-4" key={item.name}>
          <h3 className="font-bold">{item.name}</h3>
          <p>
            {item.from.value} → {item.to.value} {item.to.unit} per {item.to.basis}
          </p>
          <p>{item.explanation}</p>
          <p>
            {item.source} · {String(item.retrievedAt).slice(0, 10)}
          </p>
          <button onClick={() => onAlternative(item.barcode ?? '', 'scan')}>
            Scan this alternative
          </button>
          <button onClick={() => onAlternative(item.barcode ?? '', 'type')}>
            Enter alternative barcode
          </button>
        </div>
      ))}
      <button onClick={() => scan.setStage('review')}>Edit label</button>
    </section>
  );
}
