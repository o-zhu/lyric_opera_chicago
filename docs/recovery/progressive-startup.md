# Progressive startup checkpoint

Base: `347daf9c871954ae5aeab94acddccd5f6f2ac1d4` (the original recovery branch is unchanged).

## Recorded prior evidence
Run [46537139055](https://github.com/o-zhu/lyric_opera_chicago/actions/runs/46537139055):
the recovery, dependency-link, seating and map checks succeeded. The software
WebGL browser reported a loaded first frame, 2,988 numbered seats, 251 draw
calls and 5,756,501 triangles. The forced click followed by a wait for F104
selection timed out. No browser screenshot was preserved. That is evidence
of a failure in the subsequent interaction check, not evidence that scene
construction failed.

## Changes
- Render the full, unchanged scene in Lightweight mode first; await a WebGL2
  GPU fence and nonzero geometry submission before reporting ready.
- Defer room reflection capture and higher-cost passes; automatically promote
  only a fast, identified non-software desktop renderer. Safe mode suppresses
  the full-room reflection capture, but the three quality options remain.
- Re-render on navigation, scene change, lighting/settings, curtain
  animation and resize; avoid re-rendering a static 5.7-million-triangle scene.
- Release pointer interception as soon as the loading overlay is dismissed,
  and surface context-loss and shader-link failures via existing retry controls.
- Avoid disposing the active neutral environment if the room probe fails.
- New regression workflow checks actual UI clicks, both F seats, orbit/free
  flight, balcony view, all quality modes, mobile layout, local asset failures,
  and screenshots. The Chromium test uses SwiftShader, not an accelerated GPU
  or native Safari. Safe mode is tested; real room-probe and hardware testing
  are separately required.
- No geometry, architectural reference, seating, texture, or vendor files changed.

## Validation and deployment status
The tested runtime commit was `5a125ebc2a15522df477d3606fd93f0772569dfe`.
[Validation run 46552783576](https://github.com/o-zhu/lyric_opera_chicago/actions/runs/46552783576)
completed successfully on December 1, 2026 UTC, both static and browser jobs.
The local extracted source artifact also passed npm run check. All 41 linked
ES modules, 2,988 numbered seats and 18 maps passed. Comparing the recovered
and repaired dist trees, 62 of 66 runtime blobs are identical; only main.js,
rendering.js, startup.js and style.css differ.

Chromium / SwiftShader / 1024x768 / reduced motion / ?safe=1:

| Check | Result |
| --- | --- |
| First-frame GPU completion | Passed, 21,265.6 ms (render/fence, excludes earlier scene construction) |
| Overview geometry | 251 draw calls, 5,756,501 triangles |
| F104 and F103 | Both selected and camera transitions completed |
| Orbit and upper balcony view | Passed |
| Free-flight keyboard movement | Passed; camera position changed |
| Balanced, Cinematic, Lightweight | All selected and rendered |
| 390x844 viewport | Passed |
| Captured page/shader/startup errors | 0 |
| Failed local asset requests | 0 |

[Browser evidence artifact](https://github.com/o-zhu/lyric_opera_chicago/actions/runs/46552783576/artifacts/15442395868)
contains seven real screenshots and report.json. Screenshots of overview, F104,
upper balcony and Cinematic rendering were visually inspected. This confirms
actual scene rendering and interaction, not a physical GPU benchmark or a
surveyed geometry assessment. Safe mode suppresses reflection capture. An
ordinary-URL startup job has been added; see its separate results. Native
Safari, full room-probe capture and automatic promotion on a real GPU remain
untested. The original ChatGPT-hosted deployment has not been republished.
Third-party reference images remain links, not copied files.
