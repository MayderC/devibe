#!/usr/bin/env node
import { runCli } from '../dist/cli.js'

runCli().catch(error => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
