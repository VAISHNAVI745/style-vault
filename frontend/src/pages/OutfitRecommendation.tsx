import { useState, useEffect, useRef } from "react";
import {
  Sparkles, RefreshCw, Save, Bookmark, Eye,
  AlertCircle, Loader2, MapPin, Search, ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Link } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "@/firebase";
import { getOutfitRecommendation, type OutfitRecommendationResponse } from "@/api/analysis";

// ─── Config ───────────────────────────────────────────────────────────────────

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const savedOutfitsKey = "stylevault_saved_outfits";

// ─── Weather styles ───────────────────────────────────────────────────────────

const WEATHER_STYLES: Record<string, { bg: string; border: string; text: string; emoji: string }> = {
  hot:   { bg: "bg-orange-50",  border: "border-orange-200", text: "text-orange-700", emoji: "☀️" },
  cold:  { bg: "bg-blue-50",    border: "border-blue-200",   text: "text-blue-700",   emoji: "❄️" },
  rainy: { bg: "bg-cyan-50",    border: "border-cyan-200",   text: "text-cyan-700",   emoji: "🌧️" },
  mild:  { bg: "bg-green-50",   border: "border-green-200",  text: "text-green-700",  emoji: "🌤️" },
};

// ─── Wardrobe slot mapping ────────────────────────────────────────────────────
// Maps outfit slots → which subcategories can fill them

const SLOT_SUBCATS: Record<string, string[]> = {
  "Top Wear":    ["shirt", "top", "t-shirt", "dress", "sweater", "cardigan", "kurta", "vest", "jumpsuit", "hoodie"],
  "Bottom Wear": ["pants", "skirt", "shorts", "leggings"],
  "Footwear":    ["sneakers", "heels", "flats", "sandals", "oxfords", "slippers", "boots", "loafers"],
  "Accessory":   ["bag", "belt", "hat", "scarf", "sunglasses", "pendants", "glove", "tie", "watch"],
  "Outerwear":   ["jacket", "coat", "blazer", "cardigan", "hoodie"],
};

// ─── Wardrobe item type ───────────────────────────────────────────────────────

interface WardrobeItem {
  id: string;
  imageUrl: string;
  dominantColors?: string[];
  classification?: { category: string; subcategory: string } | null;
}

// ─── City suggestion type ─────────────────────────────────────────────────────

interface CitySuggestion {
  name: string;
  region: string;
  country: string;
  label: string;
}

// ─── Custom city autocomplete hook ───────────────────────────────────────────

