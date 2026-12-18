import assert from 'node:assert/strict';
import test from 'node:test';
import { requestJson } from './client.ts';
import { sample } from './index.mjs';

test('catalog lookup uses GET and passes through the cancellation signal', async (t) => {
  const { signal } = new AbortController();
  const url = '/barcodes/' + sample.barcode;
  const response = { status: 'unknown', catalog: null };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(response));
  assert.deepEqual(await requestJson(url, signal), response);
  assert.deepEqual(fetch.mock.calls[0].arguments, [url, { signal }]);
});

test('sends reviewed label data as JSON and preserves zero calories', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ kcal: 0 }));
  const payload = { ...sample, amount: 1, unit: 'servings' };
  const result = await requestJson('/calories', new AbortController().signal, payload);
  const [, options] = fetch.mock.calls[0].arguments;
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(options.body), payload);
  assert.equal(result.kcal, 0);
});

test('distinguishes catalog failures from non-JSON server errors', async (t) => {
  const { signal } = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'CATALOG_PROVIDER_FAILURE' }, { status: 503 }),
  );
  await assert.rejects(requestJson('/analysis', signal, sample), /Catalog service unavailable/);
  fetch.mock.mockImplementation(async () => new Response('Bad gateway', { status: 502 }));
  await assert.rejects(requestJson('/analysis', signal, sample), /request could not be completed/);
});
