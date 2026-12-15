# OptDemos

[Open the interactive gallery](https://pu-shd.github.io/optdemos/)

Explore 18 Stellato Group research projects with small browser experiments. Start with
[two overlapping spotlights](https://pu-shd.github.io/optdemos/#demo/fomtools),
[the cost of accuracy](https://pu-shd.github.io/optdemos/#demo/rand_nla_fom)
or [measurements from generated solvers](https://pu-shd.github.io/optdemos/#demo/fomtools_experiments).

This independent educational site covers public non-forks. Each experiment explains the connection to its research and links to a reviewed file. Only the timing comparison uses recorded measurements. All other examples use synthetic inputs and simplified models. See the [source map and refresh policy](docs/upstream.md).

## Local setup

Use Node 24.14.0 with its bundled npm on macOS or Linux. Node 25.2.1 also works. No local secrets, configuration, database or solver licenses are needed. The fonts ship locally with their licenses.

```sh
npm ci
npx playwright install chromium webkit
npm run check
npm run dev
```

On a fresh Ubuntu system use `npx playwright install --with-deps chromium webkit` instead for the browser installation step. Open the URL printed by Vite. Use `npm run format` to rewrite formatting. The check runs Biome lint and formatting checks, TypeScript, Node model tests, the production build and Playwright on desktop Chromium and phone-sized WebKit. Browser tests use port 4173. The checked-in lockfile pins npm packages.

## Deployment

GitHub Pages uses GitHub Actions as its source. The check job on Ubuntu also builds the Docker image. Only a passing push to main publishes the relative-path dist directory through the github-pages environment. GitHub supplies temporary workflow credentials. No personal token is needed. Verify the gallery and a deep link on the public site after a release. To roll back, revert the release in a pull request and merge after checks.

For an optional local server using Docker Engine 29, run the following commands, then open http://localhost:8080.

```sh
docker build -t optdemos .
docker run --rm -p 127.0.0.1:8080:80 optdemos
```
