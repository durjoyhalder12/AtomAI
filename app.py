"""
AtomAI — DPO Explorer (v101 — PythonAnywhere Editorial Edition)
==============================================================
Flask web application for the AtomAI double-perovskite-oxide search engine,
combining the v51/v52 Cloudflare server-side pagination/sorting API and
VocabPulse v67 editorial redesign with PythonAnywhere WSGI optimizations.

Data files expected in data/ (lowercase on Linux/Git; DATA/ also accepted):
    data/dpo_database.parquet   (preferred — fast, low-memory startup)
    data/dpo_database.csv       (fallback if Parquet is absent)
    data/elements.csv
"""

import gc
import math
import mimetypes
import os
import re
from collections import defaultdict
from pathlib import Path

import pandas as pd
from flask import Flask, Response, abort, jsonify, redirect, render_template, request, url_for
from markupsafe import Markup, escape

APP_VERSION = "v101"
GLB_VERSION = "4"

# Ensure 3D .glb models always get the proper glTF binary MIME type
mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("video/mp4", ".mp4")

BASE_DIR = Path(__file__).resolve().parent

app = Flask(
    __name__,
    template_folder=str(BASE_DIR / "templates"),
    static_folder=str(BASE_DIR / "static"),
)

# Accept either "data/" (Git/Linux default) or "DATA/" (Windows fallback)
DATA_DIR = next(
    (d for d in (BASE_DIR / "data", BASE_DIR / "DATA") if d.is_dir()),
    BASE_DIR / "data",
)
DPO_CSV_PATH = DATA_DIR / "dpo_database.csv"
DPO_PARQUET_PATH = DATA_DIR / "dpo_database.parquet"
ELEMENTS_PATH = DATA_DIR / "elements.csv"

# ----------------------------------------------------------------------
# Logging & memory diagnostics (flush=True for PythonAnywhere server logs)
# ----------------------------------------------------------------------

try:
    import resource

    def _peak_mb() -> float:
        return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0
except ImportError:

    def _peak_mb() -> float:
        return -1.0


def _log(msg: str) -> None:
    print(f"[AtomAI {APP_VERSION}] {msg} (peak {_peak_mb():,.0f} MB)", flush=True)


# ----------------------------------------------------------------------
# Load & clean data (runs once when the WSGI worker starts)
# ----------------------------------------------------------------------

_log(f"Loading databases from {DATA_DIR} ...")

if DPO_PARQUET_PATH.exists():
    _log(f"Loading {DPO_PARQUET_PATH.name} (fast Parquet path)...")
    dpo_df = pd.read_parquet(DPO_PARQUET_PATH)
    dpo_df.columns = dpo_df.columns.str.strip()
    _log("Parquet read into memory")
elif DPO_CSV_PATH.exists():
    _log(f"No Parquet file found — parsing {DPO_CSV_PATH.name} directly...")
    dpo_df = pd.read_csv(DPO_CSV_PATH, dtype=str, keep_default_na=False, low_memory=False)
    dpo_df.columns = dpo_df.columns.str.strip()
    for col in dpo_df.columns:
        dpo_df[col] = dpo_df[col].str.strip()
    for col in ("DPO_Type", "A_site_key", "B_site_key", "Material_Status"):
        if col in dpo_df.columns:
            dpo_df[col] = dpo_df[col].astype("category")
    _log("CSV read into memory")
else:
    raise FileNotFoundError(
        f"Neither {DPO_PARQUET_PATH} nor {DPO_CSV_PATH} exists. "
        "Ensure data/dpo_database.parquet is present in your repository."
    )

# Normalize "stable" into a real boolean column
if dpo_df["stable"].dtype != bool:
    dpo_df["stable"] = dpo_df["stable"].astype(str).str.strip().isin(["1", "1.0", "True", "true"])

# Normalize Material_Status categories ONCE at startup
if isinstance(dpo_df["Material_Status"].dtype, pd.CategoricalDtype):
    dpo_df["Material_Status"] = dpo_df["Material_Status"].cat.rename_categories(
        lambda s: str(s).strip()
    )
