# Shadow Geometry — Interactive Spec

## Mathematical foundation

Every vertex in this project lives in **4D space** and is projected down into
3D (and ultimately 2D screen pixels) via a perspective divide on the fourth
coordinate w.

**Golden ratio:**
```
φ = (1 + √5) / 2  ≈ 1.618
```

**4D → 3D projection** (implemented in `tesseract.js`):
```
w′ = z·sin θ + w·cos θ       rotate the 4th axis into view
z′ = z·cos θ − w·sin θ
scale = focal / (focal − w′)  perspective divide on w
output = (x·scale, y·scale, z′·scale)
```
`focal = 2.5`. The slider on the 4D tab controls θ.

The visible and hidden layers are separated along the w-axis — they are not
simply two copies offset in 3D; the offset lives in the dimension the 3D
camera cannot point to directly:

| System    | Visible layer w | Hidden layer w |
|-----------|-----------------|----------------|
| Greater   | +1/φ            | −1/φ           |
| Multiverse| +1              | −1             |

The 3D views (3D tab, Stereo tab) hold θ fixed; the 4D tab lets the user
rotate θ and watch the visible/hidden layers interchange.

## World toggle (header)

A segmented two-button toggle in the page header switches between the two
geometry systems:

- **Greater · 6-point** — icosahedron / hexagonal system (14 nodes)
- **Multiverse · 4-point** — cube / dual-tetrahedra system (8 nodes)

The active button is highlighted (blue tint for Greater, amber for
Multiverse). Switching worlds swaps the view-mode tab row to the tabs for
that world and restores the last-used view within it. Each button carries
`aria-pressed` for accessibility.

## Data models (`geometry.js`)

### Greater — 14 nodes

| id      | family    | layer   | pair id |
|---------|-----------|---------|---------|
| a       | primal    | visible | aPrime  |
| b       | primal    | visible | bPrime  |
| c       | primal    | visible | cPrime  |
| d       | derived   | visible | dPrime  |
| e       | derived   | visible | ePrime  |
| f       | derived   | visible | fPrime  |
| g       | synthesis | visible | gPrime  |
| aPrime  | primal    | hidden  | a       |
| bPrime  | primal    | hidden  | b       |
| cPrime  | primal    | hidden  | c       |
| dPrime  | derived   | hidden  | d       |
| ePrime  | derived   | hidden  | e       |
| fPrime  | derived   | hidden  | f       |
| gPrime  | synthesis | hidden  | g       |

Relationships: `d = a+b`, `e = b+c`, `f = c+a`, `g = a+b+c` (primes mirror each).

3D positions: the 12 outer nodes sit at the vertices of a regular icosahedron
using golden-ratio coordinates (e.g. `[0, 1, φ]`, `[1, φ, 0]`, `[φ, 0, 1]`
and their sign variants). g/g′ sit near the centroid, offset slightly along
the main axis. The 4D w-values place visible nodes at `w = +1/φ` and hidden
nodes at `w = −1/φ`.

#### Edge groups (Greater)

- `hexRing` (6): a-d, d-b, b-e, e-c, c-f, f-a
- `triangles` (6): a-b, b-c, c-a, d-e, e-f, f-d
- `hexRingHidden` / `trianglesHidden` (12): same groups, primed ids
- `dualityAxes` (7): a-aPrime, b-bPrime, c-cPrime, d-dPrime, e-ePrime,
  f-fPrime, g-gPrime
- `synthesis` (6): g-a, g-b, g-c, gPrime-aPrime, gPrime-bPrime, gPrime-cPrime
- `icosahedronExtra`: all remaining icosahedron edges not covered above

### Multiverse — 8 nodes

Four element pairs forming a cube, with two inscribed tetrahedra (one
visible, one hidden):

| id      | layer   | pair id  |
|---------|---------|----------|
| b       | visible | bPrime   |
| c       | visible | cPrime   |
| d       | visible | dPrime   |
| f       | visible | fPrime   |
| bPrime  | hidden  | b        |
| cPrime  | hidden  | c        |
| dPrime  | hidden  | d        |
| fPrime  | hidden  | f        |

