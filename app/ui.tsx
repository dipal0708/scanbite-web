import { Eye, EyeOff, LockKeyhole, LoaderCircle, ScanBarcode, X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { useState, type ReactNode } from 'react';
import type { User } from './api';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ComponentProps } from 'react';

const buttonVariants = cva('shrink-0 disabled:pointer-events-none', {
  variants: {
    variant: { default: 'primary', outline: 'outline', secondary: 'dark-btn' },
    size: { default: '', lg: 'big' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});
export function Button({
  className,
  variant,
  size,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      data-slot="button"
      className={twMerge(clsx(buttonVariants({ variant, size }), className))}
      {...props}
    />
  );
}

export function Brand() {
  return (
    <div className="brand">
      <svg aria-hidden="true" viewBox="0 0 52 56">
        <path fill="currentColor" d="M26 13Q24 1 41 1Q39 14 26 13M23 13Q21 6 12 6Q13 13 23 13" />
        <path
          fill="currentColor"
          d="M26 16C3 9-4 32 8 48Q16 58 26 53Q37 58 44 48C55 32 49 9 26 16"
        />
        <path
          className="bars"
          d="M11 27v14m4-16v18m6-19v21m4-20v18m7-19v21m4-20v18m5-16v14"
          strokeWidth="2.3"
        />
        <path className="bars" d="M18 25v18m10-19v21m10-20v17" />
      </svg>
      ScanBite
    </div>
  );
}
export function Splash() {
  return (
    <div className="splash">
      <Brand />
      <p>Scan Smart. Eat Better.</p>
    </div>
  );
}
export function Avatar({ user }: { user: User | null }) {
  return (
    <span className="avatar">
      {user?.profile.avatar ? (
        <img src={user.profile.avatar} alt="" />
      ) : user ? (
        user.fullName
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
          .toUpperCase()
      ) : (
        <ScanBarcode />
      )}
    </span>
  );
}
export function Password({
  name = 'password',
  title = 'Password',
  fresh = false,
}: {
  name?: string;
  title?: string;
  fresh?: boolean;
}) {
  const [show, toggle] = useState(false);
  return (
    <div className="field">
      <label htmlFor={name}>{title}</label>
      <div className="with-icon">
        <LockKeyhole />
        <input
          id={name}
          type={show ? 'text' : 'password'}
          name={name}
          required
          autoComplete={fresh ? 'new-password' : 'current-password'}
          minLength={fresh ? 8 : 1}
          maxLength={128}
          placeholder={fresh ? 'At least 8 characters' : 'Enter your password'}
        />
        <button
          className="reveal"
          type="button"
          aria-label={(show ? 'Hide ' : 'Show ') + title.toLowerCase()}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}
export function Status({ state }: { state: { error?: string; notice?: string; busy?: boolean } }) {
  return state.error ? (
    <p role="alert" className="error">
      {state.error}
    </p>
  ) : state.notice ? (
    <p className="success" role="status">
      {state.notice}
    </p>
  ) : null;
}
export function Loading() {
  return (
    <div className="skeleton" role="status">
      <LoaderCircle className="spin" />
      Loading…
    </div>
  );
}
export function LoadError({ retry, error }: { retry: () => unknown; error: Error }) {
  return (
    <div className="error" role="alert">
      {error.message}{' '}
      <button className="link" onClick={() => retry()}>
        Retry
      </button>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal stack" aria-describedby={undefined}>
          <div className="between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