else:
    dpo_df["Material_Status"] = (
        dpo_df["Material_Status"].astype(str).str.strip().astype("category")
    )

# Ensure numeric columns are compact float32 (reusing Parquet buffers when already numeric)
for _num_col in ("Band_Gap", "tolerance_factor", "mu", "mu_a", "mu_b", "mean_confidence"):
    if _num_col in dpo_df.columns:
        if pd.api.types.is_numeric_dtype(dpo_df[_num_col]):
            dpo_df[_num_col] = dpo_df[_num_col].astype("float32", copy=False)
        else:
            dpo_df[_num_col] = pd.to_numeric(dpo_df[_num_col], errors="coerce").astype("float32")

elements_df = pd.read_csv(
    ELEMENTS_PATH, dtype=str, keep_default_na=False, low_memory=False
)
elements_df.columns = elements_df.columns.str.strip()
for col in elements_df.columns:
    elements_df[col] = elements_df[col].str.strip()
_log("elements.csv read into memory")
_log(f"{len(dpo_df):,} DPO rows, {len(elements_df):,} element rows loaded")

# ----------------------------------------------------------------------
# Build fast O(1) lookup index (runs once at startup)
# Preserves non-interchangeable A/A' and B/B' site pairs while allowing
# unordered pairs within A/A' and within B/B'.
# ----------------------------------------------------------------------


def site_key_tuple(raw: str) -> tuple:
    """Turn 'Bi, Ag' into a sorted tuple ('Ag', 'Bi') so order within a site pair never matters."""
    return tuple(sorted(part.strip() for part in str(raw).split(",") if part.strip()))


_log("Building search index...")

dpo_index = defaultdict(list)
a_site_col = dpo_df.columns.get_loc("A_site_key")
b_site_col = dpo_df.columns.get_loc("B_site_key")
for pos, (a_raw, b_raw) in enumerate(
    zip(dpo_df.iloc[:, a_site_col], dpo_df.iloc[:, b_site_col])
):
    dpo_index[(site_key_tuple(a_raw), site_key_tuple(b_raw))].append(pos)

# Free A_site_key / B_site_key immediately after indexing
dpo_df.drop(columns=["A_site_key", "B_site_key"], inplace=True)

elements_index = elements_df.set_index("Atom_Key").to_dict(orient="index")
element_symbols = sorted(elements_df["Element"].dropna().unique())
element_symbol_set = set(element_symbols)
total_unique_elements = int(elements_df["Element"].nunique())

known_count = int((dpo_df["Material_Status"] == "Known").sum())
predicted_count = int((dpo_df["Material_Status"] == "Predicted").sum())

gc.collect()
_log(f"Index built: {len(dpo_index):,} unique site-key combinations")
_log("Ready")


# ----------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------


def normalize_symbol(raw: str) -> str:
    """'ag' / 'AG' / ' Ag ' -> 'Ag'."""
    return raw.strip().capitalize()


def lookup_atoms(formula_with_os: str) -> list:
    """Split 'Bi3+, Ag1+, Bi5+, Ag3+' into ion dicts pulled from elements.csv."""
    atoms = []
    for atom_key in (p.strip() for p in str(formula_with_os).split(",")):
        if not atom_key:
            continue
        info = elements_index.get(atom_key)
        if info:
            atom = dict(info)
            atom["Atom_Key"] = atom_key
            atoms.append(atom)
    return atoms


def to_number(value, default=None):
    try:
        value = float(value)
    except (TypeError, ValueError):
        return default
    return default if not math.isfinite(value) else value


def format_oxidation_state(raw: str) -> str:
    parts = []
    for token in (p.strip() for p in (raw or "").split(",")):
        if not token:
            continue
        m = re.match(r"^([A-Za-z]+)(\d+)([+\-])$", token)
        if m:
            elem, num, sign = m.groups()
            parts.append(f"{elem}<sup>{num}{sign}</sup>")
        else:
            parts.append(token)
    return " ".join(parts)


