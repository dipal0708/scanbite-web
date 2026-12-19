import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';
export default [
  ...next,
  ...ts,
  {
    ignores: [
      'public/ocr/**',
      'cache/**',
      'out/**',
      '.next/**',
      'next-env.d.ts',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  { rules: { '@next/next/no-img-element': 'off' } },
];
