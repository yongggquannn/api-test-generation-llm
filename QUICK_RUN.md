# Quick Run Guide - XAPI Spec Analyzer

A standalone CLI and API tool for analyzing OpenAPI 3.1 and AsyncAPI 3.0 specifications using X-Venture's language services.

## 🚀 Quick Start

### Prerequisites
- Node.js (v16 or higher)
- npm

### 1. Install Dependencies
```bash
npm install
```

### 2. Build the Project
```bash
npm run build
```

### 3. Run Analysis

#### Using CLI
```bash
# Analyze a spec file with pretty output
node build/cli.js path/to/your-spec.yaml
# If node command doesn't work, use npx as backup:
npx build/cli.js path/to/your-spec.yaml

# Analyze with JSON output
node build/cli.js path/to/your-spec.yaml --format json
# If node command doesn't work, use npx as backup:
npx build/cli.js path/to/your-spec.yaml --format json

# Try the sample file
npm run analyze:sample
```

#### Using API
```typescript
import { analyzeSpec } from '@nus-dev/xapi-spec-analyzer';

const specContent = `openapi: 3.1.0
info:
  title: My API
  version: 1.0.0`;

const result = analyzeSpec(specContent);
console.log('Spec:', result.spec);
console.log('Diagnostics:', result.diagnostics);
```

## 📁 Project Structure

```
spec-analyzer/
├── src/
│   ├── index.ts      # Main API functions
│   └── cli.ts        # Command-line interface
├── build/            # Compiled JavaScript (after build)
├── samples/          # Sample spec files
└── package.json      # Dependencies and scripts
```

## 🛠️ Available Scripts

| Script | Description |
|--------|-------------|
| `npm run build` | Compile TypeScript to JavaScript |
| `npm run clean` | Remove build directory |
| `npm run dev` | Run CLI in development mode |
| `npm run analyze:sample` | Analyze the sample OpenAPI spec |
| `npm start` | Run the built CLI |

## 📋 What You Get

The analyzer provides:

- **Spec Detection**: Automatically detects OpenAPI 3.1 or AsyncAPI 3.0 specs
- **Diagnostics**: Validation errors, warnings, and suggestions
- **AST**: Abstract Syntax Tree for programmatic access
- **UI Model**: For OpenAPI 3.1 specs, a mapped UI model for frontend integration

## 🔧 CLI Usage

```bash
# Basic usage
xapi-analyze <spec-file> [--format json|pretty]

# Examples
xapi-analyze my-api.yaml
xapi-analyze my-api.json --format json
xapi-analyze samples/oas31-petstore-min.json
```

## 📊 Output Format

### Pretty Format (default)
- Human-readable spec information
- Diagnostic count and details
- OpenAPI 3.1 UI model keys (if applicable)

### JSON Format
- Complete structured output
- All analysis results in JSON format
- Suitable for programmatic processing

## 🎯 Supported Formats

- **OpenAPI 3.1** (YAML/JSON)
- **AsyncAPI 3.0** (YAML/JSON)

## 🔍 Troubleshooting

### Common Issues

1. **File not found error**
   - Ensure the spec file path is correct
   - Use absolute paths if relative paths don't work

2. **Build errors**
   - Run `npm install` first
   - Check Node.js version compatibility

3. **Analysis errors**
   - Verify the spec file is valid YAML/JSON
   - Check if the spec follows OpenAPI 3.1 or AsyncAPI 3.0 format

### Getting Help

- Check the diagnostics output for specific validation errors
- Ensure your spec file is properly formatted
- Verify the spec version is supported (OpenAPI 3.1 or AsyncAPI 3.0)

## 📝 Example Output

```
Spec: {
  name: 'OPEN_API',
  version: 'V310',
  title: 'Pet Store API',
  version: '1.0.0'
}
Diagnostics count: 0
OpenAPI 3.1 UI model keys: ['openapi', 'info', 'paths', 'components']
```

---

**Ready to analyze your API specs!** 🎉
