import { Link } from "react-router-dom";
import { Plus, Shirt, Watch, Footprints, Trash2, ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useState, useCallback } from "react";

import {
  collection,
  getDocs,
  query,
  where,
  doc,
  deleteDoc,
} from "firebase/firestore";
import { auth, db } from "@/firebase";

// ─── Types ───────────────────────────────────────────────────────────────────

interface ColorDetail {
  name: string;
  hex: string;
  percentage: number;
}

interface Classification {
  category: string;    // "clothes" | "footwear" | "accessories"
  subcategory: string; // "shirt", "sneakers", "bag", etc.
  classConfidence: number;
}

type Item = {
  id: string;
  imageUrl: string;
  dominantColors?: string[];
  colorDetails?: ColorDetail[];
  classification?: Classification | null;
};

// Get top-level category for routing items to tabs
function getCategory(item: Item): string {
  return item.classification?.category ?? "clothes";
}

function getSubcategory(item: Item): string {
  return item.classification?.subcategory ?? "uncategorised";
}

// ─── Subcategory emoji map ────────────────────────────────────────────────────

const SUBCAT_EMOJI: Record<string, string> = {
  bag: "👜", belt: "🪢", cardigan: "🧥", coat: "🧥", dress: "👗",
  flats: "🥿", glove: "🧤", hat: "🎩", heels: "👠", jacket: "🧥",
  jumpsuit: "👔", oxfords: "👞", pants: "👖", pendants: "📿",
  sandals: "👡", scarf: "🧣", shirt: "👔", shorts: "🩳", skirt: "👗",
  slippers: "🩴", sneakers: "👟", socks: "🧦", stockings: "🧦",
  sunglasses: "🕶️", sweater: "🧶", tie: "👔", top: "👕", vest: "🦺",
  uncategorised: "🏷️",
};

// ─── Delete Confirmation ──────────────────────────────────────────────────────

