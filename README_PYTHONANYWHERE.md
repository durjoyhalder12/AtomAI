# AtomAI — v66 (PythonAnywhere Editorial Edition)

## Changes Included (v65 -> v66)
- **Distinct Color Identity for Every Section (`/` & Detail Pages):** Replaced repeated indigo accents with five clearly separated hue families (Light / Dark mode), applied consistently to each section card's top stripe, subtle tinted border frame, solid 50x50 icon tile, uppercase kicker, filled expand button, page-transition accent, and corresponding detail page:
  1. **Find Compositions** — **Cobalt Blue** (`#2b5cd4` / `#6c96f0`)
  2. **Discovery** — **Royal Violet** (`#7438c9` / `#ab82f7`)
  3. **Applications** — **Emerald Teal** (`#0f7b6c` / `#46c6b1`)
  4. **Vision** — **Warm Amber** (`#b8530d` / `#f09a4e`) *(2026 Completed milestone retains soft green `--ok`)*
  5. **Team** — **Crimson Plum** (`#a8325f` / `#e478a2`)
- **Compact Title-Only Vision Cards (`/`):** Removed the explaining `<p>` paragraphs from the four milestone cards (`2026`, `2029`, `2032`, `2036`) on the Home page, keeping only the year (plus the green `COMPLETED` badge on `2026`) and the box title in a balanced static layout. Full milestone descriptions remain on `/vision`.
- **Widescreen (`16:9`) *Our MSRL Lab* Gallery Box (`/team` only):** Added `.gallery-group--wide` to switch both frames in the **Our MSRL Lab** box on `/team` to `aspect-ratio: 16 / 9`:
  - `gallery_7.jpg` (native `1600x900`) displays full-width with zero cropping.
  - `gallery_8.jpg` (`1400x1050`) crops vertically to match using `object-position: center 80%`, trimming excess upper brick wall rather than cutting into the standing team members.
  - **AtomAI at BEAR Summit 2026** (`/team`) and the Home overview (`/`) 4-in-a-row gallery remain at `4 / 3`.
- **Updated *Our MSRL Lab* Captions (`/team` & `/` Lightbox):**
  - `gallery_7.jpg`: `Full MSRL research group gathering with Dr. Imtiaz Ahmed.`
  - `gallery_8.jpg`: `Part of MSRL team with Dr. Imtiaz Ahmed.`
- **Version & Cleanup:** Bumped `APP_VERSION` to `"v66"`; kept `wsgi.py` intact; excluded `__pycache__/`.
