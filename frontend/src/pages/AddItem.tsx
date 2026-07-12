import { uploadToCloudinary } from "@/lib/cloudinary";
import { useNavigate } from "react-router-dom";
import {
  Camera, Loader2, Palette, CheckCircle2, AlertCircle, Scan, Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";

import { addDoc, collection } from "firebase/firestore";
import { auth, db } from "@/firebase";
import { extractColorsFile, classifyClothingFile } from "@/api/analysis";
import type { ClassificationResponse } from "@/api/analysis";

// ─── Types ───────────────────────────────────────────────────────────────────

interface ColorInfo {
  name: string;
  rgb: number[];
  hex: string;
  percentage: number;
}

interface ColorResult {
  dominant_colors: string[];
  rgb_values: number[][];
  colors: ColorInfo[];
}

type AnalysisState = "idle" | "running" | "done" | "error";

// ─── Category display helpers ─────────────────────────────────────────────────

const CATEGORY_EMOJI: Record<string, string> = {
  clothes: "👗",
  footwear: "👟",
  accessories: "👜",
};

const CONFIDENCE_COLOR = (conf: number) => {
  if (conf >= 0.8) return "text-green-700 bg-green-50 border-green-200";
  if (conf >= 0.5) return "text-amber-700 bg-amber-50 border-amber-200";
  return "text-slate-600 bg-slate-50 border-slate-200";
};

// ─── Component ───────────────────────────────────────────────────────────────

export default function AddItem() {
  const navigate = useNavigate();

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  // Color extraction state
  const [colorState, setColorState] = useState<AnalysisState>("idle");
  const [colorResult, setColorResult] = useState<ColorResult | null>(null);
  const [colorError, setColorError] = useState<string>("");

  // Classification state
  const [classState, setClassState] = useState<AnalysisState>("idle");
  const [classResult, setClassResult] = useState<ClassificationResponse | null>(null);
  const [classError, setClassError] = useState<string>("");

  const isAnalyzing = colorState === "running" || classState === "running";

  // ── On image select: run BOTH analyses in parallel ─────────────────────────
  const handleImageUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0];
      if (!selectedFile) return;

      setFile(selectedFile);
      setImagePreview(URL.createObjectURL(selectedFile));

      // Reset both
      setColorState("running");
      setColorResult(null);
      setColorError("");
      setClassState("running");
      setClassResult(null);
      setClassError("");

      // Run color extraction + clothing classification in parallel
      const [colorRes, classRes] = await Promise.allSettled([
        extractColorsFile(selectedFile, 5),
        classifyClothingFile(selectedFile),
      ]);

      if (colorRes.status === "fulfilled") {
        setColorResult(colorRes.value as ColorResult);
        setColorState("done");
      } else {
        setColorError((colorRes.reason as Error)?.message || "Color extraction failed");
        setColorState("error");
      }

      if (classRes.status === "fulfilled") {
        setClassResult(classRes.value as ClassificationResponse);
        setClassState("done");
      } else {
        setClassError((classRes.reason as Error)?.message || "Classification failed");
        setClassState("error");
      }
    },
    []
  );

  // ── Save to Firestore ──────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!file) { alert("Please select an image"); return; }
    const user = auth.currentUser;
    if (!user) { alert("Please log in first"); return; }

    try {
      setLoading(true);

      // Upload image
      let imageUrl: string;
      try {
        imageUrl = await uploadToCloudinary(file);
      } catch {
        imageUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }

      // Flatten colors for Firestore (no nested arrays)
      const safeColorDetails = (colorResult?.colors ?? []).map((c) => ({
        name: c.name,
        hex: c.hex,
        percentage: c.percentage,
        rgb: c.rgb.join(","),
      }));

      // Classification data to store
      const classificationData = classResult
        ? {
            category: classResult.top_prediction.category,
            subcategory: classResult.top_prediction.subcategory,
            classConfidence: classResult.top_prediction.confidence,
            classId: classResult.top_prediction.class_id,
            top5: classResult.top_5.map((p) => ({
              category: p.category,
              subcategory: p.subcategory,
              confidence: p.confidence,
            })),
          }
        : null;

      await addDoc(collection(db, "wardrobe"), {
        uid: user.uid,
        imageUrl,
        dominantColors: colorResult?.dominant_colors ?? [],
        colorDetails: safeColorDetails,
        classification: classificationData,
        createdAt: new Date(),
      });

      alert("Item added successfully!");
      navigate("/wardrobe");
    } catch (error: unknown) {
      console.error("FULL ERROR:", error);
      alert((error as Error)?.message || "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-6 pt-8 pb-4">
      <h1 className="text-xl font-bold text-foreground">Add Item</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Upload an image — we'll auto-detect the clothing type and colors
      </p>

      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        {/* Image Upload Zone */}
        <label
          className={cn(
            "relative flex h-64 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed overflow-hidden transition-all duration-200",
            isAnalyzing
              ? "border-primary/60 bg-accent/30"
              : imagePreview
                ? "border-transparent"
                : "border-border bg-muted/50 hover:bg-muted"
          )}
        >
          {imagePreview ? (
            <img src={imagePreview} alt="Uploaded item" className="h-full w-full object-cover" />
          ) : (
            <>
              <Camera className="h-10 w-10 text-muted-foreground" />
              <span className="mt-2 text-sm text-muted-foreground">Tap to upload image</span>
            </>
          )}

          {/* Scanning overlay */}
          {isAnalyzing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
              <div className="relative">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <Scan className="absolute inset-0 m-auto h-4 w-4 text-primary" />
              </div>
              <span className="mt-2 text-xs font-medium text-primary animate-pulse">
                Analysing clothing…
              </span>
            </div>
          )}

          {/* Done badge */}
          {!isAnalyzing && classState === "done" && colorState === "done" && (
            <div className="absolute top-2 right-2 rounded-full bg-green-500 p-0.5 shadow-sm">
              <CheckCircle2 className="h-4 w-4 text-white" />
            </div>
          )}

          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageUpload}
            disabled={isAnalyzing}
          />
        </label>

        {/* ── Classification Result ─────────────────────────────────────── */}
        {classState !== "idle" && (
          <div
            className={cn(
              "rounded-xl border px-4 py-3 text-sm transition-all animate-in fade-in slide-in-from-bottom-1",
              classState === "running" && "border-border bg-muted text-muted-foreground",
              classState === "done"    && "border-primary/20 bg-primary/5",
              classState === "error"   && "border-destructive/30 bg-destructive/5 text-destructive"
            )}
          >
            {classState === "running" && (
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Classifying clothing type…
              </span>
            )}

            {classState === "error" && (
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {classError || "Classification failed."}
              </span>
            )}

            {classState === "done" && classResult && (() => {
              const top = classResult.top_prediction;
              return (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-foreground">AI Classification</span>
                  </div>

                  <div className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium",
                    CONFIDENCE_COLOR(top.confidence)
                  )}>
                    <span>{CATEGORY_EMOJI[top.category] ?? "🏷️"}</span>
                    <span className="capitalize font-bold">{top.subcategory}</span>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ── Color Extraction Result ───────────────────────────────────── */}
        {colorState !== "idle" && (
          <div
            className={cn(
              "rounded-xl border px-4 py-3 text-sm transition-all animate-in fade-in slide-in-from-bottom-1",
              colorState === "running" && "border-border bg-muted text-muted-foreground",
              colorState === "done"    && "border-green-200 bg-green-50 text-green-800",
              colorState === "error"   && "border-destructive/30 bg-destructive/5 text-destructive"
            )}
          >
            {colorState === "running" && (
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Detecting dominant colors…
              </span>
            )}

            {colorState === "error" && (
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {colorError || "Color extraction failed."}
              </span>
            )}

            {colorState === "done" && colorResult && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-green-600" />
                  <span className="font-semibold text-green-800">Dominant Colors</span>
                </div>

                {/* Color bar */}
                <div className="flex gap-1 rounded-md overflow-hidden h-6">
                  {colorResult.colors.map((c, i) => (
                    <div
                      key={i}
                      className="h-full transition-all"
                      style={{
                        backgroundColor: c.hex,
                        width: `${c.percentage}%`,
                        minWidth: "8px",
                      }}
                      title={`${c.name} (${c.percentage}%)`}
                    />
                  ))}
                </div>

                {/* Color chips */}
                <div className="flex flex-wrap gap-1.5">
                  {colorResult.colors.map((c, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-white px-2.5 py-1 text-xs font-medium text-green-800"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: c.hex }}
                      />
                      {c.name}
                      <span className="text-green-600 font-normal">{c.percentage}%</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <Button
          type="submit"
          className="w-full rounded-full"
          disabled={loading || isAnalyzing}
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Uploading…
            </span>
          ) : (
            "Save Item"
          )}
        </Button>
      </form>
    </div>
  );
}