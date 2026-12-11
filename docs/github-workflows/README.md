# GitHub Actions templates

The repository upload used a GitHub OAuth credential **without the `workflow` scope**, so GitHub rejected active workflow files under `.github/workflows/`.

These files are kept as templates. To enable CI and release automation:

1. Create a fine-grained personal access token with **Contents: write** and **Workflows: write** for the repo.
2. Copy them into `.github/workflows/`:

```bash
mkdir -p .github/workflows
cp docs/github-workflows/ci.yml .github/workflows/ci.yml
cp docs/github-workflows/release-node-app.yml .github/workflows/release-node-app.yml
git add .github/workflows
git commit -m "ci: enable GitHub Actions workflows"
git push
```

Or use GitHub CLI after authenticating with the workflow scope:

```bash
gh auth refresh -s workflow,repo
```

`ci.yml` runs typecheck, tests, web build and Foundry tests. `release-node-app.yml` builds the portable node app ZIP, Windows Setup.exe and SHA256SUMS on a tag and attaches them to the release.
