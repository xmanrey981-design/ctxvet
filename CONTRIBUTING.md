# Contributing to ctxvet

Thanks for your interest in contributing to **ctxvet**!

## Philosophy
- **Zero runtime dependencies:** `ctxvet` runs anywhere Node.js >= 18.18 is installed with instant startup. Keep `dependencies` empty.
- **Low false positives:** Every rule should be practical, explain *why* something matters, and provide an actionable fix.
- **Never leak secrets:** Masked snippets only—never print raw tokens in terminal, JSON, or SARIF output.

## Local Development
No build step or package installation is needed:

```bash
git clone https://github.com/xmanrey981-design/ctxvet.git
cd ctxvet
npm test
npm run check:self
npm run demo
```

## Adding a New Rule
1. Add rule metadata (ID, default severity, description, help text) to `src/constants.js`.
2. Implement the check in the appropriate module under `src/rules/`.
3. Add positive and negative test cases in `test/`.
4. Run `npm test` and `npm run check:self` before opening a pull request.
