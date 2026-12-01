#!/usr/bin/env node
import { runCLI } from "./cli-command.js";

process.exitCode = await runCLI(process.argv.slice(2));
