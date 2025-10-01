#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { analyzeSpec } from './index.js';

function printUsage() {
  console.log('Usage: xapi-analyze <spec-file> [--format json|pretty]');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    printUsage();
    process.exit(1);
  }
  const file = args[0];
  const formatIdx = args.indexOf('--format');
  const format = formatIdx !== -1 ? args[formatIdx + 1] : 'pretty';

  const fullPath = path.resolve(process.cwd(), file);
  if (!fs.existsSync(fullPath)) {
    console.error(`File not found: ${fullPath}`);
    process.exit(1);
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  const result = await analyzeSpec(content);

  if (format === 'json') {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('Spec type:', result.specType);
    console.log('Diagnostics count:', result.diagnostics.length);
    for (const d of result.diagnostics) console.log('-', d.message, d.path ?? '');
    if (result.uiModel) {
      console.log('UI model keys:', Object.keys(result.uiModel));
    }
  }
}

main();