function useCitySearch(query: string, delay = 300) {
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) { setSuggestions([]); return; }

    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_URL}/get-weather/search?q=${encodeURIComponent(trimmed)}`);
        setSuggestions(res.ok ? await res.json() : []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [query, delay]);

  return { suggestions, searching };
}

// ─── Pick a random wardrobe item for a slot ───────────────────────────────────

// Subcategories that are inappropriate per weather/venue context
const EXCLUDE_FOR_HOT_BEACH = new Set(["sweater", "cardigan", "coat", "jacket", "hoodie", "blazer", "stockings", "socks", "boots", "oxfords"]);
const EXCLUDE_FOR_COLD       = new Set(["sandals", "flats", "shorts", "slippers"]);

function pickFromWardrobe(
  wardrobe: WardrobeItem[],
  slot: string,
  weatherCategory: string,
  venue: string,
): WardrobeItem | null {
  const validSubcats = SLOT_SUBCATS[slot] ?? [];
  const isBeachOrHot = venue === "beach" || weatherCategory === "hot";
  const isCold       = weatherCategory === "cold";

  const matches = wardrobe.filter((item) => {
    if (!item.classification) return false;
    const sub = item.classification.subcategory;
    if (!validSubcats.includes(sub)) return false;
    // Exclude weather-inappropriate items
    if (isBeachOrHot && EXCLUDE_FOR_HOT_BEACH.has(sub)) return false;
    if (isCold       && EXCLUDE_FOR_COLD.has(sub))       return false;
    return true;
  });

  // Fall back to any matching item if all are excluded by weather
  const pool = matches.length > 0
    ? matches
    : wardrobe.filter((item) => item.classification && validSubcats.includes(item.classification.subcategory));

  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ─── Outfit Slot Card ─────────────────────────────────────────────────────────

function OutfitSlotCard({
  label,
  suggestion,
  wardrobeItem,
}: {
  label: string;
  suggestion: string;
  wardrobeItem: WardrobeItem | null;
}) {
  return (
    <div className="rounded-xl bg-card shadow-sm overflow-hidden border border-border/50">
      {wardrobeItem ? (
        // Wardrobe item: show actual image
        <div className="flex items-center gap-0">
          <div className="h-20 w-20 shrink-0 bg-muted">
            <img
              src={wardrobeItem.imageUrl}
              alt={label}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="px-4 py-3 flex-1 min-w-0">
            <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
            <p className="text-sm font-semibold text-foreground capitalize">
              {wardrobeItem.classification?.subcategory ?? label}
            </p>
            {wardrobeItem.dominantColors && wardrobeItem.dominantColors.length > 0 && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {wardrobeItem.dominantColors.slice(0, 2).join(" · ")}
              </p>
            )}
            <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              From your wardrobe
            </span>
          </div>
        </div>
      ) : (
        // Fallback: generic AI suggestion text
        <div className="p-4">
          <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
          <p className="text-sm font-semibold text-foreground">{suggestion}</p>
          <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
            <ShoppingBag className="h-2.5 w-2.5" /> AI suggestion · not in wardrobe
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function OutfitRecommendation() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OutfitRecommendationResponse | null>(null);

  // Wardrobe fetched from Firestore
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);

  // Per-slot picked wardrobe items (re-rolled on each generation)
  const [slotItems, setSlotItems] = useState<Record<string, WardrobeItem | null>>({});

  // City autocomplete
  const [cityInput, setCityInput] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { suggestions, searching } = useCitySearch(selectedCity ? "" : cityInput);

  // Preferences
  const [occasion, setOccasion] = useState("casual");
  const [venue, setVenue]       = useState("city");
  const [crowd, setCrowd]       = useState("social");
  const [colorPalette, setColorPalette] = useState("neutrals");
  const [customColor, setCustomColor]   = useState("");

  const { toast } = useToast();

  // ── Fetch wardrobe once on mount ────────────────────────────────────────────
  useEffect(() => {
    const fetchWardrobe = async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;
        const q = query(collection(db, "wardrobe"), where("uid", "==", user.uid));
        const snap = await getDocs(q);
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WardrobeItem, "id">) }));
        setWardrobe(items);
      } catch (err) {
        console.error("Failed to fetch wardrobe:", err);
      }
    };
    fetchWardrobe();
  }, []);

  // ── Close dropdown on outside click ────────────────────────────────────────
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current && !inputRef.current.contains(e.target as Node)
      ) setShowDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (suggestions.length > 0) setShowDropdown(true);
    else setShowDropdown(false);
  }, [suggestions]);

  const handleCityInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCityInput(e.target.value);
    setSelectedCity("");
    setResult(null);
    setError(null);
  };

  const [searchKey, setSearchKey] = useState(0);
  const clearSuggestions = () => setSearchKey((k) => k + 1);

  const handleSelectSuggestion = (s: CitySuggestion) => {
    setCityInput(s.label);
    setSelectedCity(s.name);
    setShowDropdown(false);
    clearSuggestions();
  };

  // ── Pick wardrobe items for all slots ──────────────────────────────────────
  const rollWardrobeItems = (weatherCategory: string, venueValue: string) => {
    const picked: Record<string, WardrobeItem | null> = {};
    for (const slot of Object.keys(SLOT_SUBCATS)) {
      picked[slot] = pickFromWardrobe(wardrobe, slot, weatherCategory, venueValue);
    }
    setSlotItems(picked);
  };

  // ── Generate ───────────────────────────────────────────────────────────────
  const handleGenerate = async () => {
    const cityToUse = selectedCity || cityInput.trim();
    if (!cityToUse) {
      toast({ title: "Enter a city", description: "Start typing and select from suggestions.", variant: "destructive" });
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const data = await getOutfitRecommendation({ city: cityToUse, occasion, venue, crowd, color_palette: colorPalette, custom_color: customColor });
      setResult(data);
      setCityInput(data.weather.city);
      setSelectedCity(data.weather.city);
      rollWardrobeItems(data.weather.weather_category, venue); // context-aware wardrobe pick
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setError(msg);
      toast({ title: "Could not generate outfit", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  // Re-roll wardrobe items without fetching new weather/AI
  const handleTryAnother = () => {
    rollWardrobeItems();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { setShowDropdown(false); handleGenerate(); }
    if (e.key === "Escape") setShowDropdown(false);
  };

  const saveOutfit = () => {
    if (!result) return;
    const items = [
      result.top_wear, result.bottom_wear, result.footwear,
      result.accessory, ...(result.outerwear ? [result.outerwear] : []),
    ].map((i) => ({ label: i.category, value: i.suggestion }));
    const existing = JSON.parse(localStorage.getItem(savedOutfitsKey) || "[]");
    localStorage.setItem(savedOutfitsKey, JSON.stringify([{
      id: Date.now(),
      date: new Date().toLocaleDateString("en-IN"),
      city: result.weather.city,
      weather: `${result.weather.condition}, ${result.weather.temperature}°C`,
      items,
    }, ...existing]));
    toast({ title: "Outfit Saved!", description: "View it in your Saved Outfits." });
  };

  const wStyle = result ? (WEATHER_STYLES[result.weather.weather_category] ?? WEATHER_STYLES.mild) : null;

  // ── Slots to render ────────────────────────────────────────────────────────
  const slots = result
    ? [
        result.top_wear,
        result.bottom_wear,
        result.footwear,
        result.accessory,
        ...(result.outerwear ? [result.outerwear] : []),
      ]
    : [];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="px-6 pt-8 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">Outfit Suggestions</h1>
        <Button asChild variant="ghost" size="sm" className="gap-1 text-primary">
          <Link to="/saved-outfits"><Bookmark className="h-4 w-4" /> Saved</Link>
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        AI picks outfits from your wardrobe, weather-aware
      </p>

      {/* Wardrobe count hint */}
      {wardrobe.length > 0 && (
        <p className="mt-2 text-xs text-primary font-medium">
          🗂 {wardrobe.length} item{wardrobe.length !== 1 ? "s" : ""} in your wardrobe ready to style
        </p>
      )}

      {/* Form */}
      <div className="mt-5 space-y-4">

        {/* City autocomplete */}
        <div className="space-y-1.5">
          <Label className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-primary" />
            City <span className="text-destructive">*</span>
          </Label>
          <div className="relative">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                ref={inputRef}
                id="city-input"
                placeholder="Type a city — Mumbai, Paris, New York…"
                value={cityInput}
                onChange={handleCityInput}
                onKeyDown={handleKeyDown}
                onFocus={() => { if (suggestions.length > 0) setShowDropdown(true); }}
                className="rounded-lg pl-9 pr-9"
                autoComplete="off"
              />
              {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
              {selectedCity && !searching && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500 text-sm">✓</span>}
            </div>

            {showDropdown && suggestions.length > 0 && (
              <div ref={dropdownRef} className="absolute z-50 top-full left-0 right-0 mt-1 rounded-xl border bg-popover shadow-lg overflow-hidden">
                {suggestions.map((s, i) => (
                  <button key={i} type="button"
                    className="w-full text-left px-4 py-2.5 hover:bg-accent transition-colors flex items-start gap-2"
                    onMouseDown={(e) => { e.preventDefault(); handleSelectSuggestion(s); }}
                  >
                    <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                    <span>
                      <span className="text-sm font-medium text-foreground">{s.name}</span>
                      {(s.region || s.country) && (
                        <span className="text-xs text-muted-foreground ml-1.5">
                          {[s.region, s.country].filter(Boolean).join(", ")}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Select from suggestions for accurate weather.</p>
        </div>

        {/* Occasion */}
        <div className="space-y-1.5">
          <Label>Occasion</Label>
          <Select onValueChange={setOccasion} value={occasion}>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder="Select occasion" /></SelectTrigger>
            <SelectContent>
              {["Brunch", "Office", "Date Night", "Party", "Wedding", "Travel", "College",
                "Festival", "Interview", "Gym", "Beach Day", "Shopping", "Temple Visit",
                "Cocktail Night", "Farewell", "Housewarming", "Anniversary", "Birthday",
                "Engagement", "Reception", "Mehendi", "Sangeet", "Haldi", "Puja",
                "Diwali", "Eid", "Christmas", "New Year"].map((o) => (
                <SelectItem key={o} value={o.toLowerCase()}>{o}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Venue */}
        <div className="space-y-1.5">
          <Label>Venue Type</Label>
          <Select onValueChange={setVenue} value={venue}>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder="Select venue" /></SelectTrigger>
            <SelectContent>
              {["Indoor", "Outdoor", "Beach", "City", "Countryside", "Rooftop", "Garden", "Club"].map((o) => (
                <SelectItem key={o} value={o.toLowerCase()}>{o}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Crowd */}
        <div className="space-y-1.5">
          <Label>Crowd Type</Label>
          <Select onValueChange={setCrowd} value={crowd}>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder="Select crowd" /></SelectTrigger>
            <SelectContent>
              {["Intimate", "Social", "Professional", "Festive", "Family", "Friends"].map((o) => (
                <SelectItem key={o} value={o.toLowerCase()}>{o}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Color palette */}
        <div className="space-y-1.5">
          <Label>Color Preference</Label>
          <Select onValueChange={setColorPalette} value={colorPalette}>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder="Select palette" /></SelectTrigger>
            <SelectContent>
              {["Neutrals", "Pastels", "Bold", "Monochrome – Custom",
                "Earth Tones", "Jewel Tones", "Neon", "Warm Tones", "Cool Tones"].map((o) => (
                <SelectItem key={o} value={o.toLowerCase()}>{o}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {colorPalette.includes("monochrome") && (
          <div className="space-y-1.5">
            <Label>Custom Color</Label>
            <Input placeholder="e.g. Cobalt Blue, Burgundy, Olive" value={customColor}
              onChange={(e) => setCustomColor(e.target.value)} className="rounded-lg" />
          </div>
        )}

        <Button className="w-full rounded-full gap-2" onClick={handleGenerate} disabled={loading}>
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Fetching weather &amp; styling…</> : <><Sparkles className="h-4 w-4" /> Generate Outfit</>}
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Result */}
      {result && wStyle && (
        <div className="mt-8 space-y-4 animate-fade-in">

          {/* Weather banner */}
          <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${wStyle.bg} ${wStyle.border}`}>
            <span className="text-2xl">{wStyle.emoji}</span>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-medium ${wStyle.text} opacity-80`}>Live Weather · {result.weather.city}</p>
              <p className={`text-sm font-bold ${wStyle.text}`}>{result.weather.condition} · {result.weather.temperature}°C</p>
            </div>
            <span className={`text-xs font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-white/60 ${wStyle.text}`}>
              {result.weather.weather_category}
            </span>
          </div>

          {/* Style tier */}
          <div className="flex items-center justify-between rounded-xl bg-muted/50 border px-4 py-2.5">
            <div>
              <p className="text-xs text-muted-foreground">AI Style Tier</p>
              <p className="text-sm font-semibold text-foreground">{result.style_tier}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Occasion</p>
              <p className="text-sm font-semibold text-foreground capitalize">{occasion}</p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground italic px-1">{result.weather_note}</p>

          {/* Outfit items */}
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Your Outfit</h2>
            {wardrobe.length > 0 && (
              <button onClick={handleTryAnother} className="text-xs text-primary font-medium flex items-center gap-1">
                <RefreshCw className="h-3 w-3" /> Remix
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {slots.map((item) => (
              <OutfitSlotCard
                key={item.category}
                label={item.category}
                suggestion={item.suggestion}
                wardrobeItem={slotItems[item.category] ?? null}
              />
            ))}
          </div>

          {/* Style tip */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-primary">
            <span className="font-semibold">Style tip: </span>{result.style_tip}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            <Button variant="outline" className="flex-1 rounded-full gap-2" onClick={saveOutfit}>
              <Save className="h-4 w-4" /> Save Outfit
            </Button>
            <Button variant="outline" className="flex-1 rounded-full gap-2" onClick={handleGenerate} disabled={loading}>
              <RefreshCw className="h-4 w-4" /> Regenerate
            </Button>
          </div>
          <Button asChild className="w-full rounded-full gap-2">
            <Link to="/virtual-tryon"><Eye className="h-4 w-4" /> Virtual Try On</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
