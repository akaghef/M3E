import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import ipaddr from 'ipaddr.js';
import { loadBuffer } from 'cheerio';

const MAX_BYTES = 200 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 45_000;
export const MAX_SOURCE_CHARACTERS = 2_000_000;

export class SourceError extends Error {
  constructor(code, detail = {}) {
    super(code);
    this.detail = detail;
  }
}

function unavailable(detail) {
  return new SourceError('source_unavailable', detail);
}

function incomplete(detail) {
  return new SourceError('source_incomplete', detail);
}

function validatePublicUrl(url) {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) {
    throw unavailable({ reason: 'unsupported_address' });
  }
}

async function publicAddress(url, remaining) {
  validatePublicUrl(url);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  let addresses;
  const timer = new AbortController();
  try {
    addresses = await Promise.race([
      lookup(host, { all: true }),
      delay(Math.max(1, remaining), undefined, { signal: timer.signal }).then(() => { throw unavailable({ reason: 'download_timeout' }); }),
    ]);
  } catch {
    throw unavailable({ reason: 'dns_failed' });
  } finally {
    timer.abort();
  }
  const publicAddresses = addresses.filter(({ address }) => ipaddr.process(address).range() === 'unicast');
  const address = publicAddresses.find(({ family }) => family === 4) ?? publicAddresses[0];
  if (!address) throw unavailable({ reason: 'non_public_address' });
  return address;
}

export async function fetchPublicSource(input) {
  let url;
  try { url = new URL(input); } catch { throw unavailable({ reason: 'invalid_address' }); }
  const deadline = Date.now() + FETCH_TIMEOUT_MS;
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const address = await publicAddress(url, deadline - Date.now());
    const signal = AbortSignal.timeout(Math.max(1, deadline - Date.now()));
    if (Date.now() >= deadline) throw unavailable({ reason: 'download_timeout' });
    // Pin the public address checked above, including after each redirect.
    const transport = url.protocol === 'https:' ? https : http;
    const response = await new Promise((resolve, reject) => {
      const request = transport.get(url, {
        agent: false,
        signal,
        headers: { Accept: 'application/pdf,text/html,text/plain,text/markdown,*/*;q=0.1', 'Accept-Encoding': 'identity' },
        lookup(_host, options, done) {
          if (options.all) done(null, [address]);
          else done(null, address.address, address.family);
        },
      }, resolve);
      request.once('error', () => reject(unavailable({ reason: 'download_failed' })));
    });
    const status = response.statusCode;
    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      try { url = new URL(response.headers.location, url); }
      catch { throw unavailable({ reason: 'invalid_redirect' }); }
      continue;
    }
    if (status !== 200 || response.headers['content-range']) {
      response.destroy();
      throw status === 206 ? incomplete({ reason: 'partial_http_response' }) : unavailable({ reason: 'http_status', http_status: status });
    }
    if (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity') {
      response.destroy();
      throw incomplete({ reason: 'unexpected_content_encoding' });
    }
    const chunks = [];
    let received = 0;
    try {
      for await (const chunk of response) {
        received += chunk.length;
        if (received > MAX_BYTES) throw incomplete({ reason: 'source_size_limit' });
        chunks.push(chunk);
      }
    } catch (error) {
      if (error instanceof SourceError) throw error;
      throw incomplete({ reason: 'interrupted_download' });
    } finally {
      response.destroy();
    }
    const declared = response.headers['content-length'];
    if (!received || (declared !== undefined && Number(declared) !== received)) throw incomplete({ reason: 'body_length_mismatch' });
    return { bytes: Buffer.concat(chunks, received), contentType: response.headers['content-type'] ?? '', hostname: url.hostname };
  }
  throw unavailable({ reason: 'too_many_redirects' });
}

export function isPdfInput(input) {
  return input.type === 'document' && (input.mime_type?.split(';')[0]?.toLowerCase() === 'application/pdf' ||
    /\.pdf$/i.test(input.filename ?? '') || Buffer.from((input.base64 ?? '').slice(0, 1368), 'base64').includes('%PDF-'));
}

