import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';
import type { ReactNode } from 'react';
export const metadata = {
  title: 'ScanBite · Scan Smart. Eat Better.',
  description: 'Scan food labels, compare nutrition and keep a personal food diary.',
  referrer: 'no-referrer',
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
