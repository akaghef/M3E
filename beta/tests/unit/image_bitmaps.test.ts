import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onImageChange, pictureForTile, requestImage, resetImageCache } from "../../src/rendering/image_bitmaps";

const MINUTE = 60_000;
const url = (digit: string) => `/api/blobs/${digit.repeat(64)}`;

const ok = { ok: true, status: 200, blob: async () => new Blob(["png"]) };
const status = (code: number) => ({ ok: false, status: code });
const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() });

const fetched = vi.fn();
const decoded = vi.fn();
const changes: string[] = [];
let stop = () => {};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: 0 });
  vi.stubGlobal("fetch", fetched.mockReset().mockResolvedValue(ok));
  vi.stubGlobal("createImageBitmap", decoded.mockReset().mockImplementation(async () => bitmap(32, 16)));
  changes.length = 0;
  const off = onImageChange((key) => changes.push(key));
  stop = () => { off(); };
});
afterEach(() => {
  stop();
  resetImageCache();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Lets the request and the decoding finish without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe("the pictures of blobs", () => {
  it("are asked for once, turned the way the file says, and reported when they are ready", async () => {
    const image = bitmap(32, 16);
    decoded.mockResolvedValue(image);
    expect(pictureForTile(url("a"))).toBeUndefined();
    requestImage(url("a"));
    expect(pictureForTile(url("a"))).toMatchObject({ state: "loading" });
    requestImage(url("a"));
    await settle();
    requestImage(url("a"));
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(decoded).toHaveBeenCalledWith(expect.any(Blob), { imageOrientation: "from-image" });
    expect(pictureForTile(url("a"))).toMatchObject({ state: "ready", image, width: 32, height: 16 });
    expect(changes).toEqual([url("a")]);
  });

  it("are kept with a longest side of 4096 pixels", async () => {
    const big = bitmap(5000, 2500);
    decoded.mockResolvedValueOnce(big).mockResolvedValueOnce(bitmap(4096, 2048));
    requestImage(url("b"));
    await settle();
    expect(decoded).toHaveBeenLastCalledWith(big, expect.objectContaining({ resizeWidth: 4096, resizeHeight: 2048 }));
    expect(big.close).toHaveBeenCalled();
    expect(pictureForTile(url("b"))).toMatchObject({ state: "ready", width: 4096, height: 2048 });
  });

  it.each([
    ["nobody holds the blob", () => fetched.mockResolvedValue(status(404))],
    ["its bytes cannot be decoded", () => decoded.mockRejectedValue(new Error("not an image"))],
  ])("stay missing when %s", async (_why, arrange) => {
    arrange();
    requestImage(url("c"));
    await settle();
    expect(pictureForTile(url("c"))).toMatchObject({ state: "missing" });
    expect(changes).toEqual([url("c")]);
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    requestImage(url("c"));
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(changes).toHaveLength(1);
  });

  it.each([
    ["the remote does not answer", () => fetched.mockResolvedValue(status(503))],
    ["the network is away", () => fetched.mockRejectedValue(new Error("offline"))],
  ])("are asked for again after 30 seconds, doubling to 5 minutes, when %s", async (_why, arrange) => {
    arrange();
    requestImage(url("d"));
    await settle();
    expect(pictureForTile(url("d"))).toMatchObject({ state: "missing" });
    for (const [index, seconds] of [30, 60, 120, 240, 300, 300].entries()) {
      changes.length = 0;
      await vi.advanceTimersByTimeAsync(seconds * 1000 - 1);
      requestImage(url("d"));
      expect(fetched).toHaveBeenCalledTimes(index + 1);
      expect(changes).toEqual([]);
      // Nothing is sent by the clock alone: a tile that shows the picture has to ask.
      await vi.advanceTimersByTimeAsync(1);
      expect(changes).toEqual([url("d")]);
      expect(fetched).toHaveBeenCalledTimes(index + 1);
      requestImage(url("d"));
      await settle();
      expect(fetched).toHaveBeenCalledTimes(index + 2);
    }
    fetched.mockResolvedValue(ok);
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    requestImage(url("d"));
    // It keeps saying that the picture is missing until the picture is here.
    expect(pictureForTile(url("d"))).toMatchObject({ state: "missing" });
    await settle();
    expect(pictureForTile(url("d"))).toMatchObject({ state: "ready" });
  });

  it("share 256 MB, and a picture painted in the last 10 seconds is not dropped for it", async () => {
    decoded.mockImplementation(async () => bitmap(4096, 4096)); // 64 MB each
    const load = async (digit: string) => {
      requestImage(url(digit));
      await settle();
    };
    for (const digit of ["1", "2", "3", "4", "5"]) await load(digit);
    for (const digit of ["1", "2", "3", "4", "5"]) expect(pictureForTile(url(digit))?.state).toBe("ready");
    const first = pictureForTile(url("1"))!.image as unknown as ReturnType<typeof bitmap>;
    await vi.advanceTimersByTimeAsync(9_000);
    pictureForTile(url("3"));
    await vi.advanceTimersByTimeAsync(2_000);
    await load("6");
    // Two had to go for 256 MB: the ones not painted for longest.
    expect(["1", "2", "3", "4", "5", "6"].filter((digit) => pictureForTile(url(digit)))).toEqual(["3", "4", "5", "6"]);
    expect(first.close).toHaveBeenCalled();
    await load("1");
    expect(pictureForTile(url("1"))?.state).toBe("ready");
  });
});

it("a picture that is not a blob is loaded as an image element and kept", () => {
  const made: Array<Record<string, unknown>> = [];
  vi.stubGlobal("Image", class { naturalWidth = 64; naturalHeight = 48; constructor() { made.push(this as never); } });
  requestImage("https://example.com/a.png");
  requestImage("https://example.com/a.png");
  expect(made).toHaveLength(1);
  (made[0]!.onload as () => void)();
  expect(pictureForTile("https://example.com/a.png")).toMatchObject({ state: "ready", image: made[0], width: 64, height: 48 });
  expect(changes).toEqual(["https://example.com/a.png"]);
  expect(fetched).not.toHaveBeenCalled();
});