def split_dpo_type(raw: str) -> dict:
    raw = (raw or "").strip()
    if ":" in raw:
        label, pattern = raw.split(":", 1)
    else:
        label, pattern = raw, ""
    label = label.strip()
    pattern = pattern.strip().replace("'", "\u2032")
    return {"label": label, "pattern": pattern}


def build_material_dict(row: dict) -> dict:
    dpo_type = split_dpo_type(row["DPO_Type"])
    return {
        "Formula": row["Formula"],
        "DPO_Type": row["DPO_Type"],
        "dpo_type_label": dpo_type["label"],
        "dpo_type_pattern": dpo_type["pattern"],
        "formula_oxidation": row["Formula_with_Oxidation_State"],
        "Band_Gap": to_number(row["Band_Gap"], 0.0),
        "tolerance_factor": to_number(row["tolerance_factor"]),
        "mu": to_number(row["mu"]),
        "mu_a": to_number(row["mu_a"]),
        "mu_b": to_number(row["mu_b"]),
        "stable": bool(row["stable"]),
        "mean_confidence": to_number(row["mean_confidence"]),
        "Material_Status": row["Material_Status"] or "Unknown",
        "atoms": lookup_atoms(row["Formula_with_Oxidation_State"]),
    }


app.jinja_env.filters["oxidation"] = format_oxidation_state


# ----------------------------------------------------------------------
# Presentation helpers
# ----------------------------------------------------------------------


def chem_formula(raw: str) -> Markup:
    safe = str(escape(raw or ""))
    return Markup(re.sub(r"(\d+)", r"<sub>\1</sub>", safe))


def sci_number(value) -> str:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return "\u2014"
    if v != v:
        return "\u2014"
    text = f"{v:.4f}".rstrip("0").rstrip(".")
    return text if text not in ("", "-0") else "0"


def dpo_pattern(raw: str) -> Markup:
    safe = str(escape((raw or "").strip().replace("'", "\u2032")))
    return Markup(re.sub(r"(\d+)", r"<sub>\1</sub>", safe))


app.jinja_env.filters["chem"] = chem_formula
app.jinja_env.filters["dpo_pattern"] = dpo_pattern
app.jinja_env.filters["sci"] = sci_number


# ----------------------------------------------------------------------
# Static PNG assets (direct paths; dual-theme icons swap light/ & dark/)
# ----------------------------------------------------------------------

ICON_SLOTS = {
    "stat_elements": "metrics/elements-supported.png",
    "stat_known": "metrics/previously-known-dpos.png",
    "stat_predicted": "metrics/predicted-dpos.png",
    "stat_accuracy": "metrics/ml-prediction-accuracy.png",
    "flow_predict": "workflow/01-ai-property-prediction.png",
    "flow_database": "workflow/02-curated-materials-database.png",
    "flow_search": "workflow/03-interactive-search-platform.png",
    "flow_discovery": "workflow/04-new-materials-discovery.png",
    "search_formula": "search-modes/search-by-formula.png",
    "search_properties": "search-modes/search-by-properties.png",
    "app_photo": "applications/photocatalyst-materials.png",
    "app_pec": "applications/pec-water-splitting-materials.png",
    "app_solar": "applications/solar-cell-materials.png",
}

STATIC_SLOTS = {
    "du_logo": "DU.png",
    "supervisor_photo": "Supervisor.png",
}


def asset(slot: str, kind: str, alt: str = "") -> Markup:
    icon_rel = ICON_SLOTS.get(slot)
    if icon_rel:
        light_url = url_for("static", filename=f"icons/light/{icon_rel}")
        dark_url = url_for("static", filename=f"icons/dark/{icon_rel}")
        return Markup(
            f'<img class="asset asset--{kind} asset--light" src="{light_url}?v={APP_VERSION}" '
            f'alt="{escape(alt)}">'
            f'<img class="asset asset--{kind} asset--dark" src="{dark_url}?v={APP_VERSION}" '
            f'alt="" aria-hidden="true">'
        )
    static_rel = STATIC_SLOTS.get(slot)
    if static_rel:
        return Markup(
            f'<img class="asset asset--{kind}" src="{url_for("static", filename=static_rel)}?v={APP_VERSION}" '
            f'alt="{escape(alt)}">'
        )
    return Markup(f'<span class="asset asset--{kind} asset--blank" role="presentation"></span>')


