# Git and GitHub workflow (for the evaluation)

```bash
git init && git add . && git commit -m "chore: initial NovaTech project"
git branch -M main
git remote add origin https://github.com/<you>/NovaTech.git
git push -u origin main
```

## One branch per feature, then a pull request
```bash
git switch -c feature/seller-dashboard
# ...work, then small commits:
git add -p
git commit -m "feat(seller): add camera capture with upload fallback"
git push -u origin feature/seller-dashboard     # open a Pull Request on GitHub (the template appears)
```
CI (`.github/workflows/ci.yml`) runs the tests and the build on every pull request. Merge only when it is green.

## Suggested commit history for this work
1. `feat(seller): sell your product page, registration and dashboard shell`
2. `feat(seller): camera capture, multi-photo product form`
3. `feat(seller): charts, date range, CSV export, order page`
4. `feat(store): zustand-style store for seller data`
5. `feat(api): retry with back-off, simulated product CRUD`
6. `feat(catalog): infinite scroll option`
7. `feat(auth): admin role and RoleRoute`
8. `chore(deploy): VITE_BASE, env files, CI`
9. `test: store, retry, csv, charts, dashboard flows`
10. `docs: architecture, demo script, viva Q&A`

Commit messages: `type(scope): short sentence` where type is feat, fix, test, docs, chore, refactor.
After `npm install` commit `package-lock.json` too (it changed because of new dev dependencies).
