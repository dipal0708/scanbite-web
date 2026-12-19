'use client';

import { useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  Download,
  Fingerprint,
  Leaf,
  LockKeyhole,
  LogOut,
  Mail,
  Monitor,
  Settings2,
  ShieldCheck,
  Smartphone,
  Target,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/browser';
import { Avatar, Loading, LoadError, Modal, Password, Status } from './ui';
import {
  compress,
  forget,
  macros,
  nutrientName,
  request,
  useAction,
  useData,
  type User,
} from './api';
import './account.css';

type Props = {
  user: User;
  update: (u: User) => void;
  mode: 'onboard' | 'profile' | 'settings';
  done: () => void;
};
type Editor = Pick<Props, 'user' | 'update'>;
const me = '/users/me';
const preferences = me + '/preferences';
const diets = [
  'Vegetarian',
  'Vegan',
  'Non-vegetarian',
  'Jain',
  'Eggetarian',
  'Gluten-free',
  'Dairy-free',
];
const goals = ['Weight loss', 'Weight maintenance', 'Weight gain', 'Muscle gain', 'Healthy eating'];
const steps = [
  { label: 'Personal details', icon: UserRound, action: 'Save profile' },
  { label: 'Food preferences', icon: Leaf, action: 'Save preferences' },
  { label: 'Daily targets', icon: Target, action: 'Save targets' },
] as const;
type Step = 0 | 1 | 2;
type Setup = { step: Step; move: (s: Step) => void; done: () => void };
const numbers = (data: FormData, key: string) => (data.get(key) ? Number(data.get(key)) : null);

export default function Account({ user, update, mode, done }: Props) {
  const [step, move] = useState<Step>(0);
  if (mode === 'onboard')
    return (
      <div className="account onboarding stack">
        <header className="stack">
          <p>Step {step + 1} of 3</p>
          <div className="step-track">
            <motion.div initial={false} animate={{ width: ((step + 1) * 100) / 3 + '%' }} />
          </div>
          <h1>Make it yours</h1>
          <p>Choose what to share. You can change any of these details later in Profile.</p>
        </header>
        <ProfileForm
          key={step}
          step={step}
          user={user}
          update={update}
          setup={{ step, move, done }}
        />
      </div>
    );
  if (mode === 'settings')
    return (
      <div className="account columns">
        <div className="stack">
          <Settings user={user} update={update} />
          <Email user={user} update={update} />
          <Privacy />
        </div>
        <div className="stack">
          <Security />
          <Sessions />
        </div>
      </div>
    );
  return (
    <div className="account columns">
      <div className="stack">
        <ProfileForm user={user} update={update} step={0} />
        <Email user={user} update={update} />
      </div>
      <div className="stack">
        <ProfileForm user={user} update={update} step={1} />
        <ProfileForm user={user} update={update} step={2} />
      </div>
    </div>
  );
}

function Choices({
  title,
  name,
  options,
  selected,
}: {
  title: string;
  name: string;
  options: string[];
  selected: string[];
}) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="row">
        {Array.from(new Set([...options, ...selected])).map((item) => (
          <label key={item} className="choice">
            <input
              type="checkbox"
              name={name}
              value={item}
              defaultChecked={selected.includes(item)}
            />
            <span>
              <Check size={14} />
              {item}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProfileForm({ user, update, step, setup }: Editor & { step: Step; setup?: Setup }) {
  const state = useAction();
  const file = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(user.profile.avatar);
  const [email, setEmail] = useState(user.email);
  const calorieField = useRef<HTMLInputElement>(null);
  const [equation, setEquation] = useState(''),
    [activity, setActivity] = useState('');
  const { profile, preferences: pref } = user;
  const { label, icon: Icon, action } = steps[step];
  const imperial = pref.units?.toLowerCase() === 'imperial';
  const heightFactor = imperial ? 2.54 : 1,
    weightFactor = imperial ? 0.45359237 : 1;
  const display = (v?: number, factor = 1) => (v == null ? '' : Number((v / factor).toFixed(2)));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    function metric(key: 'height' | 'weight' | 'targetWeight', factor: number) {
      const value = numbers(data, key);
      if (value === null) return null;
      return value === display(profile[key], factor)
        ? profile[key]
        : Number((value * factor).toFixed(3));
    }
    const changedEmail = email.trim().toLowerCase() !== user.email;
    const body =
      step === 0
        ? {
            ...(!setup
              ? {
                  fullName: data.get('fullName'),
                  username: data.get('username'),
                  ...(changedEmail ? { email, currentPassword: data.get('emailPassword') } : {}),
                }
              : {}),
            profile: {
              ...(photo !== profile.avatar ? { avatar: photo ?? null } : {}),
              age: numbers(data, 'age'),
              gender: data.get('gender') || null,
              height: metric('height', heightFactor),
              weight: metric('weight', weightFactor),
              targetWeight: metric('targetWeight', weightFactor),
              activityLevel: data.get('activityLevel') || null,
            },
          }
        : step === 1
          ? {
              dietary: data.getAll('dietary'),
              goals: data.getAll('goals'),
              allergies: String(data.get('allergies') || '')
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
              language: String(data.get('language') || '').trim() || null,
            }
          : {
              ...(setup ? { onboarded: true } : {}),
              calorieTarget: numbers(data, 'calorieTarget'),
              nutritionTargets: Object.fromEntries(
                macros.filter((key) => data.get(key)).map((key) => [key, numbers(data, key)]),
              ),
            };
    void state.run(
      async () => {
        const saved = await request<User>(step === 0 ? me : preferences, body, 'PATCH');
        if (step === 0) {
          setEmail(saved.email);
          setPhoto(saved.profile.avatar);
        }
        update(saved);
        if (setup) {
          if (step === 2) setup.done();
          else setup.move(step === 0 ? 1 : 2);
        }
      },
      setup ? '' : 'Changes saved.',
    );
  }
  const skip = () => {
    if (setup)
      void state.run(async () => {
        update(await request<User>(preferences, { onboarded: true }, 'PATCH'));
        setup.done();
      });
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <h2 className="row">
        <Icon />
        {!setup && step === 0 ? 'My profile' : label}
      </h2>
      <fieldset className="stack" disabled={state.busy}>
        {step === 0 ? (
          <>
            <div className="row account-photo">
              <Avatar user={{ ...user, profile: { ...profile, avatar: photo } }} />
              <div>
                <h3>{user.fullName}</h3>
                <p>@{user.username}</p>
                <div className="row">
                  <button type="button" className="link" onClick={() => file.current?.click()}>
                    <Camera size={16} />
                    {photo ? 'Change photo' : 'Add photo'}
                  </button>
                  {photo && (
                    <button type="button" className="link" onClick={() => setPhoto(undefined)}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <input
                hidden
                ref={file}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Choose profile photo"
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  event.target.value = '';
                  if (selected)
                    void state.run(
                      async () => {
                        setPhoto(await compress(selected, 320));
                      },
                      '',
                      false,
                    );
                }}
              />
            </div>
            {!setup && (
              <>
                <div className="fields">
                  <label>
                    Full name
                    <input
                      defaultValue={user.fullName}
                      name="fullName"
                      autoComplete="name"
                      maxLength={100}
                      required
                    />
                  </label>
                  <label>
                    Username
                    <input
                      defaultValue={user.username}
                      name="username"
                      autoComplete="username"
                      minLength={3}
                      maxLength={32}
                      required
                    />
                  </label>
                </div>
                <label>
                  Email address
                  <input
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    type="email"
                    autoComplete="email"
                    name="email"
                    required
                  />
                </label>
                {email.trim().toLowerCase() !== user.email && (
                  <Password title="Current password to change email" name="emailPassword" />
                )}
              </>
            )}
            <div className="fields">
              <label>
                Age
                <input type="number" name="age" min={1} max={130} defaultValue={profile.age} />
              </label>
              <label>
                Gender
                <input name="gender" defaultValue={profile.gender} maxLength={50} />
              </label>
              <label>
                Height ({imperial ? 'in' : 'cm'})
                <input
                  type="number"
                  name="height"
                  min="0.1"
                  step="any"
                  defaultValue={display(profile.height, heightFactor)}
                />
              </label>
              <label>
                Weight ({imperial ? 'lb' : 'kg'})
                <input
                  type="number"
                  name="weight"
                  min="0.1"
                  step="any"
                  defaultValue={display(profile.weight, weightFactor)}
                />
              </label>
              <label>
                Target weight ({imperial ? 'lb' : 'kg'})
                <input
                  type="number"
                  name="targetWeight"
                  min="0.1"
                  step="any"
                  defaultValue={display(profile.targetWeight, weightFactor)}
                />
              </label>
              <label>
                Activity level
                <select name="activityLevel" defaultValue={profile.activityLevel ?? ''}>
                  <option value="">Select level</option>
                  {['Sedentary', 'Light', 'Moderate', 'Active', 'Very active'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
          </>
        ) : step === 1 ? (
          <>
            <Choices
              title="Dietary preferences"
              name="dietary"
              options={diets}
              selected={pref.dietary}
            />
            <label>
              Food allergies
              <input
                name="allergies"
                defaultValue={pref.allergies.join(', ')}
                placeholder="Separate with commas"
                maxLength={1900}
              />
            </label>
            <p>
              Always check the packaging for allergens. Ingredient information may be incomplete.
            </p>
            <Choices title="Health goals" name="goals" options={goals} selected={pref.goals} />
            <label>
              Preferred language
              <input
                name="language"
                placeholder="Your language"
                maxLength={50}
                defaultValue={pref.language}
              />
            </label>
          </>
        ) : (
          <>
            <p>Use your own daily targets or leave any value blank.</p>
            {profile.age && profile.age >= 19 && profile.height && profile.weight ? (
              <details>
                <summary>Estimate maintenance calories</summary>
                <div className="stack">
                  <p>
                    For adults 19+ outside pregnancy and breastfeeding. This uses your saved
                    measurements and the{' '}
                    <a
                      className="link"
                      href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      DRI equations
                    </a>
                    . Your needs can vary.
                  </p>
                  <div className="fields">
                    <label>
                      Equation
                      <select value={equation} onChange={(e) => setEquation(e.target.value)}>
                        <option value="">Choose</option>
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                      </select>
                    </label>
                    <label>
                      Activity for estimate
                      <select value={activity} onChange={(e) => setActivity(e.target.value)}>
                        <option value="">Choose</option>
                        {['Inactive', 'Low active', 'Active', 'Very active'].map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={!equation || !activity}
                    className="outline"
                    onClick={() =>
                      void state.run(
                        async () => {
                          const { kcal } = await request<{ kcal: number }>(
                            me + '/energy-estimate',
                            { equation, activity },
                          );
                          if (calorieField.current) calorieField.current.value = String(kcal);
                        },
                        'Estimate filled in. Review before saving.',
                        false,
                      )
                    }
                  >
                    Fill in estimate
                  </button>
                </div>
              </details>
            ) : null}
            <label>
              Daily calories (kcal)
              <input
                type="number"
                min={1}
                max={25000}
                name="calorieTarget"
                ref={calorieField}
                defaultValue={pref.calorieTarget}
              />
            </label>
            <div className="fields">
              {macros.map((key) => (
                <label key={key}>
                  {nutrientName(key)} ({key === 'sodium' ? 'mg' : 'g'})
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    step="any"
                    name={key}
                    defaultValue={pref.nutritionTargets?.[key]}
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </fieldset>
      <Status state={state} />
      <div className="between">
        {setup && (
          <button className="link" type="button" disabled={state.busy} onClick={skip}>
            Skip for now
          </button>
        )}
        <div className="row">
          {setup && step !== 0 && (
            <button
              className="outline"
              disabled={state.busy}
              type="button"
              onClick={() => setup.move(step === 2 ? 1 : 0)}
            >
              <ArrowLeft />
              Back
            </button>
          )}
          <button disabled={state.busy} className={setup ? 'primary' : 'dark-btn'}>
            {state.busy ? 'Saving…' : setup ? (step === 2 ? 'Finish' : 'Next') : action}
            {setup ? <ArrowRight /> : <Check />}
          </button>
        </div>
      </div>
    </form>
  );
}

function Email({ user, update }: Editor) {
  const state = useAction();
  return (
    <section className="card stack">
      <h2 className="row">
        {user.emailVerified ? (
          <>
            <BadgeCheck />
            Email verified
          </>
        ) : (
          <>
            <Mail />
            Verify your email
          </>
        )}
      </h2>
      <p>{user.email}</p>
      {!user.emailVerified && (
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            const token = String(new FormData(event.currentTarget).get('token')).trim();
            void state.run(async () => {
              await request('/auth/verify-email', { token });
              update(await request<User>(me));
            });
          }}
        >
          <label>
            Verification code
            <input
              name="token"
              autoComplete="one-time-code"
              required
              placeholder="Paste the code from your email"
            />
          </label>
          <div className="between">
            <button className="outline" disabled={state.busy}>
              Verify email
            </button>
            <button
              type="button"
              className="link"
              disabled={state.busy}
              onClick={() =>
                void state.run(
                  () => request('/auth/resend-verification', {}),
                  'Check your inbox for a verification code.',
                )
              }
            >
              Resend code
            </button>
          </div>
        </form>
      )}
      <Status state={state} />
    </section>
  );
}

function Settings({ user, update }: Editor) {
  const { preferences: pref } = user;
  const state = useAction();
  function save(body: object) {
    void state.run(
      async () => update(await request<User>(preferences, body, 'PATCH')),
      'Settings saved.',
    );
  }
  return (
    <section className="card stack">
      <h2 className="row">
        <Settings2 />
        App preferences
      </h2>
      <div className="fields">
        <label>
          Theme
          <select
            value={pref.theme ?? 'system'}
            disabled={state.busy}
            onChange={(e) => save({ theme: e.target.value })}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label>
          Body measurements
          <select
            value={pref.units?.toLowerCase() === 'imperial' ? 'Imperial' : 'Metric'}
            disabled={state.busy}
            onChange={(e) => save({ units: e.target.value })}
          >
            <option value="Metric">Metric (kg, cm)</option>
            <option value="Imperial">Imperial (lb, in)</option>
          </select>
        </label>
      </div>
      <div className="row">
        <input
          id="notify"
          type="checkbox"
          checked={pref.notifications !== false}
          disabled={state.busy}
          onChange={(e) => save({ notifications: e.target.checked })}
        />
        <label htmlFor="notify">In-app notifications</label>
      </div>
      <Status state={state} />
    </section>
  );
}

function Security() {
  const state = useAction(),
    passkeys = useData<{ id: string; createdAt: string }[]>(me + '/passkeys');
  const [modal, setModal] = useState<'password' | 'key'>();
  const change = modal === 'password';
  function open(next?: typeof modal) {
    if (state.busy) return;
    state.setError('');
    state.setNotice('');
    setModal(next);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void state.run(
      async () => {
        if (change) {
          if (values.newPassword !== values.confirm) throw Error('The passwords do not match.');
          await request(
            me + '/password',
            { currentPassword: values.currentPassword, newPassword: values.newPassword },
            'PATCH',
          );
          forget();
          return;
        }
        const { startRegistration, browserSupportsWebAuthn } =
          await import('@simplewebauthn/browser');
        if (!browserSupportsWebAuthn())
          throw Error('Passkeys require a supported browser and a secure connection.');
        const optionsJSON = await request<PublicKeyCredentialCreationOptionsJSON>(
          '/auth/passkeys/register/options',
          { password: values.currentPassword },
        );
        const response = await startRegistration({ optionsJSON });
        await request('/auth/passkeys/register/verify', {
          response,
          challenge: optionsJSON.challenge,
        });
        setModal(undefined);
      },
      change ? '' : 'Passkey added.',
    );
  }
  return (
    <section className="card stack">
      <h2 className="row">
        <LockKeyhole />
        Sign-in & security
      </h2>
      <p>
        Use your device lock or biometrics to sign in with a passkey. Your biometric data stays on
        your device.
      </p>
      <div className="row">
        <button className="dark-btn" disabled={state.busy} onClick={() => open('key')}>
          <Fingerprint />
          Add passkey
        </button>
        <button className="outline" disabled={state.busy} onClick={() => open('password')}>
          Change password
        </button>
      </div>
      {passkeys.error ? (
        <LoadError error={passkeys.error} retry={passkeys.refetch} />
      ) : passkeys.isLoading ? (
        <Loading />
      ) : (
        passkeys.data?.map((key, i) => (
          <div className="between" key={key.id}>
            <span>
              Passkey {i + 1} · {new Date(key.createdAt).toLocaleDateString()}
            </span>
            <button
              className="link"
              disabled={state.busy}
              onClick={() => {
                if (window.confirm('Remove this passkey from ScanBite?'))
                  void state.run(
                    () =>
                      request(me + '/passkeys/' + encodeURIComponent(key.id), undefined, 'DELETE'),
                    'Passkey removed.',
                  );
              }}
            >
              Remove
            </button>
          </div>
        ))
      )}
      {!modal ? (
        <Status state={state} />
      ) : (
        <Modal title={change ? 'Change password' : 'Add a passkey'} onClose={() => open()}>
          <form className="stack" onSubmit={submit}>
            <Password name="currentPassword" title="Current password" />
            {change && (
              <>
                <Password fresh name="newPassword" title="New password" />
                <Password fresh name="confirm" title="Confirm new password" />
                <p>Changing your password logs you out on every device.</p>
              </>
            )}
            <Status state={state} />
            <button className="primary" disabled={state.busy}>
              {state.busy ? 'Please wait…' : change ? 'Change password and log out' : 'Continue'}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

function Sessions() {
  const sessions = useData<{ id: string; device: string; current: boolean; createdAt: string }[]>(
    me + '/sessions',
  );
  const state = useAction();
  return (
    <section className="card stack">
      <h2 className="row">
        <Monitor />
        Active sessions
      </h2>
      {sessions.error ? (
        <LoadError error={sessions.error} retry={sessions.refetch} />
      ) : sessions.isLoading ? (
        <Loading />
      ) : (
        sessions.data?.map((s) => (
          <div className="between account-session" key={s.id}>
            <div className="row">
              {s.device === 'Mobile' ? <Smartphone /> : <Monitor />}
              <div>
                <strong>
                  {s.device}
                  {s.current ? ' · This device' : ''}
                </strong>
                <p>{new Date(s.createdAt).toLocaleString()}</p>
              </div>
            </div>
            {!s.current && (
              <button
                className="link"
                disabled={state.busy}
                onClick={() =>
                  void state.run(
                    () => request(me + '/sessions/' + s.id, undefined, 'DELETE'),
                    'Session revoked.',
                  )
                }
              >
                Revoke
              </button>
            )}
          </div>
        ))
      )}
      <Status state={state} />
      <div className="row">
        <button
          className="outline"
          disabled={state.busy}
          onClick={() => {
            if (window.confirm('Log out on all devices, including this one?'))
              void state.run(async () => {
                await request('/auth/logout-all', {});
                forget();
              });
          }}
        >
          <LogOut />
          Log out everywhere
        </button>
      </div>
    </section>
  );
}

function Privacy() {
  const state = useAction();
  const [deleting, setDeleting] = useState(false);
  async function download() {
    const data = await request(me + '/export');
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'scanbite-export.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="card stack">
      <h2 className="row">
        <ShieldCheck />
        Privacy & data
      </h2>
      <details>
        <summary>Terms and privacy</summary>
        <p>
          ScanBite saves your account, optional profile, reviewed scans and diary. Remove optional
          profile details by clearing their fields and saving your changes.
        </p>
        <p>
          Label text recognition runs in your browser. Barcode lookup may use Open Food Facts. Food
          photo estimates send the image to the AI provider. The service does not keep that photo.
          Check allergen information on the package before eating.
        </p>
      </details>
      <p>Your export includes personal and health information. Save it somewhere private.</p>
      <div className="row">
        <button
          className="outline"
          disabled={state.busy}
          onClick={() => void state.run(download, 'Download started.', false)}
        >
          <Download />
          Export my data
        </button>
        <button
          className="danger"
          disabled={state.busy}
          onClick={() => {
            state.setError('');
            state.setNotice('');
            setDeleting(true);
          }}
        >
          Delete account
        </button>
      </div>
      {!deleting ? (
        <Status state={state} />
      ) : (
        <Modal
          title="Delete your account?"
          onClose={() => {
            if (!state.busy) setDeleting(false);
          }}
        >
          <p>
            This permanently removes your profile, scans, favourites, food diary and tracking data.
            You cannot undo it.
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const password = new FormData(e.currentTarget).get('deletePassword');
              void state.run(async () => {
                await request(me, { password }, 'DELETE');
                forget();
              });
            }}
          >
            <Password title="Confirm your password" name="deletePassword" />
            <Status state={state} />
            <div className="between">
              <button
                className="outline"
                type="button"
                disabled={state.busy}
                onClick={() => setDeleting(false)}
              >
                Cancel
              </button>
              <button className="danger" disabled={state.busy}>
                <Trash2 />
                Delete permanently
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