app.jinja_env.globals["asset"] = asset


# ----------------------------------------------------------------------
# Editable people / contact details
# ----------------------------------------------------------------------

DEPT = "Department of Electrical and Electronic Engineering, University of Dhaka"
LAB_NAME = "Materials Science Research Laboratory (MSRL)"
SUPERVISOR = {
    "name": "Dr. Imtiaz Ahmed",
    "role": "Principal Investigator",
    "lab": LAB_NAME,
    "affiliation": DEPT,
    "email": "imtiaz@du.ac.bd",
    "phone": "+8801712782833",
}
RESEARCHERS = [
    {
        "name": "Durjoy Halder",
        "role": "Graduate Researcher",
        "lab": LAB_NAME,
        "affiliation": DEPT,
        "email": "durjoyhalder73@gmail.com",
        "phone": "+8801770578521",
        "photo": "Durjoy.png",
    },
    {
        "name": "Usama Bin Sehab",
        "role": "Graduate Researcher",
        "lab": LAB_NAME,
        "affiliation": DEPT,
        "email": "usama.sehab@gmail.com",
        "phone": "+8801568395935",
        "photo": "Usama.png",
    },
]
LAB_URL = "https://sites.google.com/view/m-s-r-l/home?authuser=0"


# ----------------------------------------------------------------------
# Server-side filtering, sorting & pagination (Cloudflare v51/v52 parity)
# ----------------------------------------------------------------------

SORT_COLUMN_MAP = {
    "Formula": "Formula",
    "dpo_type_label": "DPO_Type",
    "Band_Gap": "Band_Gap",
    "tolerance_factor": "tolerance_factor",
    "mu": "mu",
    "stable": "stable",
    "Material_Status": "Material_Status",
    "mean_confidence": "mean_confidence",
}


def query_formula(A: str, Ap: str, B: str, Bp: str):
    """Exact non-interchangeable A/A' and B/B' site lookup."""
    A, Ap, B, Bp = (
        normalize_symbol(A),
        normalize_symbol(Ap),
        normalize_symbol(B),
        normalize_symbol(Bp),
    )
    submitted = {"A": A, "Ap": Ap, "B": B, "Bp": Bp}
    if not all([A, Ap, B, Bp]):
        return (
            None,
            "Please provide all four site elements (A, A\u2032, B, B\u2032).",
            submitted,
            "Missing elements",
            "error",
        )

    unsupported = [sym for sym in dict.fromkeys((A, Ap, B, Bp)) if sym not in element_symbol_set]
    if unsupported:
        title = "Unsupported element" if len(unsupported) == 1 else "Unsupported elements"
        verb = "is" if len(unsupported) == 1 else "are"
        return (
            None,
            f"{', '.join(unsupported)} {verb} not among the {total_unique_elements} supported "
            "cation elements in AtomAI. Click \"See Supported Elements\" to view valid A- and B-site options.",
            submitted,
            title,
            "error",
        )

    a_key = tuple(sorted([A, Ap]))
    b_key = tuple(sorted([B, Bp]))
    positions = dpo_index.get((a_key, b_key))
    if not positions:
        swap_hint = (
            " Note: swapping the A/A\u2032 and B/B\u2032 site pairs matches a compound in the database."
            if dpo_index.get((b_key, a_key))
            else ""
        )
        return (
            None,
            "No valid AA\u2032BB\u2032O\u2086 double perovskite oxide is available for this cation arrangement. "
            "With these elements on the selected A/A\u2032 and B/B\u2032 sites, charge neutrality cannot be "
            "satisfied or the composition is not favorable for the double perovskite geometry "
            "(tolerance and octahedral factors)." + swap_hint,
            submitted,
            "This combination is not structurally feasible",
            "info",
        )
    materials = [build_material_dict(dpo_df.iloc[pos].to_dict()) for pos in positions]
    return materials, None, submitted, None, None


