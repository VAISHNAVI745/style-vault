import { useState, useEffect } from "react";
import { Trash2, Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SavedOutfit {
  id: number;
  date: string;
  items: { label: string; value: string }[];
}

const savedOutfitsKey = "stylevault_saved_outfits";

export default function SavedOutfits() {
  const [outfits, setOutfits] = useState<SavedOutfit[]>([]);

  useEffect(() => {
    setOutfits(JSON.parse(localStorage.getItem(savedOutfitsKey) || "[]"));
  }, []);

  const remove = (id: number) => {
    const updated = outfits.filter((o) => o.id !== id);
    setOutfits(updated);
    localStorage.setItem(savedOutfitsKey, JSON.stringify(updated));
  };

  return (
    <div className="px-6 pt-8 pb-4">
      <h1 className="text-xl font-bold text-foreground">Saved Outfits</h1>
      <p className="mt-1 text-sm text-muted-foreground">Your saved outfit combinations</p>

      {outfits.length === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <Bookmark className="h-12 w-12 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">No saved outfits yet</p>
          <p className="text-xs text-muted-foreground">Generate and save outfits to see them here</p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {outfits.map((outfit) => (
            <div key={outfit.id} className="rounded-lg bg-card p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-muted-foreground">Saved on {outfit.date}</span>
                <Button variant="ghost" size="sm" onClick={() => remove(outfit.id)} className="text-destructive h-7 w-7 p-0">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="space-y-2">
                {outfit.items.map(({ label, value }) => (
                  <div key={label} className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-medium text-foreground">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
