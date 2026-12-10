import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { estateSql } from "../src/lib/storage/postgres";

vi.mock("node:child_process", () => ({ spawn: vi.fn(), spawnSync: vi.fn() }));
vi.mock("node:fs", () => ({ existsSync: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("allows navigation requests to fail quickly during a PostgreSQL outage and reconnects after the cooldown", () => {
  vi.stubEnv("DATABASE_URL", "postgresql://estate@example.test/estate");
  vi.useFakeTimers();
  const run = vi.mocked(spawnSync);
  run.mockReturnValueOnce({ status: 2, stderr: "Connection refused" } as ReturnType<typeof spawnSync>);
  expect(() => estateSql("SELECT 1")).toThrow(/Cannot connect/);
  expect(() => estateSql("SELECT 1")).toThrow(/Cannot connect/);
  expect(run).toHaveBeenCalledTimes(1);

  vi.advanceTimersByTime(2_000);
  run.mockReturnValue({ status: 0, stdout: "1\n" } as unknown as ReturnType<typeof spawnSync>);
  expect(estateSql("SELECT 1")).toBe("1");
  expect(run).toHaveBeenCalledTimes(2);
});

it.skipIf(process.platform !== "win32")("starts only one recovery process for the managed local cluster without replaying SQL", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ESTATE_LOCAL_RECOVERY", undefined);
  vi.stubEnv("DATABASE_URL", "postgresql://estate@127.0.0.1:55439/postgres");
  vi.useFakeTimers();
  vi.mocked(existsSync).mockReturnValue(true);
  const run = vi.mocked(spawnSync);
  run.mockReturnValue({ status: 2, stderr: "Connection refused" } as ReturnType<typeof spawnSync>);
  const start = vi.mocked(spawn);
  start.mockReturnValue({ on: vi.fn(), unref: vi.fn() } as unknown as ReturnType<typeof spawn>);

  expect(() => estateSql("UPDATE public.estate_state SET revision = revision + 1")).toThrow(/attempting to restart/);
  expect(() => estateSql("SELECT 1")).toThrow(/attempting to restart/);
  expect(run).toHaveBeenCalledTimes(1);
  expect(start).toHaveBeenCalledTimes(1);

  vi.advanceTimersByTime(2_000);
  expect(() => estateSql("SELECT 1")).toThrow(/attempting to restart/);
  expect(run).toHaveBeenCalledTimes(2);
  expect(start).toHaveBeenCalledTimes(1);
});
