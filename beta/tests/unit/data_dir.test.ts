import fs from "node:fs";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { currentDataDir } from "../../src/node/data_dir";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("uses M3E_DATA_DIR exactly when it is set", () => {
  vi.stubEnv("M3E_DATA_DIR", "relative/workspace");
  expect(currentDataDir()).toBe("relative/workspace");
});

it("keeps an empty M3E_DATA_DIR instead of falling back", () => {
  vi.stubEnv("M3E_DATA_DIR", "");
  expect(currentDataDir()).toBe("");
});

it("uses the beta data directory when M3E_DATA_DIR is unset", () => {
  vi.stubEnv("M3E_DATA_DIR", undefined);
  expect(process.env.M3E_DATA_DIR).toBeUndefined();
  expect(currentDataDir()).toBe(path.resolve(__dirname, "../../data"));
});

it("is the data directory start_viewer calls", () => {
  const source = fs.readFileSync(path.join(__dirname, "../../src/node/start_viewer.ts"), "utf8");
  expect(source).toContain('from "./data_dir"');
  expect(source).not.toMatch(/function currentDataDir\s*\(/);
});
