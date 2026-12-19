import { useState, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles,
  Heart,
  ScanLine,
  Pencil,
  Plus,
  Scale,
  Barcode,
  ArrowRight,
  Check,
} from 'lucide-react';
import { goals, type Goal, type Nutrition, type Swap } from '@scanbite/contracts';
import {
  request,
  fmt,
  day,
  nutrientName,
  useData,
  useAction,
  type SavedScan,
  type User,
  type HistoryPage,
} from './api';
import { Status, Loading, LoadError, Modal } from './ui';
import type { Navigate } from './page';

export function Thumbnail({ item }: { item: SavedScan }) {
  return item.imageUrl ? (
    <img className="thumb" alt="" referrerPolicy="no-referrer" src={item.imageUrl} loading="lazy" />
  ) : (
    <span className="thumb">
      <Barcode />
    </span>
  );
}
export function HeartButton({
  item,
  update,
}: {
  item: SavedScan;
  update?: (s: SavedScan) => void;
}) {
  const state = useAction();
  function flip() {
    void state.run(async () => {
      const result = await (item.favourite
        ? request<SavedScan>('/favourites/' + item.id, undefined, 'DELETE')
        : request<SavedScan>('/favourites', { scanId: item.id }));
      update?.(result);
    });
  }
  return (
    <>
      <button
        className="icon heart"
        aria-pressed={item.favourite}
        aria-label={item.favourite ? 'Remove from favourites' : 'Save to favourites'}
        disabled={state.busy}
        onClick={flip}
      >
        <Heart fill={item.favourite ? 'currentColor' : 'none'} />
      </button>
      <Status state={state} />
    </>
  );
}
function Comparison({ base, name, other }: { base: SavedScan; name: string; other: Nutrition[] }) {
  const common = base.analysis.nutrition.flatMap((a) => {
    const b = other.find((n) => n.key === a.key && n.basis === a.basis && n.unit === a.unit);
    return b ? [{ a, b }] : [];
  });
  return (
    <div className="overflow-x-auto">
      {common.length ? (
        <table>
          <thead>
            <tr>
              <th>Nutrient</th>
              <th>{base.name}</th>
              <th>{name}</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {common.map(({ a, b }) => (
              <tr key={a.key + a.basis}>
                <td>
                  {nutrientName(a.key)}
                  <small> / {a.basis}</small>
                </td>
                <td>
                  {fmt(a.value)} {a.unit}
                </td>
                <td>
                  {fmt(b.value)} {b.unit}
                </td>
                <td>
                  {b.value > a.value ? '+' : ''}
                  {fmt(b.value - a.value)} {a.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No shared measurement basis. Check both labels.</p>
      )}
      <small>Servings may differ in size. Compare equal weights where possible.</small>
    </div>
  );
}
export function SmartSwap({ item, go }: { item: SavedScan; go: Navigate }) {
  const [goal, setGoal] = useState<Goal>('protein'),
    [data, set] = useState<{ swaps: Swap[]; ideas: string[]; notice?: string }>();
  const action = useAction();
  return (
    <section className="swap card stack">
      <div className="between">
        <div>
          <h2 className="row">
            <Sparkles />
            Smart Swap
          </h2>
          <p>Compare {item.name} with alternatives for your goal.</p>
        </div>
        <img className="snack" alt="" src="/swap.jpg" loading="lazy" />
      </div>
      <div className="row">
        <select
          aria-label="Goal"
          className="grow"
          value={goal}
          disabled={action.busy}
          onChange={(e) => {
            set(undefined);
            setGoal(e.target.value as Goal);
          }}
        >
          {Object.entries(goals).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
        <button
          className="dark-btn"
          disabled={action.busy}
          onClick={() =>
            void action.run(
              async () => {
                set(
                  await (item.id
                    ? request('/recommendations/smart-swap', { scanId: item.id, goal })
                    : request('/swaps', {
                        label: item.label,
                        barcode: item.barcode,
                        diet: item.diet,
                        goal,
                      })),
                );
              },
              '',
              false,
            )
          }
        >
          {action.busy ? 'Comparing…' : 'Find alternatives'}
          <ArrowRight />
        </button>
      </div>
      <Status state={action} />
      {data && !data.swaps.length && <p>No verified comparison for this goal.</p>}
      {data?.ideas.map((idea) => (
        <p key={idea}>Food idea · {idea}</p>
      ))}
      {data?.swaps.map((s) => (
        <article className="stack card" key={s.name + s.barcode}>
          <h3>{s.name}</h3>
          <p>
            {s.from.value} → {s.to.value} {s.to.unit} {nutrientName(s.to.key).toLowerCase()} per{' '}
            {s.to.basis}
          </p>
          <p>{s.explanation}</p>
          <small>
            {s.source} {String(s.retrievedAt || '').slice(0, 10)}
          </small>
          <details>
            <summary>Compare</summary>
            <Comparison base={item} name={s.name} other={s.nutrition || [s.to]} />
          </details>
          <button className="outline" onClick={() => go('scan')}>
            Scan this alternative
          </button>
          {s.barcode && (
            <button
              className="link"
              onClick={() =>
                go('scan', {
                  ...item,
                  source: 'barcode',
                  name: s.name,
                  brand: undefined,
                  label: '',
                  barcode: s.barcode,
                  category: undefined,
                })
              }
            >
              Look up {s.barcode}
            </button>
          )}
        </article>
      ))}
      {data?.notice && <small>{data.notice}</small>}
    </section>
  );
}

function Portion({ item, go }: { item: SavedScan; go: Navigate }) {
  const [mode, choose] = useState('servings'),
    [amount, set] = useState('1'),
    [date, setDate] = useState(day());
  const [added, mark] = useState(false);
  const [preview, show] = useState<Record<string, number | null>>();
  const key = useRef({ body: '', id: '' }),
    state = useAction();
  const { nutrition, findings } = item.analysis;
  const liquid = nutrition.some(
    (n) => n.basis === '100ml' || n.key === 'servingVolume' || n.key === 'packageVolume',
  );
  const pack = nutrition.find((n) => n.key === (liquid ? 'packageVolume' : 'packageWeight'));
  const serving = nutrition.find((n) => n.key === (liquid ? 'servingVolume' : 'servingWeight'));
  const options = [
    ['servings', 'Per serving'],
    ...(liquid
      ? [
          ['100ml', 'Per 100 ml'],
          ['millilitres', 'Custom ml'],
        ]
      : [
          ['100g', 'Per 100 g'],
          ['grams', 'Custom grams'],
        ]),
    ...(pack ? [['pack', 'Entire pack']] : []),
  ];
  const payload = {
    amount:
      mode === 'pack' ? pack?.value : mode === '100g' || mode === '100ml' ? 100 : Number(amount),
    unit:
      mode === 'servings'
        ? 'servings'
        : mode === '100ml' || mode === 'millilitres' || (mode === 'pack' && liquid)
          ? 'millilitres'
          : 'grams',
  };
  const base = mode === 'servings' ? 'serving' : mode;
  const controls = mode === 'grams' || mode === 'millilitres' || mode === 'servings';
  function reset() {
    show(undefined);
    state.setError('');
    mark(false);
  }
  function calculate() {
    void state.run(
      async () => {
        if (!payload.amount || payload.amount < 0.001 || payload.amount > 100000)
          throw Error('Choose a positive portion.');
        if (item.id)
          show(
            (
              await request<{ totals: Record<string, number | null> }>(
                '/scans/history/' + item.id + '/portion',
                payload,
              )
            ).totals,
          );
        else
          show({
            energy: (
              await request<{ kcal: number | null }>('/calories', {
                ...payload,
                barcode: item.barcode,
                diet: item.diet,
                label: item.label,
              })
            ).kcal,
          });
      },
      '',
      false,
    );
  }
  const rows = preview
    ? Object.entries(preview).map(([key, value]) => ({
        key,
        value,
        unit: nutrition.find((n) => n.key === key)?.unit || '',
      }))
    : nutrition.filter((n) => n.basis === base && !/(Weight|Volume)$/.test(n.key));
  const needsPreview =
    mode === 'pack' ||
    mode === 'millilitres' ||
    mode === 'grams' ||
    (mode === 'servings' && Number(amount) !== 1);
  function add() {
    void state.run(async () => {
      const data = { ...payload, date, scanId: item.id };
      if (key.current.body !== JSON.stringify(data))
        key.current = { body: JSON.stringify(data), id: crypto.randomUUID() };
      await request('/diary', { ...data, requestId: key.current.id });
      mark(true);
    });
  }
  return (
    <section className="card stack">
      <div className="between">
        <h2>Nutrition</h2>
        {serving && (
          <small>
            1 serving · {serving.value} {serving.unit}
          </small>
        )}
      </div>
      <div className="row">
        <label className="grow">
          Portion
          <select
            value={mode}
            disabled={state.busy}
            onChange={(e) => {
              reset();
              choose(e.target.value);
              set('1');
            }}
          >
            {options.map(([k, title]) => (
              <option key={k} value={k}>
                {title}
              </option>
            ))}
          </select>
        </label>
        {controls && (
          <label>
            Quantity
            <input
              className="qty"
              disabled={state.busy}
              value={amount}
              type="number"
              min=".001"
              step="any"
              max="100000"
              onChange={(e) => {
                reset();
                set(e.target.value);
              }}
            />
          </label>
        )}
      </div>
      <button className="outline" disabled={state.busy} onClick={calculate}>
        Calculate calories
      </button>
      {needsPreview && !preview ? (
        <p>Calculate to see this portion.</p>
      ) : (
        <div className="facts">
          {rows
            .filter((n) => n.value != null || n.key === 'energy')
            .map((n) => (
              <div key={n.key}>
                <small>{nutrientName(n.key)}</small>
                <strong>
                  {fmt(n.value)} <small>{n.unit}</small>
                </strong>
              </div>
            ))}
          {!rows.length && mode === 'servings' && item.servingKcal != null ? (
            <div>
              <small>Calories</small>
              <strong>
                {fmt(item.servingKcal)} <small>kcal</small>
              </strong>
            </div>
          ) : (
            !rows.length && (
              <p>No reported values on this basis. Try calculating from the other measurements.</p>
            )
          )}
        </div>
      )}
      {preview?.energy === null && <p>Calories unknown for this portion.</p>}
      <details>
        <summary>All values and evidence</summary>
        {findings
          .filter((f) => f.evidence.length > 0)
          .map((f) => (
            <div className="line" key={f.key + f.basis}>
              <strong>
                {nutrientName(f.key)} · {f.basis}
              </strong>
              {f.value === null && <p>Conflicting evidence · Unknown</p>}
              {f.evidence.map((n, i) => (
                <p key={i}>
                  {n.source} · {n.value} {n.unit} per {n.basis}
                </p>
              ))}
            </div>
          ))}
        <p>Missing values are unknown. Check the package before logging.</p>
      </details>
      <Status state={state} />
      {item.id &&
        (added ? (
          <button className="success row" onClick={() => go('diary')}>
            <Check />
            Added to diary · View diary
          </button>
        ) : (
          <>
            <label>
              Diary date
              <input
                type="date"
                value={date}
                max={day()}
                onChange={(e) => setDate(e.target.value)}
                disabled={state.busy}
              />
            </label>
            <button
              className="primary"
              disabled={
                state.busy ||
                !date ||
                !payload.amount ||
                payload.amount < 0.001 ||
                preview?.energy === null ||
                (needsPreview && !preview)
              }
              onClick={add}
            >
              <Plus />
              Add to food diary
            </button>
          </>
        ))}
    </section>
  );
}
function Assessment({ item }: { item: SavedScan }) {
  const { diet, assessment, ingredients, healthScore, rulesVersion, market } = item.analysis;
  return (
    <section className="card stack">
      <div className="between">
        <h2>Health score</h2>
        {healthScore == null ? (
          <small>Insufficient evidence</small>
        ) : (
          <div className="score-ring">
            <svg viewBox="0 0 100 100">
              <circle cx={50} cy={50} r={43} fill="none" stroke="var(--line)" strokeWidth={9} />
              <motion.circle
                cx={50}
                cy={50}
                r={43}
                fill="none"
                stroke="#47a663"
                strokeLinecap="round"
                strokeWidth={9}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: healthScore / 100 }}
              />
            </svg>
            <strong>{healthScore}</strong>
          </div>
        )}
      </div>
      {assessment && (
        <>
          {[...assessment.positives, ...assessment.concerns, ...assessment.limitations].map((v) => (
            <p key={v}>{v}</p>
          ))}
          <small>{assessment.method}</small>
        </>
      )}
      <h3>Ingredients</h3>
      {Object.entries(diet.evidence).map(([key, text]) =>
        text ? (
          <p key={key}>
            {key === 'packageIngredients' ? 'Package' : 'Catalog'} · {text}
          </p>
        ) : null,
      )}
      <p>Diet fit · {diet.fit}</p>
      {ingredients && (
        <>
          <p>
            Vegetarian · {ingredients.vegetarian} / Vegan · {ingredients.vegan}
          </p>
          {(['allergens', 'sweeteners', 'preservatives', 'additives'] as const).map((k) =>
            ingredients[k]?.length ? (
              <p key={k}>
                Potential {k} · {ingredients[k].join(', ')}
              </p>
            ) : null,
          )}
        </>
      )}
      <p className="info">
        Allergen information may be incomplete. Check the package, including cross-contact warnings.
      </p>
      <small>
        Market {market} · Rules {rulesVersion}
      </small>
    </section>
  );
}
export default function Details({
  user,
  item,
  update,
  go,
  swapsOnly,
}: {
  user: User | null;
  item?: SavedScan;
  update: (item: SavedScan) => void;
  go: Navigate;
  swapsOnly: boolean;
}) {
  const history = useData<HistoryPage>('/scans/history?limit=50', !!user);
  const [other, compare] = useState<SavedScan | null>(null);
  const selected = item || history.data?.items[0];
  if (!selected && history.isLoading) return <Loading />;
  if (!selected && history.error)
    return <LoadError retry={history.refetch} error={history.error} />;
  if (!selected)
    return (
      <section className="card stack">
        <h2>Scan your first product</h2>
        <p>Review a label to see nutrition and Smart Swap suggestions.</p>
        <button className="primary" onClick={() => go('scan')}>
          <ScanLine />
          Scan food
        </button>
      </section>
    );
  const s = selected;
  return (
    <div className="stack" key={s.id + s.createdAt}>
      <div className="card between">
        <div className="row">
          <Thumbnail item={s} />
          <div>
            <h2>{s.name}</h2>
            <p>
              {[s.brand, s.source === 'photo' ? 'Estimated from photo' : s.source, s.barcode]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <div className="row">
          {user && <HeartButton item={s} update={update} />}
          <button className="outline" onClick={() => go('scan', s)}>
            <Pencil />
            Edit label
          </button>
          <button className="dark-btn" onClick={() => go('scan')}>
            <ScanLine />
            Scan another
          </button>
        </div>
      </div>
      {swapsOnly ? (
        <SmartSwap item={s} go={go} />
      ) : (
        <div className="columns">
          <div className="stack">
            <Portion item={s} go={go} />
            {user && (
              <label className="card">
                <span className="row">
                  <Scale />
                  Compare products
                </span>
                <select
                  value=""
                  onChange={(e) =>
                    compare(history.data?.items.find((i) => i.id === e.target.value) ?? null)
                  }
                >
                  <option disabled value="">
                    Choose another recent scan
                  </option>
                  {history.data?.items
                    .filter((i) => i.id !== s.id)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} · {new Date(i.createdAt).toLocaleDateString()}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          <div className="stack">
            <Assessment item={s} />
            <SmartSwap item={s} go={go} />
          </div>
        </div>
      )}
      {other && (
        <Modal title="Compare products" onClose={() => compare(null)}>
          <Comparison base={s} name={other.name} other={other.analysis.nutrition} />
        </Modal>
      )}
    </div>
  );
}
