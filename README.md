# XAPI Spec Analyzer (external)

CLI and API for third-party teams to analyze OpenAPI 3.1 / AsyncAPI 3.0 specs using X‑Venture's language service without accessing the main repo.
# XAPI Spec Analyzer (external)

CLI and API for third-party teams to analyze OpenAPI 3.1 / AsyncAPI 3.0 specs using X‑Venture's language service without accessing the main repo.

## Install

```
## Install

```
npm install
npm run build
```

## CLI

```
node build/cli.js path/to/spec.yaml --format json
```

Outputs detected spec, diagnostics, and (for OpenAPI 3.1) a mapped UI model.

## API

```ts
## CLI

```
node build/cli.js path/to/spec.yaml --format json
```

Outputs detected spec, diagnostics, and (for OpenAPI 3.1) a mapped UI model.

## API

```ts
import { analyzeSpec } from '@nus-dev/xapi-spec-analyzer';

const res = analyzeSpec(specString);
console.log(res.spec, res.diagnostics);
const res = analyzeSpec(specString);
console.log(res.spec, res.diagnostics);
```

## Notes
- Uses existing `@x-venture/language-server` and `@x-venture/xapi-editor-core` under the hood.
- No Monaco dependency is required at runtime.
