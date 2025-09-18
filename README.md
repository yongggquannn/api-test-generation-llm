# XAPI Spec Analyzer (external)

CLI and API for third-party teams to analyze OpenAPI 3.1 / AsyncAPI 3.0 specs using X‑Venture's language service without accessing the main repo.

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
import { analyzeSpec } from '@nus-dev/xapi-spec-analyzer';

const res = analyzeSpec(specString);
console.log(res.spec, res.diagnostics);
```

## Notes
- Uses existing `@x-venture/language-server` and `@x-venture/xapi-editor-core` under the hood.
- No Monaco dependency is required at runtime.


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
