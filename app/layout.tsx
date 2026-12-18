import './styles.css';
import type { ReactNode } from 'react';
export const metadata = {
  title: 'ScanBite',
  description: 'Read and compare packaged food labels.',
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
