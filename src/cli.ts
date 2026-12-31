#!/usr/bin/env node
import { runCLI } from "./cli-command.js";

// A reader such as `head` can close the pipe early; the command must still finish and log out.
for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") throw error;
  });
}

// `once` leaves a second Ctrl-C to end the process immediately.
const interrupt = new AbortController();
process.once("SIGINT", () => interrupt.abort());
process.exitCode = await runCLI(process.argv.slice(2), { signal: interrupt.signal });
// End by the signal itself so a calling shell sees the interruption and stops its own loop.
if (interrupt.signal.aborted) process.kill(process.pid, "SIGINT");
