import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Engine, publicJob } from '../src/engine.mjs';
import { fetchPublicSource, readVerifiedSource, SourceError } from '../src/input-content.mjs';
import runtimeState from '../src/runtime-state.cjs';
import { Store } from '../src/store.mjs';

function pdf(pageTexts) {
  const entries = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const pages = [];
  for (const text of pageTexts) {
    const pg = entries.length + 1;
    const content = text ? `BT /F1 14 Tf 32 700 Td (${text}) Tj ET` : '';
    entries.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pg + 1} 0 R >>`);
    entries.push(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
    pages.push(`${pg} 0 R`);
  }
  entries[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  entries[1] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.join(' ')}] >>`;
  let body = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f \n'];
  for (const [index, object] of entries.entries()) {
    offsets.push(`${String(Buffer.byteLength(body)).padStart(10, '0')} 00000 n \n`);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  return Buffer.from(body + `xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(body)}\n%%EOF\n`);
}

function document(texts) {
  return { type: 'document', filename: 'fixture.pdf', mime_type: 'application/pdf', base64: pdf(texts).toString('base64') };
}

test('all PDF pages contribute text and a cover alone cannot certify a multi-page document', async () => {
  const read = await readVerifiedSource(document(['Synthetic cover', 'Synthetic body']));
  assert.equal(read.pages, 2);
  assert.match(read.text, /\[Page 1 \/ 2\]\nSynthetic cover\n\n\[Page 2 \/ 2\]\nSynthetic body/);
  await assert.rejects(readVerifiedSource(document(['Synthetic cover', ''])), {
    message: 'source_incomplete', detail: { reason: 'unreadable_pdf_page', page: 2, total_pages: 2 },
  });
});

test('Drive HTML wrappers have no PDF proof and private network addresses cannot be downloaded', async () => {
  const input = { type: 'url', url: 'https://drive.google.com/uc?export=download' };
  await assert.rejects(readVerifiedSource(input, async () => ({
    bytes: Buffer.from('<html><body>Preview only</body></html>'), contentType: 'text/html', hostname: 'drive.google.com',
  })), { message: 'source_unavailable' });
  await assert.rejects(fetchPublicSource('http://127.0.0.1/'), {
    message: 'source_unavailable', detail: { reason: 'non_public_address' },
  });
});

test('a URL is submitted as the text that the gateway actually extracted', async () => {
  const calls = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3e-input-fixture-'));
  const store = new Store(dir);
  try {
    const engine = new Engine(store, async (action, body) => {
      calls.push({ action, body });
      return action === 'auth' ? { authenticated: true } : { upstream_status: 200, data: { success: true } };
    }, {
      readVerifiedSource: input => readVerifiedSource(input, async () => ({
        bytes: Buffer.from('<html><main><h1>Fixture</h1><p>Actual body evidence</p></main></html>'),
        contentType: 'text/html', hostname: 'example.com',
      })),
    });
    const created = store.create({ source: { type: 'url', url: 'https://example.com/' } }, 'verified');
    let claim = store.claim();
    const prepared = await engine.operate(created.id, claim.lease_token, 'prepare');
    assert.equal(prepared.outcome, 'ready');
    const status = engine.commit(created.id, claim.lease_token, prepared.observation_id, 'prepared');
    assert.equal(status.input_verification.status, 'verified');
    claim = store.claim();
    const submitted = await engine.operate(created.id, claim.lease_token, 'submit');
    assert.equal(submitted.outcome, 'ready');
    assert.deepEqual(calls.map(call => call.action), ['auth', 'submit']);
    assert.match(calls[1].body.query, /Actual body evidence/);
    assert.ok(!calls[1].body.query.includes('https://example.com/'));
    assert.equal(calls[1].body.webSearchEnabled, false);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('failed extraction terminates the real job without submit, save or a structure artifact', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3e-missing-source-'));
  const store = new Store(dir);
  try {
    const calls = [];
    const engine = new Engine(store, async action => {
      calls.push(action);
      return { authenticated: true };
    }, {
      readVerifiedSource: async () => { throw new SourceError('source_unavailable', { reason: 'http_status', http_status: 404 }); },
    });
    const created = store.create({ source: { type: 'url', url: 'https://example.com/not-found' } }, 'missing');
    const claim = store.claim();
    const invalid = await engine.operate(created.id, claim.lease_token, 'prepare');
    assert.equal(invalid.outcome, 'failed');
    engine.commit(created.id, claim.lease_token, invalid.observation_id, 'failed');
    assert.equal(publicJob(store.get(created.id)).failure_class, 'source_unavailable');
    assert.deepEqual(calls, ['auth']);
    assert.equal(fs.existsSync(path.join(dir, 'artifacts', created.id, 'structure.json')), false);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a destination under a checkout is rejected before creating runtime files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3e-source-check-'));
  try {
    fs.writeFileSync(path.join(dir, '.git'), 'synthetic checkout marker');
    const target = path.join(dir, 'nested', 'runtime');
    assert.throws(() => runtimeState.outsideCheckout(target), /outside any checkout/);
    assert.equal(fs.existsSync(target), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