def filter_by_band_gap_paginated(
    min_v: float,
    max_v: float,
    statuses=None,
    page: int = 1,
    page_size: int = 25,
    sort_key: str = "Band_Gap",
    sort_dir: str = "asc",
) -> dict:
    """Server-side paginated & sorted band-gap query.
    Fetches page_size + 1 rows on the requested page to verify has_more while
    only serializing the active page (<= page_size rows) to keep memory and
    response latency low on PythonAnywhere.
    """
    mask = dpo_df["Band_Gap"].notna() & dpo_df["Band_Gap"].between(min_v, max_v)
    if statuses:
        mask &= dpo_df["Material_Status"].isin(statuses)

    total_matches = int(mask.sum())
    total_pages = max(1, math.ceil(total_matches / page_size)) if total_matches else 1
    page = max(1, min(page, total_pages))

    if total_matches == 0:
        return {
            "materials": [],
            "total_matches": 0,
            "total_pages": 1,
            "page": 1,
            "page_size": page_size,
            "has_more": False,
            "shown": 0,
        }

    col = SORT_COLUMN_MAP.get(sort_key, "Band_Gap")
    ascending = sort_dir != "desc"

    matched_idx = dpo_df.index[mask]
    sorted_idx = (
        dpo_df.loc[matched_idx, col]
        .sort_values(ascending=ascending, kind="mergesort", na_position="last")
        .index
    )

    offset = (page - 1) * page_size
    probe_idx = sorted_idx[offset : offset + page_size + 1]
    has_more = len(probe_idx) > page_size
    page_idx = probe_idx[:page_size]

    page_df = dpo_df.loc[page_idx]
    materials = [build_material_dict(row._asdict()) for row in page_df.itertuples(index=False)]

    return {
        "materials": materials,
        "total_matches": total_matches,
        "total_pages": total_pages,
        "page": page,
        "page_size": page_size,
        "has_more": has_more,
        "shown": len(materials),
    }


# ----------------------------------------------------------------------
# Shared template context & Routes (v58 multi-page architecture)
# ----------------------------------------------------------------------



# Published PDF documents hosted externally to stay well within PythonAnywhere's quota,
# surfaced strictly through AtomAI's native viewer and clean /documents/<slug> URLs.
PUBLISHED_DOCUMENTS = [
    {
        "slug": "product-brochure",
        "title": "Product Brochure",
        "short_title": "AtomAI Product Brochure",
        "category": "Platform Overview",
        "filename": "AtomAI_Product_Brochure.pdf",
        "meta_label": "Official PDF · Platform Overview",
        "sub_label": "Official PDF · Platform Overview",
        "summary": "Official AtomAI overview introducing the platform, AI-driven materials discovery workflow, and double perovskite oxide screening capabilities.",
        "detail": (
            "Official AtomAI product brochure presenting the platform vision, "
            "AI-driven materials discovery workflow, interactive double perovskite oxide "
            "screening capabilities, and target energy and environmental applications."
        ),
        "highlights": [
            "Complete visual introduction to the AtomAI discovery platform",
            "Overview of the ML-guided screening workflow and research mission",
            "Prepared for collaborators, academic showcases, and industry partners",
        ],
        "drive_id": "1H5SvQLAInbvw4t0vF5JwLWmTFl7SeIzp",
        "drive_url": "https://drive.google.com/file/d/1H5SvQLAInbvw4t0vF5JwLWmTFl7SeIzp/view?usp=drive_link",
        "preview_url": "https://drive.google.com/file/d/1H5SvQLAInbvw4t0vF5JwLWmTFl7SeIzp/preview",
        "download_url": "https://drive.google.com/uc?export=download&id=1H5SvQLAInbvw4t0vF5JwLWmTFl7SeIzp",
        "icon": "brochure",
    },
    {
        "slug": "product-specification",
        "title": "Product Specification Sheet",
        "short_title": "AtomAI Product Specification",
        "category": "Technical Sheet",
        "filename": "AtomAI_Product_Specification.pdf",
        "meta_label": "2 Pages · CES 2027 Edition",
        "sub_label": "2 Pages · CES 2027 Edition · PDF",
        "summary": "Concise 2-page technical specification covering model architecture, dataset scale, test metrics, and experimental Sr₂NiWO₆ validation.",
        "detail": (
            "Two-page technical specification sheet (Bangladesh Innovates at CES 2027 edition) "
            "detailing AtomAI's web-based architecture, 533,876-composition DPO dataset, "
            "XGBoost performance metrics, and experimental validation of Sr₂NiWO₆."
        ),
        "highlights": [
            "Full system specifications: 67 elements, 34 descriptors, and XGBoost pipeline",
            "Benchmark metrics: 88% stability, 89% band-gap class, R² = 0.84 regression",
            "Sr₂NiWO₆ validation comparing ML prediction, DFT, XRD, and UV-Vis results",
        ],
        "drive_id": "1jXrKLkbOpHNgUTMo3bdySQNJlUQBBq_V",
        "drive_url": "https://drive.google.com/file/d/1jXrKLkbOpHNgUTMo3bdySQNJlUQBBq_V/view?usp=drive_link",
        "preview_url": "https://drive.google.com/file/d/1jXrKLkbOpHNgUTMo3bdySQNJlUQBBq_V/preview",
        "download_url": "https://drive.google.com/uc?export=download&id=1jXrKLkbOpHNgUTMo3bdySQNJlUQBBq_V",
        "icon": "spec",
    },
]
PUBLISHED_DOCUMENTS_BY_SLUG = {doc["slug"]: doc for doc in PUBLISHED_DOCUMENTS}


