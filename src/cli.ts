#!/usr/bin/env node
import '@angular/compiler'; // Required for JIT compilation of Angular dependencies
import * as fs from 'fs';
import * as path from 'path';
import { analyzeSpec } from './index.js';

function printUsage() {
  console.log('Usage: xapi-analyze <spec-file> [--format json|pretty]');
}

function main() {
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

  const result = analyzeSpec(content);

  if (format === 'json') {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('Spec:', result.spec);
  console.log('Diagnostics count:', result.diagnostics?.length ?? 0);
  if (result.diagnostics?.length) {
    for (const d of result.diagnostics) {
      console.log('-', d);
    }
  }
  if (result.oas31?.uiModel) {
    console.log('OpenAPI 3.1 UI model keys:', Object.keys(result.oas31.uiModel || {}));
  }
}

main();