function DeleteDialog({ onConfirm, onCancel, deleting }: {
  onConfirm: () => void; onCancel: () => void; deleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center px-4 pb-6 sm:pb-0">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-6 animate-in slide-in-from-bottom-4 fade-in duration-200">
        <div className="flex justify-center mb-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
            <Trash2 className="h-6 w-6 text-destructive" />
          </div>
        </div>
        <h2 className="text-center text-base font-semibold text-foreground">Remove item?</h2>
        <p className="mt-1.5 text-center text-sm text-muted-foreground">
          This will permanently delete the item from your wardrobe.
        </p>
        <div className="mt-5 flex gap-3">
          <Button variant="outline" className="flex-1 rounded-full" onClick={onCancel} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="destructive" className="flex-1 rounded-full gap-1.5" onClick={onConfirm} disabled={deleting}>
            {deleting ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                Removing…
              </span>
            ) : (
              <><Trash2 className="h-4 w-4" /> Remove</>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Item Card ────────────────────────────────────────────────────────────────

function ItemCard({ item, type, onDeleteRequest }: {
  item: Item; type: string; onDeleteRequest: (id: string) => void;
}) {
  const IconComp = type === "accessories" ? Watch : type === "footwear" ? Footprints : Shirt;

  return (
    <div className="group relative overflow-hidden rounded-xl bg-card shadow-sm">
      <div className="h-36 w-full bg-muted flex items-center justify-center">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="item" className="h-full w-full object-cover" />
        ) : (
          <IconComp className="h-8 w-8 text-muted-foreground" />
        )}
      </div>

      {/* Delete button */}
      <button
        id={`delete-item-${item.id}`}
        aria-label="Remove item"
        onClick={() => onDeleteRequest(item.id)}
        className="absolute top-1.5 right-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white shadow-md opacity-0 group-hover:opacity-100 focus-visible:opacity-100 sm:opacity-0 max-sm:opacity-100 transition-opacity duration-150"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>

      {/* Color swatches bar */}
      {item.colorDetails && item.colorDetails.length > 0 && (
        <div className="flex h-2">
          {item.colorDetails.map((c, i) => (
            <div key={i} className="h-full" style={{ backgroundColor: c.hex, width: `${c.percentage}%`, minWidth: "4px" }} title={`${c.name} (${c.percentage}%)`} />
          ))}
        </div>
      )}

      {/* Color names */}
      {item.dominantColors && item.dominantColors.length > 0 && (
        <div className="px-2 py-1.5">
          <p className="text-[10px] text-muted-foreground truncate">
            {item.dominantColors.slice(0, 3).join(" · ")}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Subcategory Tile ─────────────────────────────────────────────────────────

function SubcategoryTile({ name, count, onClick }: {
  name: string; count: number; onClick: () => void;
}) {
  const emoji = SUBCAT_EMOJI[name] ?? "🏷️";
  const label = name.charAt(0).toUpperCase() + name.slice(1);

  return (
    <button
      onClick={onClick}
      className="flex flex-col items-start rounded-xl bg-card border border-border p-4 shadow-sm hover:bg-accent/40 active:scale-[0.97] transition-all duration-150 w-full text-left gap-2"
    >
      <span className="text-3xl">{emoji}</span>
      <div>
        <p className="text-sm font-semibold text-foreground capitalize leading-tight">{label}</p>
        <p className="text-xs text-primary font-medium mt-0.5">
          {count} item{count !== 1 ? "s" : ""}
        </p>
      </div>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground self-end ml-auto -mt-1" />
    </button>
  );
}

// ─── Category Tab Content ─────────────────────────────────────────────────────

function CategoryTabContent({ items, type, addLink, onDeleteRequest }: {
  items: Item[];
  type: string;
  addLink: string;
  onDeleteRequest: (id: string) => void;
}) {
  const [openSubcategory, setOpenSubcategory] = useState<string | null>(null);

  // Group uploaded items by subcategory — only real uploads appear
  const grouped: Record<string, Item[]> = {};
  for (const item of items) {
    const sub = getSubcategory(item);
    if (!grouped[sub]) grouped[sub] = [];
    grouped[sub].push(item);
  }

  // Sort subcategories by item count (most items first)
  const subcategories = Object.keys(grouped).sort(
    (a, b) => grouped[b].length - grouped[a].length
  );

  // ── Drill-down: items inside a subcategory ───────────────────────────────
  if (openSubcategory) {
    const subItems = grouped[openSubcategory] ?? [];
    const label = openSubcategory.charAt(0).toUpperCase() + openSubcategory.slice(1);
    return (
      <div>
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={() => setOpenSubcategory(null)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-muted hover:bg-accent/50 transition-colors"
          >
            <ArrowLeft className="h-4 w-4 text-foreground" />
          </button>
          <div>
            <h2 className="text-base font-semibold text-foreground capitalize">
              {SUBCAT_EMOJI[openSubcategory] ?? "🏷️"} {label}
            </h2>
            <p className="text-xs text-muted-foreground">
              {subItems.length} item{subItems.length !== 1 ? "s" : ""}
            </p>
          </div>
          <Button asChild size="sm" className="rounded-full gap-1 ml-auto">
            <Link to={addLink}><Plus className="h-3.5 w-3.5" /> Add</Link>
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {subItems.map((item) => (
            <ItemCard key={item.id} item={item} type={type} onDeleteRequest={onDeleteRequest} />
          ))}
        </div>
      </div>
    );
  }

  // ── Subcategory tiles (only categories with real items) ──────────────────
  return (
    <div>
      <div className="flex items-center justify-end mb-3">
        <Button asChild size="sm" className="rounded-full gap-1">
          <Link to={addLink}><Plus className="h-3.5 w-3.5" /> Add</Link>
        </Button>
      </div>

      {subcategories.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
          <span className="text-5xl opacity-40">
            {type === "footwear" ? "👟" : type === "accessories" ? "👜" : "👗"}
          </span>
          <p className="text-sm text-muted-foreground">
            No {type} yet.<br />Upload an item and it will appear here automatically.
          </p>
          {type === "clothes" && (
            <Button asChild size="sm" className="rounded-full gap-1 mt-1">
              <Link to={addLink}><Plus className="h-3.5 w-3.5" /> Add First Item</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {subcategories.map((sub) => (
            <SubcategoryTile
              key={sub}
              name={sub}
              count={grouped[sub].length}
              onClick={() => setOpenSubcategory(sub)}
            />
          ))}
        </div>
      )}
    </div>
  );
}



// ─── Main Page ────────────────────────────────────────────────────────────────

export default function MyWardrobe() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Fetch items
  useEffect(() => {
    const fetchItems = async () => {
      try {
        const user = auth.currentUser;
        let snapshot;
        if (user) {
          const q = query(collection(db, "wardrobe"), where("uid", "==", user.uid));
          snapshot = await getDocs(q);
        } else {
          snapshot = await getDocs(collection(db, "wardrobe"));
        }
        const data = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Item, "id">) }));
        setItems(data);
      } catch (error) {
        console.error("Error fetching items:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, []);

  const handleDeleteRequest = useCallback((id: string) => setPendingDeleteId(id), []);

  const handleDeleteConfirm = async () => {
    if (!pendingDeleteId) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, "wardrobe", pendingDeleteId));
      setItems((prev) => prev.filter((item) => item.id !== pendingDeleteId));
    } catch (err) {
      console.error("Delete failed:", err);
      alert("Failed to remove item. Please try again.");
    } finally {
      setDeleting(false);
      setPendingDeleteId(null);
    }
  };

  const handleDeleteCancel = () => { if (!deleting) setPendingDeleteId(null); };

  const clothes    = items.filter((i) => getCategory(i) === "clothes");
  const accessories = items.filter((i) => getCategory(i) === "accessories");
  const footwear   = items.filter((i) => getCategory(i) === "footwear");

  return (
    <div className="px-6 pt-8 pb-4">
      <h1 className="text-xl font-bold text-foreground">My Wardrobe</h1>
      <p className="mt-1 text-sm text-muted-foreground">Browse your collection</p>

      {loading ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Tabs defaultValue="clothes" className="mt-4">
          <TabsList className="w-full grid grid-cols-3">
            <TabsTrigger value="clothes">
              Clothes
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                {clothes.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="accessories">
              Accessories
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                {accessories.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="footwear">
              Footwear
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                {footwear.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="clothes" className="mt-4">
            <CategoryTabContent
              items={clothes}
              type="clothes"
              addLink="/add-item"
              onDeleteRequest={handleDeleteRequest}
            />
          </TabsContent>

          <TabsContent value="accessories" className="mt-4">
            <CategoryTabContent
              items={accessories}
              type="accessories"
              addLink="/add-item"
              onDeleteRequest={handleDeleteRequest}
            />
          </TabsContent>

          <TabsContent value="footwear" className="mt-4">
            <CategoryTabContent
              items={footwear}
              type="footwear"
              addLink="/add-item"
              onDeleteRequest={handleDeleteRequest}
            />
          </TabsContent>
        </Tabs>
      )}

      {pendingDeleteId && (
        <DeleteDialog
          onConfirm={handleDeleteConfirm}
          onCancel={handleDeleteCancel}
          deleting={deleting}
        />
      )}
    </div>
  );
}