function isDrive(hostname) {
  return ['drive.google.com', 'drive.usercontent.google.com', 'docs.google.com'].includes(hostname);
}

function verifyText(text) {
  if (!text.trim()) throw incomplete({ reason: 'empty_body' });
  if (text.length > MAX_SOURCE_CHARACTERS) throw incomplete({ reason: 'text_size_limit' });
  return text;
}

async function readPdf(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const assetRoot = path.dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')));
  const loading = getDocument({
    data: Uint8Array.from(bytes),
    cMapUrl: path.join(assetRoot, 'cmaps') + path.sep,
    standardFontDataUrl: path.join(assetRoot, 'standard_fonts') + path.sep,
    wasmUrl: path.join(assetRoot, 'wasm') + path.sep,
    stopAtErrors: true,
    useSystemFonts: false,
    isEvalSupported: false,
    verbosity: 0,
  });
  try {
    const doc = await loading.promise;
    const pages = [];
    let characters = 0;
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim();
      page.cleanup();
      if (!text) throw incomplete({ reason: 'unreadable_pdf_page', page: i, total_pages: doc.numPages });
      const block = `[Page ${i} / ${doc.numPages}]\n${text}`;
      characters += block.length + 2;
      if (characters > MAX_SOURCE_CHARACTERS) throw incomplete({ reason: 'text_size_limit' });
      pages.push(block);
    }
    return { text: verifyText(pages.join('\n\n')), kind: 'pdf', pages: doc.numPages };
  } catch (error) {
    if (error instanceof SourceError) throw error;
    throw incomplete({ reason: 'unreadable_pdf' });
  } finally {
    await loading.destroy().catch(() => {});
  }
}

function readHtml(bytes) {
  const $ = loadBuffer(bytes);
  if ($('meta[http-equiv="refresh" i], input[type="password" i]').length) throw unavailable({ reason: 'interactive_access_required' });
  $('script, style, template, noscript, nav, [hidden]').remove();
  const main = $('main, [role="main"]').first();
  const body = main.length ? main : $('body');
  body.find('p, li, h1, h2, h3, h4, h5, h6, td, br').append('\n');
  const text = body.text().replace(/[\t ]+/g, ' ').replace(/\n\s*\n/g, '\n\n').trim();
  return { text: verifyText(text), kind: 'html' };
}

export async function readVerifiedSource(input, download = fetchPublicSource) {
  const fromUrl = input.type === 'url' || Boolean(input.url);
  const result = fromUrl ? await download(input.url) : { bytes: Buffer.from(input.base64, 'base64'), contentType: input.mime_type };
  const contentType = result.contentType.split(';')[0].trim().toLowerCase();
  const pdf = contentType === 'application/pdf' || result.bytes.subarray(0, 1024).includes('%PDF-');
  let content;
  if (pdf) content = await readPdf(result.bytes);
  else if (isPdfInput(input)) throw incomplete({ reason: 'not_pdf' });
  else if (fromUrl && (isDrive(new URL(input.url).hostname) || isDrive(result.hostname))) {
    throw unavailable({ reason: 'drive_download_required' });
  } else if (['text/html', 'application/xhtml+xml'].includes(contentType)) content = readHtml(result.bytes);
  else if (['text/plain', 'text/markdown', 'text/csv', 'text/tab-separated-values'].includes(contentType)) {
    const encoding = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(result.contentType)?.[1] ?? 'utf-8';
    try { content = { text: verifyText(new TextDecoder(encoding, { fatal: true }).decode(result.bytes)), kind: 'text' }; }
    catch (error) {
      if (error instanceof SourceError) throw error;
      throw incomplete({ reason: 'invalid_text_encoding' });
    }
  } else throw incomplete({ reason: 'unsupported_document_format' });
  return { ...content, bytes: result.bytes.length };
}