3D positions: cube vertices at `(±1, ±1, ±1)` with even sign-product for
visible nodes and odd for hidden nodes. The 4D w-values place visible at
`w = +1` and hidden at `w = −1`.

## View tabs

Both worlds expose **2D · 3D · Stereo · 4D** and **Helix**. The Greater world
adds **Fields** and **Forces** (see below).

**2D** — Orthographic flat projection with a live shadow canvas. The shadow
redraws as the user orbits, showing that the "laws" a 2D observer infers
depend on viewing angle. A bookmarking system saves named camera angles.

**3D** — ArcballControls three.js scene: free rotation with no fixed up axis, so any orientation (roll included) can be reached and saved. Primal/derived/synthesis edges
colour-coded. The stage stepper (Prev/Next) within the Greater 3D view
animates through three narrative stages:
1. Flat hexagon (a–f, hexRing + triangles edges)
2. Hidden layer revealed (primed twins + dualityAxes)
3. Full icosahedron (all edges + g/g′)

**Stereo** — Cross-eyed stereoscopic pair. Camera separation and image
spacing are adjustable. Bookmarks are shared with the 3D view.

**4D** — The shape rotates through the fourth dimension via a θ slider or
auto-rotate. As θ increases the visible and hidden layers swap, making the
4D structure legible to a 3D viewer for the first time.

## Fields (1.1.0, Greater only)

A **Fields** tab after 4D in the Greater world reads the icosahedron's
coordinates as three fields. Every vertex is an ordering of `(0, ±1, ±φ)`, so
each x/y/z axis is a field (`fieldX`, `fieldY`, `fieldZ`; placeholder names,
editable in the tab and stored with the other labels):

| Value | Role | Meaning for a character |
|-------|------|-------------------------|
| φ | dominant | the field they are aligned to |
| 1 | felt | the field they begin to sense as adepts |
| 0 | blind | the field only mastery reveals |

- Each field leads exactly four vertices, the corners of one golden rectangle.
- The felt field depends only on the dominant one, in a fixed cycle:
  X → Z → Y → X. The blind field is the axis perpendicular to the vertex's
  own rectangle.
- **Lines are branches, not fields.** A vertex's five icosahedron edges split
  by the dominant field of the neighbour they reach: 1 kin, 2 felt, 2 blind.
- **Mastery tiers** open branches: Aligned = kin (1), Adept = + felt (3),
  Master = + blind (5).
- The **opposite** vertex (antipode) shares the dominant field and is three
  branches away. Of its ten shortest routes, exactly four cross both other
  fields, one leaving along each felt or blind branch; the Master tier draws
  them.
- The Multiverse cube's corners are `(±1, ±1, ±1)`: all three fields equal
  (1 : 1 : 1), presented as the balanced form mastery sees.
- **w** is the same magnitude (±1/φ) on every vertex, so no one is aligned to
  it and no one feels it. It is reserved for future use.

Data (`geometry.js`): `fieldIds`, `fieldColors`, `fieldProfiles`,
`feltFieldOf`, `fieldMembers`, `fieldBranches`, `masteryTiers`,
`tierBranchKinds`, `fieldOpposites`, `oppositeRoutes`. Viewer and panel text:
`fields.js`.

## Constituent forces (1.2.0, Greater only)

The next level down. Some points are made of smaller **forces**, bound so
tightly that in the normal world they read as one point. It is now known that
they can be separated. Points whose forces are not known stay single points.

| Element | Forces | Separated form | Echo |
|---------|--------|----------------|------|
| Trimbium (e) | 6 | hexagon | the Greater ring, one level down |
| Shadow (f) | 4 | tetrahedron | half of the Multiverse cube |
| Aether (d) | 2 | bound pair | a duality axis |
| Flux, Quantum, Sub-Quantum | ? | single point | unknown |

Primes share their partner's structure (`ePrime` has 6, and so on). Force
colors fan out ±16° around the parent's hue, so prime forces stay
complementary to their twins.

The **Forces** tab (after Fields) shows one element at a time, or every element
in place on the solid ("Show on the whole solid"). A **Bound ↔ Separated**
slider, or the Separate/Bind button, drives one separation value from 0 to 1:

