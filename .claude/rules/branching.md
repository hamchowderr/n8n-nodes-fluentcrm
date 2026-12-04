# Branching and git

- Never commit directly to `main`. Branch per beads issue: `feature/<bd-id>-<slug>`, `fix/<bd-id>-<slug>`, `chore/<slug>`.
- Open a PR only when Chowderr asks. Chowderr merges.
- Before merging: `gh pr checks` is green (CI runs lint, build and test). After a merge: `git pull` on main.
- The one exception: `npm run release` on main, only when Chowderr explicitly says to release (see `release-and-publish.md`).
- Never `--no-verify`. Never force-push to main.
- Work from beads: `bd list --status in_progress`, then `bd ready`. No beads issue, no code.
- Never commit `dist/`, `node_modules/`, `.env*` or any credential export.
