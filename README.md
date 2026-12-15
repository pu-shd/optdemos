# OptDemos

[The Science of Better Decisions](https://pu-shd.github.io/optdemos/) offers interactive demonstrations of optimization research for science and engineering writers. Test assumptions, interpret results and find questions to ask the authors.

- [Where should a rural clinic go?](https://pu-shd.github.io/optdemos/#demo/mro_experiments) Compare a shorter average journey with the longest trip any household would face.
- [What does “162× faster” mean?](https://pu-shd.github.io/optdemos/#demo/fomtools_experiments) Read the benchmark alongside its range and the baseline used for comparison.
- [When should a food bank stop planning?](https://pu-shd.github.io/optdemos/#demo/conformal_mip) Account for time spent searching for a better route as well as time spent on the road.

This independent guide covers public non-forks. Each demonstration includes a comparison, a research summary, modeling limits, an interview question and primary sources. The FOMTools benchmark uses the authors’ measurements. The other scenarios are illustrations with synthetic inputs. Cite the original studies for research findings. See the [source map and refresh policy](docs/upstream.md).

## Local setup

Use Node 24.14.0 with its bundled npm on macOS or Linux. Node 25.2.1 also works. No local secrets, configuration, database or solver licenses are needed. The fonts ship locally with their licenses.

```sh
npm ci
npx playwright install chromium webkit
npm run check
npm run dev
```

On a fresh Ubuntu system use `npx playwright install --with-deps chromium webkit` instead for the browser installation step. Open the URL printed by Vite. Use `npm run format` to rewrite formatting. The check runs Biome lint and formatting checks, TypeScript, Node model tests, the production build and Playwright on desktop Chromium and phone-sized WebKit. Browser tests use port 4173. Stop other Vite preview processes in this checkout before testing because Vite locks the project during preview. The checked-in lockfile pins npm packages.

## Deployment

GitHub Pages uses GitHub Actions as its source. The check job on Ubuntu also builds the Docker image. Only a passing push to main publishes the relative-path dist directory through the github-pages environment. GitHub supplies temporary workflow credentials. No personal token is needed. Verify the gallery and a deep link on the public site after a release. To roll back, revert the release in a pull request and merge after checks.

For an optional local server using Docker Engine 29, run the following commands, then open http://localhost:8080.

```sh
docker build -t optdemos .
docker run --rm -p 127.0.0.1:8080:80 optdemos
```
