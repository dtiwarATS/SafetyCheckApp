import { execSync } from "node:child_process";

const PORTS = [1420, 1421];

function freePortsOnWindows() {
  for (const port of PORTS) {
    try {
      const output = execSync(`netstat -ano | findstr :${port}`, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });

      const pids = [
        ...new Set(
          output
            .split(/\r?\n/)
            .map((line) => line.trim().split(/\s+/).pop())
            .filter((pid) => pid && /^\d+$/.test(pid)),
        ),
      ];

      for (const pid of pids) {
        try {
          execSync(`taskkill /PID ${pid} /F`, { stdio: "ignore" });
          console.log(`Stopped process ${pid} on port ${port}`);
        } catch {
          // Process may have already exited.
        }
      }
    } catch {
      // No listeners on this port.
    }
  }
}

if (process.platform === "win32") {
  freePortsOnWindows();
} else {
  for (const port of PORTS) {
    try {
      execSync(`npx --yes kill-port ${port}`, { stdio: "inherit" });
    } catch {
      // Ignore if nothing is listening.
    }
  }
}

console.log("Dev ports 1420/1421 are ready.");
