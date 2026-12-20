# AtomAI — v61 (PythonAnywhere Editorial Edition)

## Changes Included (v60 -> v61)
- **Loading State Before Results (`/compositions/formula`, `/compositions/properties`):** Added a centered animated spinner card (*"Searching compounds…"* / *"Filtering compounds…"*) before revealing search results, with a smooth ~500 ms minimum display duration to prevent flicker on fast queries, subtle result fade-in, disabled submit button while loading, and `prefers-reduced-motion` support.
- **In-Box `A-SITE PAIR` & `B-SITE PAIR` Labels (`/compositions/formula`):** Replaced `<fieldset>`/`<legend>` border notches with centered in-box titles so each site-pair box keeps a continuous, unbroken top border.
- **Restored `wsgi.py`:** Restored the complete WSGI configuration file (fixing the 0-byte file in `v60`).
- **Reordered Applications (`/`, `/applications`):** Ordered consistently as **Photocatalysts** → **PEC Water Splitting Materials** → **Solar Cell Materials** on both the Home preview and `/applications` detail page (with alternating visual layout and updated dividers).
- **Research Team & Laboratory Alignment (`/team`):** Removed the `82ch` width cap on `.section-outer-lede` so justified intro copy sits flush with the card edges; disabled automatic hyphenation (`hyphens: none;`); vertically centered circular portraits inside `.person` and `.person--lead`.
- **Distinct Boxed Gallery Sections (`/` & `/team`):** Wrapped **AtomAI at BEAR Summit**, **Dhaka University**, and **MSRL Lab** in individual bordered, tinted sub-boxes with header dividers and equal-height side-by-side alignment.
- **Organized Lab Header & Larger Logos (`/`):** Removed the `Visit Our Lab` button from the Home Team preview card, enlarged both the **MSRL** and **DU** logos, and organized the **Lab**, **Department**, and **University** into a clean, hierarchical stack.
- **Version & Cleanup:** Bumped `APP_VERSION` to `"v61"`; excluded `__pycache__/`.
