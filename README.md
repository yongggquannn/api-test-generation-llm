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

# Analyze with JSON output
node build/cli.js path/to/your-spec.yaml --format json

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

## Procedure (Development procedure)

We are following feature-based development. To find out more, click [here](https://circleci.com/blog/trunk-vs-feature-based-dev/). Below are the steps on following feature-based development:

1. Check out a **new branch** and name it to what you intend to do, the branch
   name should follow the convention here:
   [link](https://www.conventionalcommits.org/en/v1.0.0/)

   - Category should be one of the, but not limited to, the following:

     - feat: for adding/ refactoring/ removing a feature
     - fix: for fixing a bug
     - chore: for refactoring
     - doc: for readme updates

   - Description should sum up the purpose of the branch. Should be short and
     kebab-cased

     - Example:

       git checkout -b feat/your-feature-name

   - Use one branch per fix/feature
   - Each branch should be small enough, and revertable
   - For branch names with fixes, you can include the clickup id inside, with the convention `fix/[feature-name]`. (E.g. `fix/event-page-one`)

2. Commit your changes as you develop

   - Please provide a git message that explains what changes have been made

   - Example:

     ```shell
     git commit -m "feat: added new button to hero section in landing page"
     ```

3. Before pushing, make sure your branch is updated

   - Pull from the development branch

     ```shell
     git checkout development
     git pull
     ```

   - Merge from dev

      ```shell
      git checkout feat/your-feature-name
      git merge development
      ```

4. Push the branch to the remote repo

   - If this is the first time pushing the branch do:

     ```shell
     git push --set-upstream origin YOUR_BRANCH_NAME
     ```

   - For subsequent pushes, do:

     ```shell
     git push
     ```

     or

      ```shell
      git push origin YOUR_BRANCH_NAME
      ```

5. Make a pull request (PR) once your feature is ready for review

   - Create a PR from _source_: YOUR*BRANCH_NAME to \_destination*: dev
     branch

   - Resolve merge conflicts, if any

   - Assign at least one member from the team as the reviewer to review the code changes

   - In the PR, add the following description for these questions:
     - What does this PR do?
     - Why are we doing this?
