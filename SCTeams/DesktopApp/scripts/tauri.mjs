import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const cargoBin = path.join(os.homedir(), ".cargo", "bin");
const pathSeparator = process.platform === "win32" ? ";" : ":";
const existingPath = process.env.PATH ?? process.env.Path ?? "";

const env = {
  ...process.env,
  PATH: `${cargoBin}${pathSeparator}${existingPath}`,
  Path: `${cargoBin}${pathSeparator}${existingPath}`,
};

const args = process.argv.slice(2);

if (args.length === 0) {
  console.error("Usage: node scripts/tauri.mjs <tauri-cli-args>");
  process.exit(1);
}

const child = spawn("npx", ["tauri", ...args], {
  cwd: projectRoot,
  env,
  shell: true,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});

child.on("error", (error) => {
  console.error("Failed to start Tauri CLI:", error.message);
  process.exit(1);
});
