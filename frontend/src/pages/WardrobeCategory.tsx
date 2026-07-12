import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Plus, Pencil, Trash2, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useState } from "react";

const filterOptions = ["All", "Most Worn", "Least Worn", "Recently Added"];

const allItems: Record<string, { id: number; name: string; uses: number; color: string }[]> = {
  // Clothes
  jacket: [
    { id: 1, name: "Blue Denim Jacket", uses: 24, color: "hsl(210,60%,70%)" },
    { id: 2, name: "Black Leather Jacket", uses: 18, color: "hsl(0,0%,20%)" },
    { id: 3, name: "Beige Bomber", uses: 10, color: "hsl(35,30%,80%)" },
  ],
  shirt: [
    { id: 4, name: "White Linen Shirt", uses: 18, color: "hsl(0,0%,95%)" },
    { id: 5, name: "Blue Oxford Shirt", uses: 14, color: "hsl(210,50%,70%)" },
    { id: 6, name: "Pink Casual Shirt", uses: 8, color: "hsl(340,60%,85%)" },
  ],
  skirt: [
    { id: 9, name: "Black Midi Skirt", uses: 12, color: "hsl(0,0%,20%)" },
    { id: 10, name: "Floral Wrap Skirt", uses: 6, color: "hsl(340,50%,75%)" },
  ],
  pants: [
    { id: 11, name: "Beige Chinos", uses: 15, color: "hsl(35,30%,80%)" },
    { id: 12, name: "Black Trousers", uses: 22, color: "hsl(0,0%,15%)" },
  ],
  dress: [
    { id: 15, name: "Floral Sundress", uses: 8, color: "hsl(340,60%,80%)" },
    { id: 16, name: "Black Cocktail Dress", uses: 5, color: "hsl(0,0%,10%)" },
  ],
  "t-shirt": [
    { id: 24, name: "White Basic Tee", uses: 28, color: "hsl(0,0%,95%)" },
    { id: 25, name: "Black Graphic Tee", uses: 22, color: "hsl(0,0%,15%)" },
  ],
  kurta: [
    { id: 27, name: "White Chikankari Kurta", uses: 6, color: "hsl(0,0%,95%)" },
    { id: 28, name: "Blue Silk Kurta", uses: 4, color: "hsl(220,60%,55%)" },
  ],
  hoodie: [], blazer: [], saree: [], lehenga: [],
  // Accessories
  rings: [
    { id: 30, name: "Gold Band Ring", uses: 40, color: "hsl(45,70%,60%)" },
    { id: 31, name: "Silver Statement Ring", uses: 15, color: "hsl(0,0%,75%)" },
  ],
  earrings: [
    { id: 32, name: "Gold Hoops", uses: 30, color: "hsl(45,60%,65%)" },
    { id: 33, name: "Pearl Studs", uses: 20, color: "hsl(0,0%,90%)" },
  ],
  necklaces: [
    { id: 34, name: "Gold Chain", uses: 25, color: "hsl(45,70%,60%)" },
  ],
  bracelets: [], watches: [], sunglasses: [], bags: [], scarves: [],
  // Footwear
  heels: [
    { id: 40, name: "Black Stilettos", uses: 12, color: "hsl(0,0%,10%)" },
    { id: 41, name: "Nude Block Heels", uses: 8, color: "hsl(30,30%,75%)" },
  ],
  sneakers: [
    { id: 42, name: "White Sneakers", uses: 30, color: "hsl(0,0%,95%)" },
    { id: 43, name: "Running Shoes", uses: 20, color: "hsl(200,60%,50%)" },
  ],
  flats: [
    { id: 44, name: "Black Ballet Flats", uses: 18, color: "hsl(0,0%,15%)" },
  ],
  boots: [
    { id: 45, name: "Brown Ankle Boots", uses: 8, color: "hsl(20,30%,30%)" },
  ],
  sandals: [
    { id: 46, name: "Tan Sandals", uses: 14, color: "hsl(30,40%,70%)" },
  ],
  loafers: [], "sports-shoes": [],
};

export default function WardrobeCategory() {
  const { type, category } = useParams<{ type: string; category: string }>();
  const items = allItems[category || ""] || [];
  const displayName = category ? category.charAt(0).toUpperCase() + category.slice(1).replace("-", " ") : "Category";
  const addLink = "/add-item";

  const [filterOpen, setFilterOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState("All");

  return (
    <div className="px-6 pt-8 pb-4">
      <div className="flex items-center gap-3 mb-4">
        <Link to="/wardrobe" className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors">
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-foreground">{displayName}</h1>
          <p className="text-xs text-muted-foreground">{items.length} items</p>
        </div>
        <div className="flex gap-2 ml-auto">
          <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="rounded-full gap-1">
                <Filter className="h-3.5 w-3.5" /> Filter
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xs">
              <DialogHeader><DialogTitle>Filter {displayName}</DialogTitle></DialogHeader>
              <div className="space-y-2 pt-2">
                {filterOptions.map((f) => (
                  <button key={f} onClick={() => { setActiveFilter(f); setFilterOpen(false); }}
                    className={`w-full rounded-lg px-4 py-2.5 text-left text-sm transition-colors ${activeFilter === f ? "bg-primary text-primary-foreground" : "bg-muted/50 text-foreground hover:bg-accent/50"}`}>
                    {f}
                  </button>
                ))}
              </div>
            </DialogContent>
          </Dialog>
          <Button asChild size="sm" className="rounded-full gap-1">
            <Link to={addLink}><Plus className="h-3.5 w-3.5" /> Add</Link>
          </Button>
        </div>
      </div>

      {activeFilter !== "All" && (
        <div className="mb-3 flex items-center gap-2">
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{activeFilter}</span>
          <button onClick={() => setActiveFilter("All")} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>
        </div>
      )}

      {items.length === 0 ? (
        <p className="mt-12 text-center text-sm text-muted-foreground">No items in this category yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {items.map((item) => (
            <div key={item.id} className="overflow-hidden rounded-lg bg-card shadow-sm">
              <div className="h-28 w-full" style={{ backgroundColor: item.color }} />
              <div className="p-3">
                <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.uses} wears</p>
                <div className="mt-2 flex gap-2">
                  <Link to={`/edit-clothing/${item.id}`} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
                    <Pencil className="h-3 w-3" /> Edit
                  </Link>
                  <button className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
