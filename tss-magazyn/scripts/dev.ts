// npm run dev: the server and the page together, signed in as MAGAZYN_DEV_USER.
import { spawn } from "node:child_process";

const env = { MAGAZYN_DEV_USER: "Dev", KEEP_FREE_GB: "1", ...process.env };
const run = (command: string, args: string[]) => spawn(command, args, { stdio: "inherit", env, shell: process.platform === "win32" });
const both = [
  run(process.execPath, ["--watch", "--disable-warning=ExperimentalWarning", "server/main.ts"]),
  run("npx", ["vite", "web"]),
];
for (const child of both) child.on("exit", () => { for (const other of both) other.kill(); });
console.log("Magazyn: http://localhost:3021");
