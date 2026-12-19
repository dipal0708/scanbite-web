import { useState, useEffect } from 'react';
import { motion, animate, useReducedMotion } from 'motion/react';
import {
  Trash2,
  ArrowRight,
  ChevronRight,
  Droplet,
  Plus,
  Scale,
  Flame,
  Pencil,
  Check,
  ScanLine,
  ImageUp,
  Search,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  Tooltip,
  LineChart,
  Line,
  YAxis,
} from 'recharts';
import type { Navigate, Tab } from './page';
import {
  day,
  fmt,
  macros,
  nutrientName,
  request,
  useAction,
  useData,
  type Summary,
  type User,
  type SavedScan,
  type Entry,
  type HistoryPage,
} from './api';
import { Loading, LoadError, Status } from './ui';
import { HeartButton, SmartSwap, Thumbnail } from './scan-results';

type Props = { user: User; view: Tab; go: Navigate; clearSelection: () => void };
const weekday = (date: string) =>
  new Date(date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' });
function ScanRow({ item, go, remove }: { item: SavedScan; go: Navigate; remove?: () => void }) {
  const kcal =
    item.analysis.nutrition.find((n) => n.key === 'energy' && n.basis === 'serving')?.value ??
    item.servingKcal;
  const score = item.analysis.healthScore;
  return (
    <div className="list-row">
      <button className="item" onClick={() => go('analysis', item)}>
        <Thumbnail item={item} />
        <span>
          <strong>{item.name}</strong>
          <small>
            {[
              item.brand,
              item.source,
              new Date(item.createdAt).toLocaleString(undefined, {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
              }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </span>
        <span className="cal">
          {kcal != null ? (item.source === 'photo' ? '≈ ' : '') + fmt(kcal) + ' kcal' : '—'}
          {score != null && <small>{score}/100</small>}
        </span>
        <ChevronRight />
      </button>
      <HeartButton item={item} />
      {remove && (
        <button className="icon" aria-label={'Delete ' + item.name} onClick={remove}>
          <Trash2 />
        </button>
      )}
    </div>
  );
}
function HistoryList({ go, view, clearSelection }: Props) {
  const fav = view === 'favourites',
    state = useAction();
  const [page, set] = useState(1),
    [filters, filter] = useState(''),
    [range, change] = useState('');
  const query = new URLSearchParams(filters);
  query.set('page', String(page));
  query.set('limit', '12');
  query.set('offsetMinutes', String(-new Date().getTimezoneOffset()));
  if (fav) query.set('favourite', 'true');
  const { data, error, isLoading, refetch } = useData<HistoryPage>('/scans/history?' + query);
  function remove(item?: SavedScan) {
    if (
      !confirm(
        item
          ? 'Remove this scan and its favourite?'
          : 'Clear all scans and favourites? Confirmed diary entries will remain.',
      )
    )
      return;
    void state.run(async () => {
      await request('/scans/history' + (item ? '/' + item.id : ''), undefined, 'DELETE');
      set(1);
      clearSelection();
    }, 'History updated.');
  }
  return (
    <div className="stack">
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          const params = new URLSearchParams();
          for (const [key, val] of new FormData(e.currentTarget))
            if (typeof val === 'string' && val.trim()) params.set(key, val.trim());
          if (range && range !== 'custom') {
            params.set('from', day(range === 'y' ? -1 : 1 - Number(range)));
            params.set('to', day(range === 'y' ? -1 : 0));
          }
          set(1);
          filter(params.toString());
        }}
      >
        <div className="row">
          <input
            name="q"
            aria-label="Search products"
            placeholder="Search product or brand"
            className="grow"
          />
          <select aria-label="Date range" value={range} onChange={(e) => change(e.target.value)}>
            <option value="">All dates</option>
            <option value="1">Today</option>
            <option value="y">Yesterday</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="custom">Custom range</option>
          </select>
          <button className="dark-btn">
            <Search />
            Search
          </button>
        </div>
        {range === 'custom' && (
          <div className="fields">
            <label>
              From
              <input name="from" type="date" />
            </label>
            <label>
              To
              <input type="date" name="to" />
            </label>
          </div>
        )}
        <details>
          <summary>More filters</summary>
          <div className="row">
            <label>
              Category
              <input name="category" />
            </label>
            <label>
              Minimum score
              <input type="number" name="minScore" max={100} min={0} />
            </label>
            <label>
              Maximum score
              <input type="number" max={100} min={0} name="maxScore" />
            </label>
            {!fav && (
              <label className="row">
                <input type="checkbox" name="favourite" value="true" />
                Favourites only
              </label>
            )}
          </div>
        </details>
      </form>
      <Status state={state} />
      {isLoading ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} retry={refetch} />
      ) : (
        data && (
          <div className="card stack">
            <div className="between">
              <h2>
                {data.total} {data.total === 1 ? 'scan' : 'scans'}
              </h2>
              {!fav && data.total > 0 && (
                <button className="link danger" onClick={() => remove()}>
                  Clear history
                </button>
              )}
            </div>
            {data.items.map((item, i) => {
              const date = new Date(item.createdAt).toLocaleDateString();
              return (
                <div key={item.id}>
                  {(!i || new Date(data.items[i - 1].createdAt).toLocaleDateString() !== date) && (
                    <h3 className="groupday">{date}</h3>
                  )}
                  <ScanRow go={go} item={item} remove={() => remove(item)} />
                </div>
              );
            })}
            {!data.items.length && <p>No scans to show. Try another filter or scan a new label.</p>}
            {data.total > 12 && (
              <div className="between">
                <button className="outline" onClick={() => set(page - 1)} disabled={page === 1}>
                  Previous
                </button>
                {page} / {Math.ceil(data.total / 12)}
                <button
                  className="outline"
                  onClick={() => set(page + 1)}
                  disabled={page * 12 >= data.total}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
function Diary({ go }: { go: Navigate }) {
  const [date, setDate] = useState(() => day()),
    [edit, select] = useState('');
  const { data, error, isLoading, refetch } = useData<Entry[]>('/diary?date=' + date, !!date),
    action = useAction();
  return (
    <section className="card stack">
      <div className="between">
        <label>
          Diary date
          <input type="date" max={day()} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button className="dark-btn" onClick={() => go('history')}>
          <Plus />
          Add from history
        </button>
      </div>
      <Status state={action} />
      {isLoading ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} retry={refetch} />
      ) : (
        data && (
          <>
            <h2>{fmt(data.reduce((n, row) => n + row.kcal, 0))} kcal</h2>
            {!data.length && <p>No confirmed servings on this date.</p>}
            {data.map((row) =>
              edit === row.id ? (
                <form
                  key={row.id}
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    void action.run(async () => {
                      await request(
                        '/diary/' + row.id,
                        { amount: Number(form.get('amount')), unit: form.get('unit') },
                        'PATCH',
                      );
                      select('');
                    });
                  }}
                >
                  <input
                    className="qty"
                    aria-label="Quantity"
                    type="number"
                    min={0.001}
                    step="any"
                    required
                    name="amount"
                    defaultValue={row.amount}
                  />
                  <select aria-label="Unit" name="unit" defaultValue={row.unit}>
                    <option>servings</option>
                    <option>grams</option>
                    <option>millilitres</option>
                  </select>
                  <button aria-label="Save" disabled={action.busy} className="primary">
                    <Check />
                  </button>
                  <button type="button" className="link" onClick={() => select('')}>
                    Cancel
                  </button>
                </form>
              ) : (
                <div key={row.id} className="list-row">
                  <div className="grow">
                    <h3>{row.name}</h3>
                    <small>
                      {row.amount} {row.unit} {row.estimated ? ' · Estimate' : ''}
                    </small>
                  </div>
                  <strong>{fmt(row.kcal)} kcal</strong>
                  <button className="icon" onClick={() => select(row.id)} aria-label="Edit serving">
                    <Pencil />
                  </button>
                  <button
                    className="icon"
                    aria-label="Remove serving"
                    disabled={action.busy}
                    onClick={() => {
                      if (confirm('Remove this serving?'))
                        void action.run(() => request('/diary/' + row.id, undefined, 'DELETE'));
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ),
            )}
          </>
        )
      )}
    </section>
  );
}
function Counter({ value }: { value: number }) {
  const reduced = useReducedMotion(),
    [n, set] = useState(0);
  useEffect(() => {
    const animation = animate(0, value, { duration: reduced ? 0 : 0.7, onUpdate: set });
    return () => animation.stop();
  }, [value, reduced]);
  return <>{fmt(n)}</>;
}
function Goals({ user, data, go }: { user: User; data: Summary; go: Navigate }) {
  const kcal = data.totals.energy,
    target = user.preferences.calorieTarget,
    percent = target ? Math.round((kcal / target) * 100) : 0;
  return (
    <div className="stack">
      <section className="goals">
        <div className="stack">
          <h3 className="row">
            <Flame />
            Daily calories
          </h3>
          <div>
            <strong>
              <Counter value={kcal} />
            </strong>{' '}
            {target && '/ ' + fmt(target)} kcal
          </div>
          {target ? (
            <>
              <div className="meter">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: Math.min(percent, 100) + '%' }}
                />
              </div>
              <div className="between">
                <span>
                  {fmt(Math.abs(target - kcal))} kcal {target >= kcal ? 'left' : 'over'}
                </span>
                <b>{percent}%</b>
              </div>
            </>
          ) : (
            <button className="primary" onClick={() => go('profile')}>
              Set your daily goal <ArrowRight />
            </button>
          )}
        </div>
        <img src="/food.jpg" alt="" />
      </section>
      <div className="card stack">
        <h2>Nutrition today</h2>
        <div className="macros">
          {macros.map((k) => {
            const value = data.totals[k],
              maximum = user.preferences.nutritionTargets?.[k];
            return (
              <div key={k}>
                <div className="between">
                  <strong>{nutrientName(k)}</strong>
                  <small>
                    {fmt(value)}
                    {data.missing.includes(k) ? '*' : ''}
                    {maximum ? ' / ' + maximum : ''} {k === 'sodium' ? 'mg' : 'g'}
                  </small>
                </div>
                {!!maximum && (
                  <div className="meter">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: Math.min(100, ((value || 0) / maximum) * 100) + '%' }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <small>
          {macros.some((k) => data.missing.includes(k))
            ? '* Some logged foods lack this value. Totals may be partial.'
            : 'Only confirmed servings are included.'}
        </small>
      </div>
    </div>
  );
}
function Progress({ data, user }: { data: Summary; user: User }) {
  const state = useAction(),
    weights = data.weights.slice().reverse();
  return (
    <div className="stack">
      <section className="card stack">
        <h2>Weekly calories</h2>
        <ResponsiveContainer width="100%" height={185}>
          <BarChart data={data.weekly}>
            <XAxis
              dataKey="date"
              tickFormatter={weekday}
              axisLine={false}
              tickLine={false}
              fontSize={12}
            />
            <Tooltip contentStyle={{ color: '#092f20' }} />
            <Bar dataKey="kcal" fill="#58ac70" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>
      <div className="card between">
        <div>
          <h3 className="row">
            <Droplet />
            Water today
          </h3>
          <p>{fmt(data.waterMl)} ml</p>
        </div>
        <button
          className="outline"
          disabled={state.busy}
          onClick={() => void state.run(() => request('/water', { date: day(), ml: 250 }))}
        >
          <Plus />
          250 ml
        </button>
      </div>
      <div className="card stack">
        <h3 className="row">
          <Scale />
          Weight progress
        </h3>
        {user.profile.targetWeight && <p>Goal · {user.profile.targetWeight} kg</p>}
        {weights.length > 0 && (
          <ResponsiveContainer width="100%" height={136}>
            <LineChart data={weights}>
              <YAxis width={41} domain={['auto', 'auto']} fontSize={12} />
              <XAxis dataKey="date" fontSize={11} />
              <Tooltip contentStyle={{ color: '#092f20' }} />
              <Line type="monotone" dataKey="weight" stroke="#44a869" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        )}
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const weight = Number(new FormData(e.currentTarget).get('weight'));
            void state.run(() => request('/weight', { date: day(), weight }), 'Weight saved.');
          }}
        >
          <input
            required
            type="number"
            name="weight"
            className="grow"
            aria-label="Weight in kilograms"
            placeholder="Weight in kg"
            min={1}
            max={1000}
            step=".1"
          />
          <button className="outline" disabled={state.busy}>
            Save weight
          </button>
        </form>
      </div>
      <Status state={state} />
    </div>
  );
}
export default function Tracking(props: Props) {
  const { go, user, view } = props;
  const dashboard = view === 'dashboard';
  const summary = useData<Summary>(
    '/dashboard/summary?date=' + day(),
    dashboard || view === 'progress',
  );
  const recent = useData<HistoryPage>('/scans/history?limit=5', dashboard);
  if (view === 'diary') return <Diary go={go} />;
  if (view === 'history' || view === 'favourites') return <HistoryList {...props} />;
  if (summary.error) return <LoadError error={summary.error} retry={summary.refetch} />;
  if (!summary.data) return <Loading />;
  const progress = <Progress data={summary.data} user={user} />;
  if (!dashboard) return progress;
  return (
    <div className="columns dashboard">
      <div className="stack">
        <Goals user={user} go={go} data={summary.data} />
        <div className="card">
          <div className="between">
            <h2>Recent scans</h2>
            <button className="link" onClick={() => go('history')}>
              See all
            </button>
          </div>
          {recent.isLoading ? (
            <Loading />
          ) : recent.error ? (
            <LoadError error={recent.error} retry={recent.refetch} />
          ) : recent.data?.items.length ? (
            recent.data.items.map((item) => <ScanRow item={item} go={go} key={item.id} />)
          ) : (
            <p className="line">Your last five scans will appear here.</p>
          )}
        </div>
        <div className="row">
          <button className="outline grow" onClick={() => go('favourites')}>
            Favourites <ArrowRight />
          </button>
          <button className="outline grow" onClick={() => go('diary')}>
            Food diary <ArrowRight />
          </button>
        </div>
      </div>
      <div className="stack">
        <div className="row">
          <button className="primary grow" onClick={() => go('scan')}>
            <ScanLine />
            Scan Food
          </button>
          <button className="outline grow" onClick={() => go('upload')}>
            <ImageUp />
            Upload Image
          </button>
        </div>
        {recent.data?.items[0] && <SmartSwap item={recent.data.items[0]} go={go} />}
        {progress}
      </div>
    </div>
  );
}
