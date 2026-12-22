import { isBlobUrl } from "../shared/blob_ref";

/**
 * Decoded pictures, beside the paint commands that name them by key.
 *
 * The image blob of a node is asked for only while it is on the screen, in a tile that is painted or in
 * the SVG scene, so a picture off the screen costs no request. Its answer tells a picture that is gone
 * from one that cannot be reached now, and the decoded blobs share one limit. Every other key (icon,
 * avatar, sprite) is requested when a scene is built and stays.
 */
const BLOB_BYTES_LIMIT = 256 * 1024 * 1024;
/** Longest side that is kept. A larger picture is scaled down. */
const MAX_SIDE = 4096;
/** A picture painted this recently belongs to the screen and is not dropped, whatever the limit. */
const IN_USE_MS = 10_000;
const FIRST_RETRY_MS = 30_000;
const LAST_RETRY_MS = 5 * 60_000;

export interface Picture {
  state: "loading" | "ready" | "missing";
  image?: CanvasImageSource;
  width: number;
  height: number;
  /** Decoded size of a blob. Zero for any other key. */
  bytes: number;
  paintedAt: number;
  /** Set when a blob could not be reached and its wait is over. The next painting asks again. */
  due: boolean;
  wait: number;
}

const pictures = new Map<string, Picture>();
const listeners = new Set<(imageKey: string) => void>();
let blobBytes = 0;

/** Called with a key whose tiles have to be painted again: it arrived, it is missing, or its retry is due. */
export function onImageChange(listener: (imageKey: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function changed(imageKey: string): void {
  for (const listener of listeners) listener(imageKey);
}

/** Start loading. A key that is already known is left alone, unless its retry is due. */
export function requestImage(imageKey: string): void {
  const known = pictures.get(imageKey);
  if (known && !known.due) return;
  const blob = isBlobUrl(imageKey);
  if (!blob && typeof Image === "undefined") return;
  const picture = known ?? { state: "loading", width: 0, height: 0, bytes: 0, paintedAt: 0, due: false, wait: 0 };
  picture.due = false;
  pictures.set(imageKey, picture);
  if (blob) void loadBlob(imageKey, picture);
  else loadElement(imageKey, picture);
}

/** What shows a picture: its key, the original's when that is a thumbnail, and the rectangle it stands in. */
export interface PictureSource {
  imageKey: string;
  fullKey?: string;
  fit?: "contain" | "cover";
  imageW: number;
  imageH: number;
}

/** Units of the rectangle that one pixel of the picture covers. */
export function pixelSize(source: PictureSource, picture: Picture): number {
  return (source.fit === "cover" ? Math.max : Math.min)(source.imageW / picture.width, source.imageH / picture.height);
}

function askedPicture(imageKey: string): Picture | undefined {
  requestImage(imageKey);
  return pictureForTile(imageKey);
}

/**
 * The picture to show now, at so many device pixels for each unit of its rectangle: the thumbnail while its
 * pixels are enough, else the original. This asks for what it needs, so it is called only for what is on
 * the screen.
 */
export function pictureAt(source: PictureSource, scale: number): { key: string; picture?: Picture } {
  const first = { key: source.imageKey, picture: askedPicture(source.imageKey) };
  const state = first.picture?.state;
  if (!source.fullKey || (state === "ready" && pixelSize(source, first.picture!) * scale <= 1.01)) return first;
  const full = { key: source.fullKey, picture: state === "loading" ? pictureForTile(source.fullKey) : askedPicture(source.fullKey) };
  return full.picture?.state === "ready" || state === "missing" ? full : first;
}

/** The picture for the tile that is being painted. Undefined when nothing was requested for this key. */
export function pictureForTile(imageKey: string): Picture | undefined {
  const picture = pictures.get(imageKey);
  if (picture) picture.paintedAt = Date.now();
  return picture;
}

export function resetImageCache(): void {
  pictures.clear();
  blobBytes = 0;
}

function loadElement(imageKey: string, picture: Picture): void {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    Object.assign(picture, { state: "ready", image, width: image.naturalWidth, height: image.naturalHeight });
    changed(imageKey);
  };
  image.onerror = () => { picture.state = "missing"; };
  image.src = imageKey;
}

async function loadBlob(imageKey: string, picture: Picture): Promise<void> {
  let body: Blob | undefined;
  try {
    const response = await fetch(imageKey);
    if (response.ok) body = await response.blob();
    else if (response.status !== 404) throw new Error(`HTTP ${response.status}`);
  } catch {
    picture.wait = Math.min(LAST_RETRY_MS, picture.wait * 2 || FIRST_RETRY_MS);
    setTimeout(() => {
      picture.due = true;
      changed(imageKey);
    }, picture.wait);
    if (picture.state === "missing") return; // The tiles say so already.
    picture.state = "missing";
    changed(imageKey);
    return;
  }
  const image = body && await decode(body).catch(() => undefined);
  if (image) {
    const { width, height } = image;
    Object.assign(picture, { state: "ready", image, width, height, bytes: width * height * 4, paintedAt: Date.now() });
    blobBytes += picture.bytes;
    dropUnused();
  } else picture.state = "missing";
  changed(imageKey);
}

async function decode(body: Blob): Promise<ImageBitmap> {
  const full = await createImageBitmap(body, { imageOrientation: "from-image" });
  const scale = MAX_SIDE / Math.max(full.width, full.height);
  if (scale >= 1) return full;
  const small = await createImageBitmap(full, {
    resizeWidth: Math.round(full.width * scale), resizeHeight: Math.round(full.height * scale), resizeQuality: "medium",
  });
  full.close();
  return small;
}

/** Above the limit, the blobs that have not been painted for longest go first. */
function dropUnused(): void {
  if (blobBytes <= BLOB_BYTES_LIMIT) return;
  const usedAfter = Date.now() - IN_USE_MS;
  const unused = [...pictures].filter(([, picture]) => picture.bytes > 0 && picture.paintedAt < usedAfter)
    .sort(([, left], [, right]) => left.paintedAt - right.paintedAt);
  for (const [imageKey, picture] of unused) {
    if (blobBytes <= BLOB_BYTES_LIMIT) return;
    (picture.image as ImageBitmap).close();
    blobBytes -= picture.bytes;
    pictures.delete(imageKey);
  }
}
