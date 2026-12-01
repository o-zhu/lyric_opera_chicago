# Floor-finish reconstruction (5.3.0)

Reported symptom: fragmented floor patches and flickering/discontinuous chair mounting plates in a downward close-up. In 5.2.0 the gallery painted-concrete overlays were at seat y + 0.012 m, exactly coincident with the tops of 12 mm mounting plates. Adjacent overlay strips could also cover the same surface. Main floor plates were horizontal above a varying rake and could intersect the finish. The screenshot cannot isolate every contribution from shadow filtering.

Changes:
- Replace all three sets of under-chair overlay meshes with continuous, metre-mapped material atlases on the original main rake and 36 original gallery treads. A single union of row-block regions provides concrete beneath seating and carpet in the aisles. Both diffuse and attenuated normal textures use the existing local material sources; finish appearance is approximate.
- Keep structural soffits and risers as shadow casters; the finished deck faces receive rather than cast shadows, avoiding redundant floor self-shadowing.
- Separate mounting plates from upright chair standards; mount plates with a shallow embed and local rake-adjusted shear. Keep all numbered seat anchors, chair widths, aisle rail positions, and seat-level views. Use the same treatment for decorative aisle-standard feet.
- Give box flooring and gallery intermediate stair carpet metre-appropriate texture scales; fit the two selected-seat rings to the rake.
- Browser startup now reports floor diagnostics and tests assert 37 atlas-covered deck surfaces and zero legacy overlays.

No new external assets or dependencies. Native Safari visual inspection of the close-up remains necessary.
