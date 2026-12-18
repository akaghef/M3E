const cache = new Map<string, { status: "loading" | "ready" | "error"; image?: CanvasImageSource }>();
const listeners = new Set<(imageKey: string) => void>();

export function onImageReady(listener: (imageKey: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function imageBitmap(imageKey: string | undefined): CanvasImageSource | undefined {
  if (!imageKey) return undefined;
  const entry = cache.get(imageKey);
  return entry?.status === "ready" ? entry.image : undefined;
}

/** Start a decode. The command itself stays stable; arrival notifies listeners so tiles can repaint. */
export function requestImage(imageKey: string | undefined): void {
  if (!imageKey || cache.has(imageKey)) return;
  if (typeof Image === "undefined") return;
  const image = new Image();
  image.crossOrigin = "anonymous";
  cache.set(imageKey, { status: "loading" });
  image.onload = () => {
    cache.set(imageKey, { status: "ready", image });
    for (const listener of listeners) listener(imageKey);
  };
  image.onerror = () => {
    cache.set(imageKey, { status: "error" });
  };
  image.src = imageKey;
}

export function resetImageCache(): void {
  cache.clear();
}
