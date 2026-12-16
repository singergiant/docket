# Releasing Docket

Day-to-day work and releases are separate. Pushing to `main` never changes what users install.

| Action | What users see |
|---|---|
| Commit or push to `main` | Nothing changes for them. GitHub shows the new code, and a Docker `edge` image is built for testing. |
| Push a version tag (`v1.2.3`) | **A release.** Docker `latest` and `1.2.3` are published, and npm gets the new `docket-mcp`. |

## Cutting a release

```bash
scripts/release.sh 1.2.3
```

The script checks that `main` is clean and pushed, shows the changes since the last release, then bumps `package.json`, commits, tags `v1.2.3` and pushes. GitHub Actions does the rest:

- **Docker image** (`docker.yml`) builds amd64 + arm64 and tags `1.2.3`, `1.2` and `latest`.
- **npm** (`npm-publish.yml`) checks the tag matches `package.json` and **stages** the new version. It goes live only after a maintainer approves it on npmjs.com (Staged packages → Approve, with 2FA), or with `npm stage approve <stage-id>`.

Pick the version with [semver](https://semver.org): `1.0.1` for fixes, `1.1.0` for new features, `2.0.0` if something breaks for existing users (for example a renamed MCP tool).

## Trying an unreleased build

- Docker: `DOCKET_VERSION=edge docker compose up -d`
- npm: `npm pack` in a checkout, then `npm install -g ./docket-mcp-*.tgz`

## One-time setup (maintainers)

npm publishing uses [trusted publishing](https://docs.npmjs.com/trusted-publishers), so there's no npm token in GitHub. On npmjs.com, open **docket-mcp → Settings → Trusted publisher**, choose **GitHub Actions**, and enter owner `singergiant`, repository `docket`, workflow `npm-publish.yml`. Leave **Allow npm publish** and **Allow npm dist-tag** unchecked, so every release needs a human approval.
