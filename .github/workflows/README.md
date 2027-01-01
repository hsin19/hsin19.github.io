# CI/CD Workflows

## Architecture

```text
check.yml           workflow_call  -> format · lint + typecheck · validate content · tests · build · deploy dry-run · e2e (Playwright)
pr.yml              pull_request   -> check.yml · dependency-review -> auto-merge (Dependabot)
                                   -> preview (Cloudflare Workers Previews), address commented on the PR
deploy.yml          push to main   -> check.yml -> deploy Cloudflare Workers (hsin19.com) -> smoke check
pages-redirect.yml  redirect edits -> deploy static redirect to GitHub Pages (hsin19.github.io -> hsin19.com)
```

`check.yml` is the single definition of "did this tree pass", matching `pnpm run check` locally. Both `pr.yml` and `deploy.yml` call it so PRs and direct pushes to `main` share one gate.

## Pull request previews

Every pull request from a branch of this repository, except Dependabot's, is deployed to `pr-<number>-hsin19.<subdomain>.workers.dev`, and each push updates it. Anyone can open it:

- `/` is the home page and `/demo` the admin page over sample data. `/admin` only leads to `/demo`, because nobody can sign in there: Cloudflare Access does not cover that address.
- It has none of the production secrets: Cloudflare does not pass the deployed Worker's secrets on to previews. Don't add them to the Worker's "Previews Base" settings, which every new preview copies.
- `CLOUDFLARE_API_TOKEN` could deploy to `hsin19.com`, so it never meets the pull request's code: one job builds without it, another uploads the result with `cf` from `main`. That stops a malicious dependency, not somebody who can push a branch, because they can change the workflow itself.
- Nothing removes a preview when its pull request closes. At 100 previews (the limit on the free plan) Cloudflare deletes the one that was deployed to least recently.

`previewUrls` in `cloudflare.config.ts` also gives every version deployed from `main` a public address, `<version>-hsin19.<subdomain>.workers.dev`. Those run with the production secrets and without the Cloudflare Access and firewall rules of `hsin19.com`, so the Worker has to keep checking the Access sign-in itself (`apps/worker/src/auth.ts`).

## Required Repository Settings & Secrets

1. **Cloudflare Workers deploy and previews** (Settings -> Secrets and variables -> Actions):
   - Secret `CLOUDFLARE_API_TOKEN`: Account API token scoped to `Workers > hsin19` (`Individual Workers Editor`), all Workers (`Metadata Read-Only`), and `hsin19.com` (`Zone Read`, `Workers Routes Write`, `DNS Write`).
     The all-Workers read is not optional: once the Worker was last deployed from the dashboard, `cf deploy` first downloads its remote config, including the account-level Custom Domains list, which per-Worker roles cannot read; without it every deploy fails with "Unable to fetch bindings, routes, or services metadata".
   - Variable `CLOUDFLARE_ACCOUNT_ID`: Target Cloudflare account ID.
2. **Dependency Review** (Settings -> Code security / Advanced Security):
   - Enable **Dependency graph** (and Dependabot alerts / security updates) so `actions/dependency-review-action` can run on PRs.
3. **Dependabot auto-merge** (Settings -> Secrets and variables -> **Dependabot**, not Actions):
   - Secret `AUTOMERGE_TOKEN`, made as [hsin19/actions](https://github.com/hsin19/actions#token) says, so merged Dependabot PRs trigger `deploy.yml`.
   - Deploy-only actions (`actions/deploy-pages`, `actions/download-artifact`, `actions/upload-pages-artifact`) live in `-manual` groups in `.github/dependabot.yml` so `hsin19/actions` leaves them for human review.
   - Vite+ is in `-manual` groups too: it must move together with the `vite` version in the `pnpm-workspace.yaml` catalog. Where Dependabot left that behind, `check` fails, and `pnpm run lint:repo --fix` and then `pnpm install` on the PR repair it.