- 0 to 0.6: the forces spread out from the parent's position, and the bound
  point fades.
- Binding lines run from the center to each force, then break between 0.6 and 0.85.
- 0.45 to 1: the form's outline grows in, edge by edge.

Trimbium's forces ship with official names, clockwise from the top of the
hexagon: Bolt, Lunar, Solar, Fragment, Planetar, Enigma. Trimbium′'s forces
take their twin's name with a prime mark (Bolt'). Forces without a shipped name
default to the parent's name plus a number ("Aether 1"). Defaults follow a
renamed parent or twin. Renamed forces are stored and exported like other
labels; unrenamed ones are not exported.

Data (`geometry.js`): `forceShapes`, `constituents`, `forceIds`,
`forceParentOf`, `forceColors`, `forceLayout(parent, separation, radius)`.
Viewer and panel text: `forces.js`.

### Open questions

- **Relationships between forces.** The edges only outline each form. Whether
  forces have relationships of their own, like the ring and triangles, is
  undecided.
- **Counts and the sums.** Derived points are sums of primals: `d = a+b`
  (Aether 2), `e = b+c` (Trimbium 6), `f = c+a` (Shadow 4). If force counts
  were additive, the primals would be Flux 0, Quantum 2, Sub-Quantum 4. Either
  Flux carries no forces of its own, or counts are not additive. Note that
  2 + 4 + 6 = 12, the icosahedron's vertex count.
- **Multiverse.** Aether and Shadow exist in the Multiverse world, so their
  forces could appear there too. Not yet decided.
- **Cost of separation.** Binding energy, or instability once separated, are
  possible but undecided.

## Helix (1.4.0, both worlds)

A **Helix** tab, last in each world's tab row, follows the 2D types through a
helix. The flat figure (the hexagon a–f in the Greater, the square d/b/c/f in
the Multiverse) travels along an axis and turns as it goes, so each type
traces its own strand:

- Each type keeps its distance and angle from the figure's centroid. At the
  start of the axis the slice is exactly the 2D figure, seen from the start.
- In the Greater, the primal and derived triangles become two interleaved
  strands of three.
- **Hidden twins** (toggle) wind a mirror helix with the opposite twist. They
  meet their partner every half turn, where the 2D view saw one point. Rungs
  join each type to its twin along the path.
- The moving slice draws the figure's edges (Greater: ring plus primal and
  derived triangles; Multiverse: the square). Strands are bright behind the
  slice and dim ahead of it.

Controls: Play/Pause, **Speed** (0–4×, one pass in 12 s at 1×), a position
slider that follows playback and can scrub, **Twist** (1–6 turns), Reset
view, and **Look down the axis**, which stands where a 2D observer stands:
the helix collapses to circles and only the figure turning is left.

Pure helpers (`helix.js`): `helixStrands(ids, positions)`,
`helixPoint(strand, progress, turns, hand)`, `HELIX_LENGTH`. Viewer:
`HelixViewer`.

## Labels and persistence (`labels.js`)

14 (or 8) display names loaded from a shipped JSON default, then merged with
localStorage overrides. All rendering code calls `getLabel(id)` — never
hardcodes letter strings. An inline editor lets users rename nodes; exports
serialize to a timestamped JSON download; imports reload from a previously
exported file (with confirmation).

## Tech stack

Static, no-build-step page. Three.js and ArcballControls (wrapped by `controls.js`) loaded from CDN.
Plain ES modules (`<script type="module">`). No bundler, no package.json.

```
index.html     page shell, toggle, tab navs, panel markup
app.js         world/view state machine, three.js scenes, transitions
geometry.js    vertex coordinates (4D), edge groups, projection helpers
tesseract.js   4D viewer — θ rotation, perspective projection to 3D
fields.js      Fields viewer — field coloring, branches by mastery tier
forces.js      Forces viewer — constituent forces, bound to separated
helix.js       Helix viewer — the 2D types travelling and turning along an axis
stereo.js      stereoscopic camera pair utilities
style.css
```