@app.context_processor
def inject_globals():
    return {
        "total_materials": f"{len(dpo_df):,}",
        "total_elements": f"{total_unique_elements:,}",
        "total_elements_raw": total_unique_elements,
        "total_known": known_count,
        "total_predicted": predicted_count,
        "supervisor": SUPERVISOR,
        "researchers": RESEARCHERS,
        "lab_url": LAB_URL,
        "published_documents": PUBLISHED_DOCUMENTS,
        "app_version": APP_VERSION,
        "glb_version": GLB_VERSION,
    }


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify(
        {
            "status": "ok",
            "version": APP_VERSION,
            "glb_version": GLB_VERSION,
            "total_materials": len(dpo_df),
            "total_known": known_count,
            "total_predicted": predicted_count,
            "total_elements": total_unique_elements,
            "data_dir": DATA_DIR.name,
        }
    )


@app.route("/api/formula-search", methods=["POST"])
def formula_search_api():
    data = request.get_json(silent=True) or request.form
    materials, message, submitted, message_title, notice_type = query_formula(
        data.get("A", ""),
        data.get("Ap", ""),
        data.get("B", ""),
        data.get("Bp", ""),
    )
    if message:
        status_code = 400 if notice_type == "error" else 200
        return (
            jsonify(
                {
                    "materials": [],
                    "total_matches": 0,
                    "title": message_title,
                    "message": message,
                    "notice_type": notice_type,
                    "submitted": submitted,
                }
            ),
            status_code,
        )
    return jsonify(
        {
            "materials": materials,
            "total_matches": len(materials),
            "message": None,
            "submitted": submitted,
        }
    )


@app.route("/", methods=["GET", "POST"])
def home():
    if request.method == "POST":
        materials, message, submitted, message_title, notice_type = query_formula(
            request.form.get("A", ""),
            request.form.get("Ap", ""),
            request.form.get("B", ""),
            request.form.get("Bp", ""),
        )
        return render_template(
            "formula.html",
            active_nav="compositions",
            page_title="Search by Formula — AtomAI",
            elements=element_symbols,
            materials=materials,
            message=message,
            message_title=message_title,
            notice_type=notice_type,
            submitted=submitted,
        )
    return render_template(
        "index.html",
        active_nav="top",
        is_home=True,
        page_title="AtomAI — AI-Driven Materials Discovery Platform",
    )


@app.route("/compositions", methods=["GET"])
def compositions_gateway():
    return redirect(url_for("home") + "#compositions")


