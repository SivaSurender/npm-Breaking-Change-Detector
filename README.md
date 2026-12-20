# Upgrade Lens

Preview an npm dependency upgrade against the code you actually ship. Compare two exact releases and get file locations for newly introduced TypeScript diagnostics. Works with typed packages in TypeScript and checked JavaScript projects.

## Try the Zod migration

Use Node 22.14+ and npm on macOS or Linux. From the extracted directory run

```sh
npm ci --ignore-scripts
npm test
npm run demo
```

The final command intentionally exits 1. Both examples import Zod. Only the first calls a removed method.

```text
zod 3.25.76 → 4.1.12
checkout.ts:4:23 TS2339 Property 'ip' does not exist on type 'ZodString'.
1 new, 0 existing, 0 resolved
```

Run the control example for an exit code of 0.

```sh
node cli.js zod 3.25.76 4.1.12 --project compatible --json
```

## Check your project

Install your application's normal dependencies first. Run the CLI from this checkout with a path to the app directory containing tsconfig.json or source files. Replace the example versions with the installed and proposed versions.

```sh
node cli.js zod 3.25.76 4.1.12 --project ../my-app
```

Scoped names such as @scope/package are accepted. Use exact releases, without ranges or tags. Run separately for each workspace. For CI, use --json to capture introduced, existing and resolved diagnostics plus the before and after import lists and warnings. Keep the process exit code when saving JSON.

| Exit | Meaning |
| --- | --- |
| 0 | No new diagnostics or resolution warnings |
| 1 | New diagnostics detected. Inspect warnings too |
| 2 | Inconclusive check, invalid input or setup failure |

## How it works

1. Read the project's tsconfig.json or use strict NodeNext defaults. Enable JS checking and skip declaration-file checking. Emit no files.
2. For each version, run npm install in a temporary directory with lifecycle scripts disabled. Registry access is required unless cached. The application manifest, lockfile and installed packages are left in place.
3. Redirect direct imports of the named dependency and its subpaths through the TypeScript resolver. Other app imports use the local environment.
4. Match diagnostics by file, location, code and message. A changed diagnostic counts as a resolution and a new finding. Remove temporary installs on exit.

## Limits

This is a static preview. Always run your runtime tests. Behaviour changes, untyped APIs, computed require calls, suppressed errors and code outside the compiler's scope can escape detection. Focus on ES imports with bundled type declarations. Separate @types packages, peer dependencies, monorepo references and bundler aliases may resolve differently from a full upgrade. Transitive dependencies are freshly resolved and can affect results. Inspect existing errors before relying on the comparison. The CLI uses npm settings available in the temporary directory, so project-local registry settings may be unavailable.

## Contributing

Run npm test for offline compiler fixtures. Include a minimal consumer and both declaration shapes with a regression report. For live integration testing, run both examples above and verify the exit codes. CI runs the offline suite on Node 22 and 24.

MIT licensed.
