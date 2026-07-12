"""
app/services/outfit_recommender.py
------------------------------------
ML-powered outfit recommendation engine for StyleVault.

The RandomForestClassifier (models/outfit_model.pkl) predicts one of
three outfit-style tiers:
    0 → Light / Casual
    1 → Smart-Casual / Semi-formal
    2 → Formal / Festive

Those tiers are combined with the weather category and user preferences
to produce a full outfit suggestion (top, bottom, shoes, accessory).

Feature encoding (4 features, all label-encoded integers):
    feature_0  weather_category  cold=0, hot=1, mild=2, rainy=3
    feature_1  venue             city=0, indoor=1, outdoor=2, beach=3, ...
    feature_2  occasion          gym=0, college=1, shopping=2, brunch=3,
                                 travel=4, office=5, interview=6,
                                 party=7, date night=8, wedding=9,
                                 festival=10, cocktail night=11, ...
    feature_3  crowd             intimate=0, friends=1, social=2,
                                 family=3, professional=4, festive=5
"""

from __future__ import annotations

import logging
import pickle
import random
from pathlib import Path
from typing import TypedDict

import numpy as np

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Model loading (singleton)
# ---------------------------------------------------------------------------

_MODEL_PATH = Path(__file__).resolve().parent.parent.parent / "models" / "outfit_model.pkl"
_model = None


def _get_model():
    global _model
    if _model is None:
        if not _MODEL_PATH.exists():
            raise FileNotFoundError(
                f"Outfit model not found at {_MODEL_PATH}. "
                "Please place outfit_model.pkl in the backend/models/ directory."
            )
        with open(_MODEL_PATH, "rb") as f:
            _model = pickle.load(f)
        logger.info("Outfit ML model loaded from %s", _MODEL_PATH)
    return _model


# ---------------------------------------------------------------------------
# Feature encoders
# ---------------------------------------------------------------------------

# weather_category → feature_0
WEATHER_ENC: dict[str, int] = {
    "cold": 0,
    "hot": 1,
    "mild": 2,
    "rainy": 3,
}

# venue → feature_1
VENUE_ENC: dict[str, int] = {
    "city": 0,
    "indoor": 1,
    "outdoor": 2,
    "beach": 3,
    "countryside": 4,
    "rooftop": 5,
    "garden": 6,
    "club": 7,
}

# occasion → feature_2
OCCASION_ENC: dict[str, int] = {
    "gym": 0,
    "college": 1,
    "shopping": 2,
    "brunch": 3,
    "travel": 4,
    "office": 5,
    "interview": 6,
    "party": 7,
    "date night": 8,
    "wedding": 9,
    "festival": 10,
    "cocktail night": 11,
    "reception": 12,
    "engagement": 13,
    "anniversary": 14,
    "birthday": 15,
    "farewell": 16,
    "housewarming": 17,
    "mehendi": 18,
    "sangeet": 19,
    "haldi": 20,
    "puja": 21,
    "temple visit": 22,
    "diwali": 23,
    "eid": 24,
    "christmas": 25,
    "new year": 26,
    "beach day": 27,
    "casual": 28,
}

# crowd → feature_3
CROWD_ENC: dict[str, int] = {
    "intimate": 0,
    "friends": 1,
    "social": 2,
    "family": 3,
    "professional": 4,
    "festive": 5,
}

# ML output class → human-readable style tier
CLASS_LABELS: dict[int, str] = {
    0: "Light / Casual",
    1: "Smart-Casual / Semi-formal",
    2: "Formal / Festive",
}


def encode_features(
    weather_category: str,
    venue: str,
    occasion: str,
    crowd: str,
) -> list[int]:
    """Encode user inputs into the 4-feature vector expected by the model."""
    f0 = WEATHER_ENC.get(weather_category.lower(), 2)      # default: mild
    f1 = VENUE_ENC.get(venue.lower(), 0)                   # default: city
    f2 = OCCASION_ENC.get(occasion.lower(), 28)            # default: casual
    f3 = CROWD_ENC.get(crowd.lower(), 2)                   # default: social
    return [f0, f1, f2, f3]


# ---------------------------------------------------------------------------
# Output types
# ---------------------------------------------------------------------------