@app.route("/compositions/formula", methods=["GET", "POST"])
def compositions_formula():
    materials = None
    message = None
    message_title = None
    notice_type = None
    submitted = {}

    if request.method == "POST":
        materials, message, submitted, message_title, notice_type = query_formula(
            request.form.get("A", ""),
            request.form.get("Ap", ""),
            request.form.get("B", ""),
            request.form.get("Bp", ""),
        )
    elif any(request.args.get(k) for k in ("A", "Ap", "B", "Bp")):
        materials, message, submitted, message_title, notice_type = query_formula(
            request.args.get("A", ""),
            request.args.get("Ap", ""),
            request.args.get("B", ""),
            request.args.get("Bp", ""),
        )

    return render_template(
        "formula.html",
        active_nav="compositions",
        page_title="Search by Formula — AtomAI",
        elements=element_symbols,
        materials=materials,
        message=message,
        message_title=message_title,
        notice_type=notice_type,
        submitted=submitted,
    )


@app.route("/compositions/properties", methods=["GET"])
def compositions_properties():
    raw_app = request.args.get("app", "").strip()
    preset_app = "Photocatalyst"
    if raw_app and raw_app != "Photocatalyst":
        preset_min = ""
        preset_max = ""
    else:
        preset_min = request.args.get("min", "").strip()
        preset_max = request.args.get("max", "").strip()
    return render_template(
        "properties.html",
        active_nav="compositions",
        page_title="Search by Properties — AtomAI",
        preset_app=preset_app,
        preset_min=preset_min,
        preset_max=preset_max,
    )


@app.route("/discovery", methods=["GET"])
def discovery_page():
    return render_template(
        "discovery.html",
        active_nav="discovery",
        page_title="Discovery Workflow — AtomAI",
    )


@app.route("/applications", methods=["GET"])
def applications_page():
    return render_template(
        "applications.html",
        active_nav="applications",
        page_title="Applications — AtomAI",
    )


@app.route("/vision", methods=["GET"])
def vision_page():
    return render_template(
        "vision.html",
        active_nav="vision",
        page_title="Vision & Roadmap — AtomAI",
    )



@app.route("/static/AtomAI.mp4", methods=["GET", "HEAD"])
def serve_hero_video():
    """Serve AtomAI.mp4 with RFC 9110 HTTP 206 byte-range support for instant seeking."""
    video_path = BASE_DIR / "static" / "AtomAI.mp4"
    if not video_path.is_file():
        abort(404)

    st = video_path.stat()
    file_size = st.st_size
    etag = f'"{st.st_mtime_ns:x}-{file_size:x}"'
    range_header = request.headers.get("Range")
    chunk_size = 262144        # 256 KB read chunks (low RAM)
    max_open_range = 2097152   # 2 MiB cap for open-ended Range: bytes=start-

    def stream_slice(start_pos: int, total_bytes: int):
        with open(video_path, "rb") as fh:
            fh.seek(start_pos)
            remaining = total_bytes
            while remaining > 0:
                buf = fh.read(min(chunk_size, remaining))
                if not buf:
                    break
                remaining -= len(buf)
                yield buf

    base_headers = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=86400, no-transform",
        "ETag": etag,
    }

    if range_header:
        m = re.match(r"bytes=(\d*)-(\d*)", range_header.strip())
        if not m or (m.group(1) == "" and m.group(2) == ""):
            return Response(
                b"",
                status=416,
                headers={"Content-Range": f"bytes */{file_size}", "Accept-Ranges": "bytes"},
            )
        if m.group(1) == "":
            suffix_len = int(m.group(2))
            if suffix_len <= 0:
                return Response(
                    b"",
                    status=416,
                    headers={"Content-Range": f"bytes */{file_size}", "Accept-Ranges": "bytes"},
                )
            start = max(0, file_size - suffix_len)
            end = file_size - 1
        else:
            start = int(m.group(1))
            if m.group(2) != "":
                end = int(m.group(2))
            else:
                end = min(start + max_open_range - 1, file_size - 1)
            if start >= file_size or end < start:
                return Response(
                    b"",
                    status=416,
                    headers={"Content-Range": f"bytes */{file_size}", "Accept-Ranges": "bytes"},
                )
            end = min(end, file_size - 1)

        length = end - start + 1
        headers = {
            **base_headers,
            "Content-Range": f"bytes {start}-{end}/{file_size}",
            "Content-Length": str(length),
        }
        if request.method == "HEAD":
            return Response(b"", status=206, mimetype="video/mp4", headers=headers)
        return Response(
            stream_slice(start, length),
            status=206,
            mimetype="video/mp4",
            headers=headers,
            direct_passthrough=True,
        )

    headers = {**base_headers, "Content-Length": str(file_size)}
    if request.method == "HEAD":
        return Response(b"", status=200, mimetype="video/mp4", headers=headers)
    return Response(
        stream_slice(0, file_size),
        status=200,
        mimetype="video/mp4",
        headers=headers,
        direct_passthrough=True,
    )


