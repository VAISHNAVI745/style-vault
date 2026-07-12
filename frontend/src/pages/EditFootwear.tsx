import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const categories = ["Heels", "Sneakers", "Flats", "Boots", "Sandals", "Loafers", "Sports Shoes"];
const sizes = ["4", "5", "6", "7", "8", "9", "10", "11", "12"];

export default function EditFootwear() {
  const { id } = useParams();
  const navigate = useNavigate();

  return (
    <div className="px-6 pt-8 pb-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors">
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>
        <h1 className="text-xl font-bold text-foreground">Edit Footwear</h1>
      </div>

      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); navigate(-1); }}>
        <div className="space-y-2">
          <Label>Current Image</Label>
          <div className="h-40 w-full rounded-lg bg-muted flex items-center justify-center">
            <span className="text-sm text-muted-foreground">Footwear #{id}</span>
          </div>
          <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/50 transition-colors hover:bg-muted">
            <Camera className="h-6 w-6 text-muted-foreground" />
            <span className="mt-1 text-xs text-muted-foreground">Upload new image</span>
            <input type="file" accept="image/*" className="hidden" />
          </label>
        </div>

        <div className="space-y-1.5">
          <Label>Category</Label>
          <Select>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder="Select category" /></SelectTrigger>
            <SelectContent>
              {categories.map((c) => <SelectItem key={c} value={c.toLowerCase()}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Size</Label>
          <Select>
            <SelectTrigger className="rounded-lg"><SelectValue placeholder="Select size" /></SelectTrigger>
            <SelectContent>
              {sizes.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Color</Label>
          <Input placeholder="e.g. Black" className="rounded-lg" />
        </div>

        <div className="space-y-1.5">
          <Label>Brand (optional)</Label>
          <Input placeholder="e.g. Nike" className="rounded-lg" />
        </div>

        <Button type="submit" className="w-full rounded-full">Save Changes</Button>
      </form>
    </div>
  );
}
