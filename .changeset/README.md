# Changesets

This repo uses Changesets to version server and web and create GitHub releases. Both packages are private, so nothing is published to npm.

1. Add a changeset in your PR: bunx changeset (use bunx changeset --empty for docs/CI-only changes).
2. Merge to main. CI opens a "Version packages" PR that bumps versions and writes changelogs.
3. Merge that PR. CI runs changeset tag, creating tags and GitHub Releases.

```bash
bunx changeset
bunx changeset status
bunx changeset version
bunx changeset tag
```