@app.route("/documents", methods=["GET"])
def documents_page():
    return render_template(
        "documents.html",
        active_nav="documents",
        page_title="All Necessary Documents — AtomAI",
    )


@app.route("/documents/<slug>", methods=["GET"])
def document_viewer(slug):
    doc = PUBLISHED_DOCUMENTS_BY_SLUG.get(slug)
    if not doc:
        abort(404)
    return render_template(
        "document_viewer.html",
        active_nav="documents",
        page_title=f"{doc['title']} — AtomAI",
        doc=doc,
    )


@app.route("/documents/<slug>/download", methods=["GET"])
def document_download(slug):
    doc = PUBLISHED_DOCUMENTS_BY_SLUG.get(slug)
    if not doc:
        abort(404)
    return redirect(doc["download_url"], code=302)


@app.route("/team", methods=["GET"])
def team_page():
    return render_template(
        "team.html",
        active_nav="team",
        page_title="Research Team & Laboratory — AtomAI",
    )


@app.route("/api/band-gap-search", methods=["POST"])
def band_gap_search():
    data = request.get_json(silent=True) or request.form
    min_v = to_number(data.get("min"))
    max_v = to_number(data.get("max"))

    statuses = data.get("statuses") or []
    if isinstance(statuses, str):
        statuses = [s.strip() for s in statuses.split(",") if s.strip()]
    valid_statuses = {"Known", "Predicted"}
    statuses = [s for s in statuses if s in valid_statuses]

    application = "Photocatalyst"

    try:
        page = max(1, int(data.get("page", 1)))
    except (TypeError, ValueError):
        page = 1

    try:
        page_size = max(1, min(100, int(data.get("pageSize", data.get("page_size", 25)))))
    except (TypeError, ValueError):
        page_size = 25

    sort_key = str(data.get("sortKey", "Band_Gap"))
    if sort_key not in SORT_COLUMN_MAP:
        sort_key = "Band_Gap"
    sort_dir = "desc" if str(data.get("sortDir", "asc")).lower() == "desc" else "asc"

    if min_v is None or max_v is None:
        return jsonify({
            "title": "Missing band gap values",
            "error": "Please provide both a valid minimum and maximum band gap (eV).",
        }), 400
    if min_v < 0 or max_v < 0:
        return jsonify({
            "title": "Invalid band gap range",
            "error": "Band gap values cannot be negative. Enter values of 0 eV or greater.",
        }), 400
    if min_v > max_v:
        return jsonify({
            "title": "Invalid band gap range",
            "error": "The minimum band gap cannot be greater than the maximum band gap. Adjust the range and try again.",
        }), 400

    result = filter_by_band_gap_paginated(
        min_v,
        max_v,
        statuses=statuses,
        page=page,
        page_size=page_size,
        sort_key=sort_key,
        sort_dir=sort_dir,
    )
    result.update(
        {
            "min": min_v,
            "max": max_v,
            "statuses": statuses,
            "application": application,
            "sortKey": sort_key,
            "sortDir": sort_dir,
        }
    )
    return jsonify(result)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug_mode = os.environ.get("FLASK_DEBUG", "1") == "1"
    app.run(host="0.0.0.0", port=port, debug=debug_mode, threaded=True)
