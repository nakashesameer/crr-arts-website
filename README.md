# CRR Arts — www.crrarts.com

Art portfolio of Chandrakant R Raut. A static site built with [Eleventy](https://www.11ty.dev/)
and deployed to GitHub Pages by GitHub Actions.

## Local development

Requires Node.js 22+ (`brew install node`).

```sh
npm install      # once
npm run dev      # preview at http://localhost:8080, reloads on save
npm run build    # production build into _site/
```

## Project layout

```
src/
├── _data/
│   ├── artworks.json      # the gallery — one entry per painting
│   ├── galleryGroups.json # gallery collections (order, names, each one's featured painting)
│   └── site.json          # site name, URL, navigation
├── _includes/layouts/
│   └── base.njk           # shared <head>, header/nav, footer
├── index.njk              # Gallery
├── about.njk              # About
├── accomplishments.njk    # Accomplishments
├── contact.njk            # Visitor comments (Firebase)
├── css/styles.css
├── js/main.js             # gallery rows, full-screen viewer, mobile nav
├── js/comments.js         # Firestore comments + App Check
├── sw.njk                 # service worker (cache versioned per build)
├── images/                # ORIGINAL full-size images (never edit output)
├── icons/  manifest.json  CNAME
eleventy.config.js         # build config + image shortcodes
firestore.rules            # Firestore security rules (source of truth)
.github/workflows/         # build on PRs, build + deploy on main
```

`_site/` and `node_modules/` are generated — never edit or commit them.

## Adding a painting

1. Copy the original photo into `src/images/` (e.g. `artwork-50.jpg`). Full size is fine;
   the build creates optimized WebP/JPEG versions automatically.
2. Add an entry to `src/_data/artworks.json` in the position it should appear:
   ```json
   {
     "filename": "artwork-50.jpg",
     "title": "Sunset over Sahyadri",
     "medium": "Oil on canvas",
     "year": "2026",
     "orientation": "landscape",
     "category": "nature"
   }
   ```
   `category` picks the gallery collection: an `id` from `src/_data/galleryGroups.json`
   (`deities`, `nature`, `people`, `tribes`, `scientists`, `presidents`, `family`, `masters`). A new collection is one more entry there.
   Within a collection, paintings show in the order of this file. `orientation` is kept for
   reference; tiles keep each painting's own shape. Title, medium and
   year are optional; the title is used as the image's alt text. They show as a
   viewer caption only if `SHOW_CAPTIONS` is turned on in `eleventy.config.js`.

   A painting of a person can also carry a `story` (the scientists do). It adds a short
   label under the tile and a "Known for" panel in the full-screen viewer:
   ```json
   "story": {
     "name": "Wilhelm Röntgen",
     "years": "1845–1923",
     "knownFor": "Discovered X-rays and won the first Nobel Prize in Physics",
     "year": "1895",
     "discovery": "X-rays"
   }
   ```
   Tribes of India and Inspired Works use only a name and an optional subtitle, shown on the
   label's second line, e.g. `"story": { "name": "Konyak women", "subtitle": "Nagaland" }` or
   `{ "name": "Inspired by Vincent van Gogh", "subtitle": "The Starry Night, 1889" }`.
   Every Inspired Works painting must credit the original artist and work.
   Only add a story whose facts are confirmed. For the tribal portraits, follow the artist's
   own label on the back of the canvas, and name people respectfully ("Bhil woman", not "tribal").
3. Preview with `npm run dev`, then open a pull request (below).

To use an image elsewhere on a page: `{% image "file.jpg", "Alt text", "sizes" %}`.

## Image protection

- The build writes the artist's name and copyright into every painting's image files
  (`copyrightExif` in `eleventy.config.js`). A painting used on a page but not listed in
  `artworks.json` must be added to `PAINTINGS_OUTSIDE_GALLERY` there.
- Right-click, drag and long-press saving are blocked on images (`initImageProtection` in
  `main.js`, plus `styles.css`). This only deters casual saving: direct image links,
  screenshots and the originals in this public repo are not protected.

## Making changes

`main` is what's live. Every change goes through a pull request:

1. `git checkout -b my-change`
2. Edit, preview with `npm run dev`
3. Commit, `git push -u origin my-change`, open a PR on GitHub
4. The **Build and deploy** check builds the site on the PR
5. Merge → GitHub Actions builds and deploys to www.crrarts.com in ~2 minutes

## Comments (Firebase)

See [FIREBASE_SETUP.md](FIREBASE_SETUP.md) for Firestore rules, App Check and API key setup.
