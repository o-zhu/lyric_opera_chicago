# Recovering the deployed Lyric Opera Explorer

This directory contains a recovery utility, **not** the original application. The initial repository commit contains only the project's README. The original authoring workspace was `workspace/sites/lyric-opera-explorer` in a separate Work conversation; its full contents and unpublished changes were not available to the recovery session.

## Capture the existing published runtime

1. Open the original Lyric Opera Explorer website in an authenticated browser. It is fine if the application is stuck on its loading overlay, provided the website itself can be opened.
2. Open [capture-deployed-site.js](capture-deployed-site.js) as raw text, review and copy the entire script.
3. In the **Explorer website's** developer console (not GitHub's), paste and execute the script. In Safari, enable web developer features under Settings → Advanced if necessary, then press Option–Command–C. In Chromium browsers, use the Console tab in Developer Tools.
4. Save the automatically downloaded `lyric-opera-recovered-dist.zip`. It contains recovered deployed files under `dist/` and `recovery-manifest.json`, which enumerates bytes, SHA-256 hashes where supported, and unsuccessful fetches.

The script uses authenticated same-origin requests. It does not retrieve cookies, send data to external domains, or push files to GitHub. It follows the browser import map, local module dependencies, literal asset references, JSON asset references, and observed resource requests, and also seeds known project filenames. Missing dynamically constructed paths may not be detected. A failed fetch is recorded rather than silently replaced with a login or fallback HTML page. It limits capture to 2,000 paths and 300 MiB of successfully retained assets.

## Validate before publication

- Inspect the manifest and resolve missing module dependencies before serving the captured tree.
- Serve `dist/` via HTTP (for example, `python3 -m http.server 4173 --directory dist`) and open the local URL. Do not open the HTML via a file URL.
- Verify the browser console/network log, WebGL 2 initialization, first rendered frame, seat picking, F103/F104 views and both balcony aisle clearances. Test loading on a real accelerated browser, including failure/retry behavior. Do not treat a hidden loading overlay alone as evidence of a successful render.
- Recover the original development tests, source provenance, and offline QA reports separately if possible. These files were not normally deployed.
- The destination repository is public. Check the permissions and attribution of photographs, drawings, charts, and other third-party reference material before committing them; private recovery is not permission to republish copyrighted material. Inspect the capture for private configuration before uploading. Do not commit generated archives or secrets.

The ZIP can preserve the published version, but cannot recover unpublished fixes, Git history, non-deployed tools, or inaccessible assets. No end-to-end authenticated browser capture has yet been verified in the recovery session.
