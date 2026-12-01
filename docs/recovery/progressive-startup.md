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
This is a candidate pending the new browser workflow. No claim is made that
the original ChatGPT-hosted deployment has changed. The preserved reference
images remain links, not copied files.
