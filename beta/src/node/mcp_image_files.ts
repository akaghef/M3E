/**
 * The image files that a call of m3e_create names. The MCP connection runs on the AI agent's
 * device, so the files are read here: M3E gets the bytes, and the call keeps only references.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { MAX_BLOB_BYTES } from '../shared/blob_ref';
import { imageMimeOf, imageNameOf } from '../shared/image_node';
import { inParallel } from '../shared/in_parallel';

type RecordValue = Record<string, unknown>;

/** Hands the bytes to M3E: the answer of `POST /api/blobs`, a refusal of the image included. */
export type UploadImage = (bytes: Uint8Array) => Promise<RecordValue>;

const UPLOADS_AT_ONCE = 3;
const NOT_AN_IMAGE = 'Only PNG, JPEG, and WebP images are accepted.';

/** Some files cannot become image nodes. The message names each with its reason. */
export class ImageFilesRefused extends Error {}

const isRecord = (value: unknown): value is RecordValue => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every entry of a call of m3e_create that names an image. */
export function imageEntries(args: unknown): RecordValue[] {
  if (!isRecord(args)) return [];
  const nodes = isRecord(args.structure) && Array.isArray(args.structure.nodes) ? args.structure.nodes : [];
  const named = args.kind === 'images' ? args.images : args.kind === 'import_structure' ? nodes.map(node => isRecord(node) ? node.image : undefined) : [];
  return Array.isArray(named) ? named.filter(isRecord) : [];
}

/** Why this file is not sent, or undefined. Only an image leaves the device. */
async function refusalOf(file: string): Promise<string | undefined> {
  if (!path.isAbsolute(file)) return 'Give an absolute path on the device where this MCP connection runs.';
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) return 'This is not a file.';
    if (stat.size > MAX_BLOB_BYTES) return `The file is larger than ${MAX_BLOB_BYTES / 1024 / 1024} MB.`;
    const handle = await fs.open(file);
    try {
      const { buffer, bytesRead } = await handle.read(new Uint8Array(16), 0, 16, 0);
      return imageMimeOf(buffer.subarray(0, bytesRead)) ? undefined : NOT_AN_IMAGE;
    } finally { await handle.close(); }
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'There is no such file on this device.' : 'The file cannot be read.';
  }
}

/**
 * The call with every `{path}` replaced by the reference M3E gave for the bytes. All files are
 * checked before the first is sent, and one refused file fails the whole call.
 */
export async function sendImages(args: RecordValue, upload: UploadImage): Promise<RecordValue> {
  const files = [...new Set(imageEntries(args).map(entry => String(entry.path)))];
  if (files.length === 0) return args;
  const refused = new Map<string, string>();
  const stopWhenRefused = (): void => {
    if (refused.size === 0) return;
    throw new ImageFilesRefused(['Nothing was created.', ...files.filter(file => refused.has(file)).map(file => `${file}: ${refused.get(file)}`)].join('\n'));
  };
  await inParallel(files, UPLOADS_AT_ONCE, async file => {
    const reason = await refusalOf(file);
    if (reason) refused.set(file, reason);
  });
  stopWhenRefused();

  const references = new Map<string, RecordValue>();
  await inParallel(files, UPLOADS_AT_ONCE, async file => {
    const bytes = await fs.readFile(file).catch(() => undefined);
    if (!bytes) { refused.set(file, 'The file cannot be read.'); return; }
    const { ok, blob, thumb, error } = await upload(bytes);
    if (ok === true) references.set(file, { blob, ...(thumb === undefined ? {} : { thumb }) });
    else refused.set(file, typeof error === 'string' ? error : 'M3E did not accept the image.');
  });
  stopWhenRefused();

  const sent = (entry: RecordValue): RecordValue => {
    const { path: file, ...rest } = entry;
    return { ...rest, ...references.get(String(file)) };
  };
  if (args.kind === 'images') {
    return { ...args, images: imageEntries(args).map(entry => ({ text: imageNameOf(path.basename(String(entry.path))), ...sent(entry) })) };
  }
  const structure = args.structure as { nodes: RecordValue[] };
  return { ...args, structure: { ...structure, nodes: structure.nodes.map(node => isRecord(node.image) ? { ...node, image: sent(node.image) } : node) } };
}
