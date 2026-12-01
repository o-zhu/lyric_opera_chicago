# Lyric Opera · Inside the House

An interactive, photo- and drawing-informed Three.js reconstruction of Chicago's
Lyric Opera House. Explore the auditorium, choose among 2,988 numbered seats,
compare Row F seats 103 and 104, or follow the architectural tour.

## Recovered runtime (5.2.0)

The full published runtime was recovered on November 30, 2026. The original
recovery checkpoint is preserved at
[`347daf9c871954ae5aeab94acddccd5f6f2ac1d4`](https://github.com/o-zhu/lyric_opera_chicago/commit/347daf9c871954ae5aeab94acddccd5f6f2ac1d4).
The progressive startup changes are at
[`5a125ebc2a15522df477d3606fd93f0772569dfe`](https://github.com/o-zhu/lyric_opera_chicago/commit/5a125ebc2a15522df477d3606fd93f0772569dfe).

The original geometry, local material textures, seat coordinates, balcony
railings and ornaments remain intact. The new startup renders the full scene
in Lightweight mode first, waits for actual GPU completion, and defers the
expensive reflection and postprocessing work. The application reports loading,
shader and context-loss failures and offers recovery controls.

See [the recovery record](docs/recovery/README.md),
[the original capture manifest](docs/recovery/original-capture-manifest.json),
[the progressive repair record](docs/recovery/progressive-startup.md), and the
[new browser validation workflow](https://github.com/o-zhu/lyric_opera_chicago/actions/runs/46552783576).
The earlier browser test reached scene rendering but failed subsequent seat
interaction; the progressive runtime passed the Chromium SwiftShader safe-mode
browser checks on December 1, 2026 UTC, with all three rendering quality modes,
seat selection, free flight and a mobile viewport. An ordinary-URL startup
check is also included in CI. Native hardware/Safari and full reflection
capture remain unverified. The ChatGPT-hosted site is a separate deployment:
updating GitHub does not republish it.

## Run locally

Node.js 20 or newer; no package installation or build step is required for
the static application or dependency check.

```sh
git clone https://github.com/o-zhu/lyric_opera_chicago.git
cd lyric_opera_chicago
npm run check
npm start
```

Open http://127.0.0.1:4173/ in a WebGL2 browser with hardware acceleration.
Use http://127.0.0.1:4173/?safe=1 to suppress the full-room reflection capture
and automatic quality promotion. Set `PORT=8080 npm start` for another port.
Use HTTP serving, not file://. The development server binds to localhost.

The three quality modes remain selectable in settings. SwiftShader and other
software renderers start in Lightweight; native Safari and a real GPU need
separate testing. The renderer must support Three.js r170's WebGL2 requirements.

## Repository layout

| Path | Contents |
| --- | --- |
| `dist/` | Deployable static HTML, styles and complete application modules. |
| `dist/assets/` | Seating data, architectural source notes, 18 local PBR maps and their provenance. |
| `dist/vendor/` | Pinned Three.js r170 and matching addon modules, with MIT license. |
| `tools/serve.mjs` | Dependency-free local HTTP server. |
| `tools/check-runtime.mjs` | ESM-linking, seat and texture signature checks. |
| `tools/recovery/` | Original capture utilities, repair tools and browser smoke test. |
| `docs/recovery/` | Recovery manifest, limitations and historical architectural documentation. |
| `.github/workflows/` | Original capture and current automated validation. |

`dist/` is the source of the deployable application. Preserve its hierarchy,
relative paths, import map and asset bytes. The original authoring workspace,
some historical development scripts, and historical offline-render outputs
were not present in the published runtime; they have not been recreated.

## Testing and deployment

- `npm run check` / `npm test`: link the browser modules and verify data and
  local texture file signatures without a browser.
- `npm run test:browser`: actual browser interaction and screenshot tests.
  Install `playwright-core@1.51.1` separately (as the workflow does) and set
  `PLAYWRIGHT_CORE` to its module directory and `CHROME_PATH` to Chromium
  or Google Chrome. The CI uses SwiftShader and is not hardware or Safari QA.
- Deploy the complete `dist/` directory as static files, not individual HTML
  or JavaScript snippets. On a managed host, retain the existing site identity
  and hosting configuration. Verify all files are served with the proper MIME
  types, and re-open the deployed URL in an actual WebGL2 browser.
- The historical capture workflow is for forensic recovery only: do not
  rerun it to generate a new release, since the original public site may
  differ from the recovered checkout.

## Architecture and attribution

The auditorium is a constructed, approximate model, not a laser scan or a
guaranteed sightline assessment. The architectural source material,
documented/inferred distinctions and original detailed implementation notes
are preserved in the [historical README](docs/recovery/historical-README.md)
and [runtime architectural notes](dist/assets/architecture-notes.json).
The seat chart is linked in [seating metadata](dist/assets/seating-data.json).
Three.js r170 is distributed under its [MIT license](dist/vendor/THREE-LICENSE.txt).
See [material sources](dist/assets/pbr/sources.json) for texture attribution.
Third-party architectural reference photographs and drawings are linked
rather than copied into this repository; their continued availability and
rights remain with their respective sources.
