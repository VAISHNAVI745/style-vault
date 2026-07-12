import { useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";

export default function VirtualTryOn() {
  const navigate = useNavigate();
  const [image, setImage] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImage(URL.createObjectURL(file));
    }
  };

  return (
    <div className="px-6 pt-8 pb-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors">
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>
        <h1 className="text-xl font-bold text-foreground">Virtual Try On</h1>
      </div>

      <p className="text-sm text-muted-foreground mb-6">Upload your photo to virtually try on the recommended outfit</p>

      <label className="flex h-64 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/50 transition-colors hover:bg-muted overflow-hidden">
        {image ? (
          <img src={image} alt="Your photo" className="h-full w-full object-cover" />
        ) : (
          <>
            <Camera className="h-10 w-10 text-muted-foreground" />
            <span className="mt-2 text-sm text-muted-foreground">Tap to upload your photo</span>
          </>
        )}
        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
      </label>

      {image && (
        <div className="mt-6 space-y-3 animate-fade-in">
          <div className="rounded-lg bg-card p-4 shadow-sm text-center">
            <p className="text-sm text-muted-foreground">Virtual try-on will be powered by AI backend</p>
            <p className="text-xs text-muted-foreground mt-1">This feature is coming soon</p>
          </div>
          <Button className="w-full rounded-full gap-2">
            <Upload className="h-4 w-4" /> Try On Outfit
          </Button>
        </div>
      )}
    </div>
  );
}