class OutfitItem(TypedDict):
    category: str
    suggestion: str
    reason: str


class OutfitSuggestion(TypedDict):
    style_tier: str           # raw ML class label
    style_tier_id: int        # 0 / 1 / 2
    confidence: float         # model confidence 0-1
    top_wear: OutfitItem
    bottom_wear: OutfitItem
    footwear: OutfitItem
    accessory: OutfitItem
    outerwear: OutfitItem | None
    style_tip: str
    weather_note: str


# ---------------------------------------------------------------------------
# Outfit catalogue (tier × weather → suggestions)
# ---------------------------------------------------------------------------

# (top, bottom, footwear, accessory, outerwear|None)
_CATALOGUE: dict[int, dict[str, list[tuple]]] = {
    # ── Tier 0: Light / Casual ───────────────────────────────────────────────
    0: {
        "hot": [
            ("Breathable Cotton Crew-Neck Tee", "Relaxed Linen Shorts", "White Canvas Slip-Ons", "Woven Straw Hat", None),
            ("Sleeveless Chambray Shirt", "Lightweight Chino Shorts", "Slide Sandals", "Aviator Sunglasses", None),
            ("Flowy Spaghetti-Strap Top", "Flared Midi Skirt", "Strappy Flat Sandals", "Minimal Gold Bangle", None),
        ],
        "cold": [
            ("Chunky Ribbed Turtleneck Sweater", "Dark Slim-Fit Jeans", "Chelsea Boots", "Plaid Wool Scarf", "Camel Overcoat"),
            ("Fleece-Lined Hoodie", "Thermal Joggers", "High-Top Sneakers", "Beanie Hat", "Puffer Vest"),
            ("Cable-Knit Sweater", "Corduroy Trousers", "Ankle Boots", "Leather Gloves", "Quilted Jacket"),
        ],
        "mild": [
            ("Classic White Button-Down Shirt", "Straight-Cut Blue Jeans", "Clean White Sneakers", "Minimal Gold Hoop Earrings", None),
            ("Oversized Graphic Tee", "Mom Jeans (high-waist)", "Platform Sneakers", "Layered Pendant Necklace", "Denim Jacket"),
            ("Pastel Knit Top", "Midi Wrap Skirt", "Block-Heel Mules", "Structured Mini Bag", None),
        ],
        "rainy": [
            ("Quick-Dry Long-Sleeve Tee", "Waterproof Joggers", "Rubber Rain Boots", "Compact Folding Umbrella", "Lightweight Windbreaker"),
            ("Striped Breton Top", "Dark Skinny Jeans (rolled up)", "Ankle-High Rain Boots", "Waterproof Tote Bag", "Trench Coat"),
        ],
    },

    # ── Tier 1: Smart-Casual / Semi-formal ───────────────────────────────────
    1: {
        "hot": [
            ("Crisp White Linen Shirt", "Slim Beige Chinos", "Tan Loafers", "Leather Watch", None),
            ("Soft Pastel Silk Blouse", "Wide-Leg Linen Trousers", "Pointed Mules", "Pearl Stud Earrings", None),
            ("Linen Co-Ord Set (Button-Down + Shorts)", "— (co-ord)", "Espadrille Wedges", "Rattan Clutch", None),
        ],
        "cold": [
            ("Fitted Turtleneck (Merino Wool)", "Tailored Wool Trousers", "Derby Shoes", "Silver Cufflinks", "Structured Blazer"),
            ("Silk Blouse with Bow-Tie Neck", "Pencil Skirt", "Block-Heel Boots", "Statement Brooch", "Fitted Wool Coat"),
        ],
        "mild": [
            ("Sky-Blue Oxford Shirt", "Tailored Charcoal Trousers", "Oxford Shoes", "Leather Belt & Watch Set", "Blazer"),
            ("Wrap Blouse", "Wide-Leg Culottes", "Pointed Kitten Heels", "Structured Tote", "Tailored Blazer"),
        ],
        "rainy": [
            ("Slim-Fit OCBD Shirt", "Slim Wool-Blend Trousers", "Waterproof Derby Shoes", "Classic Umbrella", "Single-Breasted Trench Coat"),
        ],
    },

    # ── Tier 2: Formal / Festive ─────────────────────────────────────────────
    2: {
        "hot": [
            ("Embroidered Kurta (Light Cotton)", "Palazzo Pants", "Kolhapuri Sandals", "Jhumka Earrings", None),
            ("Off-Shoulder Ruffle Crop Top", "Flowy Maxi Skirt", "Heeled Sandals", "Layered Boho Necklace", None),
            ("Floral Wrap Dress", "— (dress)", "Strappy Heeled Sandals", "Delicate Gold Necklace", None),
        ],
        "cold": [
            ("Velvet Anarkali Kurta", "Churidar with Embroidery", "Heeled Juttis", "Gold Polki Jewellery Set", "Embroidered Shawl"),
            ("Sequin Midi Dress", "Opaque Tights", "Heeled Ankle Boots", "Crystal Ear Cuffs", "Faux-Fur Wrap"),
            ("Brocade Blazer", "Tailored Wide-Leg Pants", "Patent Pumps", "Statement Ring", "Velvet Overcoat"),
        ],
        "mild": [
            ("Anarkali Suit", "Churidar", "Heeled Juttis", "Kundan Jewellery", "Embroidered Dupatta"),
            ("Co-ord Blazer-Dress Set", "Sheer Tights", "Strappy Block Heels", "Statement Clutch", None),
            ("Wrap Dress (Floral Print)", "— (dress)", "Strappy Heeled Sandals", "Delicate Gold Necklace", None),
        ],
        "rainy": [
            ("Printed Georgette Kurta (quick-dry)", "Leggings", "Block-Heel Waterproof Sandals", "Oxidised Silver Earrings", "Embroidered Polyester Dupatta"),
        ],
    },
}

