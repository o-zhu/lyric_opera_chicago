# Recovery of the published auditorium (2026-11-30)

The published deployment was captured directly by GitHub Actions, not reconstructed from scratch. The application itself reported version 5.0.0. The initial recovery contained 46 files; the expanded capture included all 18 original material texture maps (64 runtime files, 8,970,166 bytes). The 2,988 numbered seats, generated balcony rail geometry, ornament, and furniture are preserved.

## Failure and repair

The deployed import map provided only `three`. The balcony module requested `three/addons/utils/BufferGeometryUtils.js`, which was not mapped or deployed. This caused module linking to fail before the application's boot function could catch the exception.

The repair vendors the exact Three.js r170 addon (upstream blob `cc3e4ef8ea6f15c52e7cf132b7292632f6dcad10`), uses its local relative path, adds an independent startup guard, and provides a Lightweight retry (`?safe=1`) that bypasses the initial costly room reflection probe and postprocessing. The default balanced startup retains the original reflection pipeline. The code does not change any geometry or seat coordinates. The hosting-injected Cloudflare challenge was removed from the independent deployment's HTML; third-party reference pictures remain linked to their published location rather than being republished in GitHub.

## Run
With Node 20+ (no dependencies required):

```sh
npm start
npm run check
```

Open http://127.0.0.1:4173/ or http://127.0.0.1:4173/?safe=1 for the Lightweight startup.

The capture manifest records original pre-repair hashes, not the hashes of deliberately repaired files. Some original development scripts and historical offline-render evidence are not deployed and could not be recovered. A source recovery does not by itself modify the original ChatGPT Sites deployment. The new branch is the independent runnable source of truth. Verify the GitHub Actions results for test status and browser limitations.
