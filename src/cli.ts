#!/usr/bin/env node
import { runCLI } from "./cli-command.js";

// A reader such as `head` can close the pipe early; the command must still finish and log out.
for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") throw error;
  });
}

process.exitCode = await runCLI(process.argv.slice(2));
