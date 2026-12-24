# CI/CD Workflows

## Architecture

```text
check.yml           workflow_call  -> format · lint + typecheck · validate content · tests · build · deploy dry-run · e2e (Playwright)
pr.yml              pull_request   -> check.yml · dependency-review -> auto-merge (Dependabot)
deploy.yml          push to main   -> check.yml -> deploy Cloudflare Workers (hsin19.com) -> smoke check
pages-redirect.yml  redirect edits -> deploy static redirect to GitHub Pages (hsin19.github.io -> hsin19.com)
```

`check.yml` is the single definition of "did this tree pass", matching `pnpm run check` locally. Both `pr.yml` and `deploy.yml` call it so PRs and direct pushes to `main` share one gate.

## Required Repository Settings & Secrets

1. **Cloudflare Workers deploy** (Settings -> Secrets and variables -> Actions):
    - Secret `CLOUDFLARE_API_TOKEN`: Account API token scoped to `Workers > hsin19` (`Individual Workers Editor`), all Workers (`Metadata Read-Only`), and `hsin19.com` (`Zone Read`, `Workers Routes Write`, `DNS Write`).
      The all-Workers read is not optional: once the Worker was last deployed from the dashboard, `cf deploy` first downloads its remote config, including the account-level Custom Domains list, which per-Worker roles cannot read; without it every deploy fails with "Unable to fetch bindings, routes, or services metadata".
    - Variable `CLOUDFLARE_ACCOUNT_ID`: Target Cloudflare account ID.
2. **Dependency Review** (Settings -> Code security / Advanced Security):
    - Enable **Dependency graph** (and Dependabot alerts / security updates) so `actions/dependency-review-action` can run on PRs.
3. **Dependabot auto-merge** (Settings -> Secrets and variables -> **Dependabot**, not Actions):
    - Secret `AUTOMERGE_TOKEN`: Fine-grained PAT scoped to this repository (`contents: read/write`, `pull requests: read/write`, no expiration) so merged Dependabot PRs trigger `deploy.yml`.
    - Deploy-only actions (`actions/deploy-pages`, `actions/upload-pages-artifact`) live in `-manual` groups in `.github/dependabot.yml` so `hsin19/actions` leaves them for human review.
    - Vite+ is in `-manual` groups too: it must move together with the `vite` version in the `pnpm-workspace.yaml` catalog, so run the upgrade command in the root README instead of merging those PRs.
