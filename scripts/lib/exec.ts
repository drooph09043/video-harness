import { execSync, spawnSync } from "node:child_process";

export type RunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  ms: number;
};

/**
 * Runs a command, capturing output instead of throwing.
 * `shell: true` is needed for npm/npx on Windows, where they resolve to .cmd shims.
 *
 * Uses `spawnSync` (not `execFileSync`) specifically so `stderr` is always captured and
 * returned, on success as well as failure. Many tools (ffmpeg chief among them) write
 * normal, wanted output — progress, and in ffmpeg's `loudnorm` filter's case the actual
 * measured-loudness JSON stats a caller needs to read — to stderr on a successful (exit 0)
 * run. `execFileSync` only exposes captured stderr via the error object it throws on a
 * non-zero exit, so a caller reading `.stderr` after an `ok: true` result would always get
 * an empty string. `spawnSync` never throws on a non-zero exit and gives stdout/stderr for
 * both outcomes, so callers can rely on `.stderr` regardless of `.ok`.
 */
export const run = (
  cmd: string,
  args: string[] = [],
  opts: { shell?: boolean } = {},
): RunResult => {
  const start = Date.now();
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    shell: opts.shell,
  });
  if (result.error) {
    return {
      ok: false,
      stdout: "",
      stderr: result.error.message,
      ms: Date.now() - start,
    };
  }
  return {
    ok: result.status === 0,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    ms: Date.now() - start,
  };
};

/** Whether a binary is on PATH. */
export const toolExists = (bin: string): boolean => {
  const probe = process.platform === "win32" ? "where" : "which";
  try {
    execSync(`${probe} ${bin}`, { stdio: "ignore", timeout: 5000 });
    return true;
  } catch {
    return false;
  }
};

/**
 * Whether `python -c "<code>"` succeeds. Short timeout guards against the Windows Store python stub.
 * Pass real code (e.g. `"from manim import Scene"`), not just a bare `import <mod>` — stray/broken
 * namespace packages can satisfy a bare import while having no real content.
 */
export const pythonCheck = (code: string): boolean => {
  try {
    execSync(`python -c "${code}"`, { stdio: "ignore", timeout: 8000 });
    return true;
  } catch {
    return false;
  }
};
