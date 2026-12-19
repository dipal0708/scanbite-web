import { useState, type FormEvent } from 'react';
import { ArrowRight, UserRound, Fingerprint, LoaderCircle, ScanLine } from 'lucide-react';
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import { request, signIn, useAction, type Session, type User } from './api';
import { Brand, Password, Status, Modal, Button } from './ui';

const titles = {
  login: 'Welcome back',
  register: 'Create account',
  forgot: 'Forgot password?',
  reset: 'Reset password',
};
const actions = {
  login: 'Log in',
  register: 'Create account',
  forgot: 'Send reset code',
  reset: 'Set password',
};
type Mode = keyof typeof titles;
export function Auth({
  onLogin,
  guest,
}: {
  onLogin: (user: User, newUser: boolean) => void;
  guest: () => void;
}) {
  const [mode, setMode] = useState<Mode>('login'),
    [terms, showTerms] = useState(false);
  const state = useAction();
  const login = mode === 'login',
    register = mode === 'register',
    reset = mode === 'reset';
  function change(next: Mode) {
    state.setError('');
    state.setNotice('');
    setMode(next);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void state.run(
      async () => {
        if ((register || reset) && values.confirm !== values.password)
          throw Error('The passwords do not match.');
        if (mode === 'forgot') {
          await request('/auth/forgot-password', { email: values.email });
          change('reset');
          return;
        }
        if (reset) {
          await request('/auth/reset-password', { token: values.token, password: values.password });
          change('login');
          return;
        }
        const session = await request<Session>(
          '/auth/' + mode,
          login
            ? { identifier: values.identifier, password: values.password }
            : {
                fullName: values.fullName,
                username: values.username,
                email: values.email,
                password: values.password,
                terms: values.terms === 'on',
              },
        );
        onLogin(signIn(session), register);
      },
      reset ? 'Password saved. Please log in.' : '',
    );
  }
  function passkey() {
    void state.run(async () => {
      const { startAuthentication, browserSupportsWebAuthn } =
        await import('@simplewebauthn/browser');
      if (!browserSupportsWebAuthn())
        throw Error('Passkeys require a supported browser and a secure connection.');
      const optionsJSON = await request<PublicKeyCredentialRequestOptionsJSON>(
        '/auth/passkeys/login/options',
        {},
      );
      const response = await startAuthentication({ optionsJSON });
      onLogin(
        signIn(
          await request<Session>('/auth/passkeys/login/verify', {
            challenge: optionsJSON.challenge,
            response,
          }),
        ),
        false,
      );
    });
  }
  return (
    <main className="auth">
      <section className="hero">
        <Brand />
        <div className="motto">
          Scan Smart.
          <br />
          <span>
            Eat Better.
            <svg viewBox="0 0 320 26" aria-hidden="true">
              <path
                fill="currentColor"
                d="M4 20Q112 -10 309 11 Q326 17 310 18 Q119 5 6 25 Q-3 25 4 20"
              />
            </svg>
          </span>
        </div>
        <div className="plate">
          <img
            src="/food.jpg"
            alt="Paneer, avocado and greens with fresh lime"
            fetchPriority="high"
          />
          <div className="target" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <b />
          </div>
        </div>
      </section>
      <div className="auth-side">
        <form key={mode} className={'auth-form ' + (register ? 'compact' : '')} onSubmit={submit}>
          <header>
            <h1>{titles[mode]}</h1>
            <p>
              {login
                ? 'Log in to your ScanBite account.'
                : register
                  ? 'Save your scans and track your nutrition.'
                  : reset
                    ? 'Enter the code from your email and choose a new password.'
                    : 'We’ll email you a one-time reset code.'}
            </p>
          </header>
          {login && (
            <div className="field">
              <label htmlFor="identifier">Username or email</label>
              <div className="with-icon">
                <UserRound />
                <input
                  id="identifier"
                  name="identifier"
                  autoComplete="username"
                  required
                  placeholder="Enter username or email"
                  maxLength={254}
                />
              </div>
            </div>
          )}
          {register && (
            <>
              <label>
                Full name
                <input name="fullName" required autoComplete="name" maxLength={100} />
              </label>
              <label>
                Username
                <input
                  name="username"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={32}
                />
              </label>
            </>
          )}
          {(register || mode === 'forgot') && (
            <label>
              Email address
              <input type="email" name="email" autoComplete="email" required />
            </label>
          )}
          {reset && (
            <label>
              Reset code
              <input name="token" autoComplete="one-time-code" required />
            </label>
          )}
          {mode !== 'forgot' && <Password fresh={!login} />}
          {login && (
            <button type="button" className="link forgot" onClick={() => change('forgot')}>
              Forgot password?
            </button>
          )}
          {(register || reset) && <Password title="Confirm password" name="confirm" fresh />}
          {register && (
            <div className="row">
              <input type="checkbox" name="terms" id="terms" required />
              <label htmlFor="terms">I agree to the</label>
              <button type="button" className="link" onClick={() => showTerms(true)}>
                terms and privacy notice
              </button>
            </div>
          )}
          <Status state={state} />
          <Button size="lg" disabled={state.busy}>
            {state.busy ? <LoaderCircle className="spin" /> : actions[mode]}
            <ArrowRight />
          </Button>
          {login && (
            <>
              <div className="divider">or</div>
              <Button
                variant="outline"
                size="lg"
                type="button"
                disabled={state.busy}
                onClick={passkey}
              >
                <Fingerprint />
                Log in with a passkey
              </Button>
            </>
          )}
          <div className="center">
            {login ? 'New to ScanBite? ' : register ? 'Already have an account? ' : ''}
            <button
              type="button"
              className="link"
              disabled={state.busy}
              onClick={() => change(login ? 'register' : 'login')}
            >
              {login ? 'Create account' : 'Back to login'}
            </button>
          </div>
          {mode === 'forgot' && (
            <button type="button" className="link" onClick={() => change('reset')}>
              I have a reset code
            </button>
          )}
          {login && (
            <button className="guest" disabled={state.busy} type="button" onClick={guest}>
              <ScanLine /> Scan as guest
            </button>
          )}
        </form>
      </div>
      {terms && (
        <Modal title="Terms and privacy" onClose={() => showTerms(false)}>
          <p>
            Use ScanBite for personal food tracking. Check your packaging before eating. Estimates
            and dietary matches can be incomplete and cannot establish allergen safety.
          </p>
          <p>
            ScanBite saves your account, optional profile, reviewed labels and diary to provide
            tracking. Label OCR runs in your browser. Barcodes may be checked with Open Food Facts.
            If you choose a food photo estimate, the image goes to the AI provider. The service does
            not retain the photo. Swap explanations may use AI.
          </p>
          <p>Manage sessions, export your records or delete your account in Settings.</p>
        </Modal>
      )}
    </main>
  );
}