# ── Beach / outdoor-specific overrides (venue-aware) ─────────────────────────
# Regardless of style tier, beach always gets beach-appropriate clothes.
_BEACH_CATALOGUE: list[tuple] = [
    ("Linen Beach Shirt (open)", "Board Shorts",       "Flip Flops",           "Polarised Sunglasses",  None),
    ("Sleeveless Crop Top",      "High-Waist Bikini Shorts", "Strappy Flat Sandals", "Straw Beach Hat",    None),
    ("Flowy Halter Top",         "Linen Wide-Leg Pants", "Slide Sandals",       "Woven Tote Bag",       None),
    ("Breezy Button-Down",       "Denim Cut-Offs",       "Espadrilles",          "Aviator Sunglasses",   None),
    ("Spaghetti-Strap Sundress", "— (dress)",            "Strappy Flat Sandals", "Shell Anklet",         None),
]

# Occasions that should never use heavy/formal Tier-2 clothes
_CASUAL_FORCE_OCCASIONS = {"gym", "beach day", "college", "shopping", "travel"}

# ---------------------------------------------------------------------------
# Colour palette tips
# ---------------------------------------------------------------------------

_PALETTE_TIPS: dict[str, str] = {
    "neutrals": "Stick to whites, beiges, greys and blacks — mix textures instead of colours.",
    "pastels": "Layer soft blush, mint, lavender and powder-blue for a fresh, airy look.",
    "bold": "Choose one statement colour piece and keep the rest understated.",
    "monochrome – custom": "Head-to-toe in your chosen colour — vary fabric finish (matte + sheen) for depth.",
    "earth tones": "Combine terracotta, camel, olive and rust for a grounded, warm palette.",
    "jewel tones": "Deep emerald, sapphire and burgundy look richest in silk or velvet fabrics.",
    "neon": "One neon accent piece against a neutral base is all you need.",
    "warm tones": "Oranges, reds, mustards and corals radiate warmth — great for golden-hour events.",
    "cool tones": "Icy blues, lavender and sage create a calm, sophisticated silhouette.",
}

_WEATHER_NOTES: dict[str, str] = {
    "hot":   "It's hot outside — prioritise lightweight, breathable fabrics (linen, cotton, bamboo).",
    "cold":  "Layer up! Start with a thermal or fitted base layer and add warmth as needed.",
    "rainy": "Rain expected — go for water-resistant outerwear and avoid suede or canvas shoes.",
    "mild":  "Perfect dressing weather — most fabrics and silhouettes will work comfortably.",
}

