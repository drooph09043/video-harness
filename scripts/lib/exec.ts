import { execFileSync, execSync } from "node:child_process";

export type RunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  ms: number;
};

/**
 * Runs a command, capturing output instead of throwing.
 * `shell: true` is needed for npm/npx on Windows, where they resolve to .cmd shims.
 */
export const run = (
  cmd: string,
  args: string[] = [],
  opts: { shell?: boolean } = {},
): RunResult => {
  const start = Date.now();
  try {
    const stdout = execFileSync(cmd, args, {
      encoding: "utf8",
      shell: opts.shell,
    });
    return { ok: true, stdout, stderr: "", ms: Date.now() - start };
  } catch (err) {
    const e = err as { stdout?: Buffer; stderr?: Buffer; message: string };
    return {
      ok: false,
      stdout: e.stdout?.toString() ?? "",
      stderr: e.stderr?.toString() ?? e.message,
      ms: Date.now() - start,
    };
  }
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
