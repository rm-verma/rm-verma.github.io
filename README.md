# rm-verma.github.io

Personal academic site of **Ram Milan Kumar Verma** — Ph.D. research scholar,
Department of Aerospace Engineering, IIT Bombay.

Live at <https://rm-verma.github.io>

## Structure

    index.html          home — hero, about, journey timeline, news, hobbies
    research.html       research threads, methods and tools
    publications.html   journals, conferences, preprints, posters (with filter tabs)
    projects.html       sponsored projects, proofs of concept, photo gallery
    teaching.html       teaching assistantships, workshops, mentoring
    honours.html        awards, schools, service, education
    contact.html        email and profile links
    courses/            one page per course, linked from the cards on teaching.html
    research/           one page per research thread, linked from research.html
    404.html            not-found page
    style.css           all styles, shared by every page
    site.js             mobile menu, scroll reveal, publication tabs
    cv.pdf              current CV
    assets/             images
    .nojekyll           tells GitHub Pages to serve files as-is

No build step — edit the HTML directly, commit and push, and GitHub Pages
redeploys within a minute or two.

## Editing

- Colours and fonts are custom properties on `:root` at the top of `style.css`.
- The navigation bar is repeated in every page; when adding a page, copy the
  `<header>` block and move `aria-current="page"` to the new link.
- The blue "New" announcement bar is at the top of `index.html`.

## Course pages

Each course card on `teaching.html` opens a page in `courses/` (for example
`courses/ae686.html`). Every page has four boxes — About the course, Syllabus,
My role, Resources — each showing a "will be added soon" line. Replace that
`<p class="placeholder">…</p>` line with your own content; an HTML comment just
above it shows a ready-made format for a syllabus list or a resource list. Put
any PDFs (slides, notes) in `assets/courses/` and link them as
`../assets/courses/file.pdf`.

## Research thread pages

Each thread card on `research.html` opens a page in `research/`
(`usv-guidance.html`, `barrier-lyapunov.html`, `input-constraints.html`,
`docking.html`). Equations are rendered with KaTeX: write display equations as
`<div class="eq-block">$$ ... $$</div>` and inline maths as `\( ... \)`. Inside
equations, write `<` `>` `&` as `&lt;` `&gt;` `&amp;`. Boxes that still need
content show a grey "will be added soon" line with a comment above it.

`input-constraints.html` replays the IEEE JOE paper's MATLAB runs with
`research/joe-tracking-anim.js`. The data lives in
`research/data/joe-tracking.json` (exported from the saved workspaces in the
paper's `ws_variables` folder) and is loaded only when the animation scrolls
into view.

## Adding images

| File           | Ratio | Used for                                       |
|----------------|-------|------------------------------------------------|
| `portrait.jpg` | 1:1   | profile photo on the home page (appears automatically) |
| `plate-1.jpg`  | 4:3   | Iron Fish UUV test bed                         |
| `plate-2.jpg`  | 4:3   | USV on trial                                   |
| `plate-3.jpg`  | 4:3   | fully actuated quadrotor                       |
| `plate-4.jpg`  | 4:3   | JetBots in formation                           |

The portrait shows up as soon as `assets/portrait.jpg` exists. For gallery
photos, in `projects.html` replace the placeholder

```html
<div class="ph">…</div>
```

with

```html
<img src="assets/plate-1.jpg" alt="Iron Fish underwater vehicle test bed">
```

## Updating the CV

Replace `cv.pdf` at the repository root. Every link points at it.