# ---------------------------------------------------------------------------
# Main recommendation function
# ---------------------------------------------------------------------------

def recommend_outfit(
    weather_category: str,
    occasion: str = "casual",
    venue: str = "city",
    crowd: str = "social",
    color_palette: str = "neutrals",
    custom_color: str = "",
    body_type: str = "",
    skin_tone: str = "",
) -> OutfitSuggestion:
    """
    Use the RandomForest ML model to predict the outfit style tier,
    then return a complete outfit from the curated catalogue.

    Parameters
    ----------
    weather_category : "hot" | "cold" | "rainy" | "mild"
    occasion         : user-selected occasion string
    venue            : user-selected venue string
    crowd            : user-selected crowd type string
    color_palette    : preferred colour palette
    custom_color     : free-text colour for monochrome palette
    body_type        : from MediaPipe analysis (logged for future ML use)
    skin_tone        : from MediaPipe analysis (logged for future ML use)

    Returns
    -------
    OutfitSuggestion TypedDict
    """
    weather_key = weather_category.lower().strip()
    if weather_key not in WEATHER_ENC:
        weather_key = "mild"

    # ── 1. Encode features & run ML model ──────────────────────────────────
    features = encode_features(weather_key, venue, occasion, crowd)
    model = _get_model()
    X = np.array([features])

    try:
        predicted_class = int(model.predict(X)[0])
        probabilities = model.predict_proba(X)[0]
        confidence = float(probabilities[predicted_class])
    except Exception as exc:
        logger.warning("Model prediction failed (%s), falling back to class 0", exc)
        predicted_class = 0
        confidence = 0.0

    style_tier = CLASS_LABELS.get(predicted_class, CLASS_LABELS[0])

    logger.info(
        "ML prediction: features=%s -> class=%d (%s) confidence=%.2f",
        features, predicted_class, style_tier, confidence,
    )

    # ── 2. Pick outfit from catalogue ─────────────────────────────────────
    venue_lower   = venue.lower().strip()
    occasion_lower = occasion.lower().strip()

    # Beach venue: always use beach catalogue regardless of style tier
    if venue_lower == "beach" or occasion_lower == "beach day":
        options = _BEACH_CATALOGUE
    else:
        # Downgrade to Tier 0 for inherently casual occasions
        if occasion_lower in _CASUAL_FORCE_OCCASIONS and predicted_class == 2:
            predicted_class = 0
        tier_db = _CATALOGUE.get(predicted_class, _CATALOGUE[0])
        options = tier_db.get(weather_key) or tier_db.get("mild", [])
        if not options:
            options = _CATALOGUE[0]["mild"]

    top, bottom, footwear, accessory, outerwear = random.choice(options)
    weather_adj = {"hot": "light & breathable", "cold": "warm & layered",
                   "rainy": "water-resistant", "mild": "versatile"}[weather_key]

    def _item(category: str, suggestion: str) -> OutfitItem:
        return OutfitItem(
            category=category,
            suggestion=suggestion,
            reason=f"ML-selected for {occasion} ({style_tier}) in {weather_key} ({weather_adj}) conditions.",
        )

    ow_item: OutfitItem | None = None
    if outerwear:
        ow_item = OutfitItem(
            category="Outerwear",
            suggestion=outerwear,
            reason=f"Recommended for {weather_key} weather.",
        )

    # ── 3. Style tip ──────────────────────────────────────────────────────
    palette_key = color_palette.lower().strip()
    if custom_color and "monochrome" in palette_key:
        palette_key = "monochrome – custom"
        style_tip = f"Head-to-toe {custom_color} — vary the fabric finish (matte + sheen) for depth."
    else:
        style_tip = _PALETTE_TIPS.get(palette_key, "Mix and match pieces that make you feel confident!")

    return OutfitSuggestion(
        style_tier=style_tier,
        style_tier_id=predicted_class,
        confidence=confidence,
        top_wear=_item("Top Wear", top),
        bottom_wear=_item("Bottom Wear", bottom),
        footwear=_item("Footwear", footwear),
        accessory=_item("Accessory", accessory),
        outerwear=ow_item,
        style_tip=style_tip,
        weather_note=_WEATHER_NOTES[weather_key],
    )
