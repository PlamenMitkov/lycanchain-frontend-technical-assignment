# Lycan Desk

Take-home assignment for the Frontend Engineer (React.js / Web3) role at LycanChain.

The assignment brief is `technical assignment.md` on the `candidate` branch. On `main` that file is empty. Source code is the same on both branches.

```bash
git checkout candidate
```

Read the brief, then install and run the desk.

## Setup

`package.json` lists the packages this app uses. `node_modules` is not included. Review `package.json` and `package-lock.json` before you install anything.

```bash
npm ci
npm test
npm run dev
```

The dev server listens on `http://127.0.0.1:4317`.

`npm test` runs the contract tests in `tests/contract.test.ts`. A failing test is a defect against the desk contract.
