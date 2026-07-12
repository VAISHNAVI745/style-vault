import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Scan,
  User,
  Palette,
} from "lucide-react";

import { uploadToCloudinary } from "@/lib/cloudinary";
import { analyzeBodyTypeFile, analyzeSkinToneFile } from "@/api/analysis";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "@/firebase";

// ─── Types ────────────────────────────────────────────────────────────────────

interface BodyResult {
  detected: boolean;
  message?: string;
  body_silhouette_hint?: string;
  notes?: string;
  metrics?: {
    shoulder_to_hip_ratio?: number;
    shoulder_width_norm?: number;
    hip_width_norm?: number;
  };
}

interface SkinResult {
  detected: boolean;
  message?: string;
  lightness_category?: string;
  undertone_hint?: string;
  lab_medians?: { L: number; a: number; b: number };
}

type AnalysisState = "idle" | "analysing" | "done" | "error";

// ─── Constants ────────────────────────────────────────────────────────────────

const styleOptions = [
  "Casual", "Streetwear", "Formal", "Chic",
  "Bohemian", "Minimalist", "Vintage", "Athleisure",
];

const bodyTypeLabels: Record<string, { label: string; emoji: string }> = {
  // Female body types
  inverted_triangle: { label: "Inverted Triangle", emoji: "🔺" },
  rectangle: { label: "Rectangle", emoji: "▬" },
  hourglass: { label: "Hourglass", emoji: "⏳" },
  pear: { label: "Pear", emoji: "🍐" },
  // Male body types
  trapezoid: { label: "Trapezoid", emoji: "🔷" },
  triangle: { label: "Triangle", emoji: "🔻" },
  // Legacy fallback
  balanced: { label: "Balanced", emoji: "⚖️" },
};

const skinToneLabels: Record<string, { label: string; swatch: string }> = {
  light: { label: "Light", swatch: "#f5deb3" },
  medium_light: { label: "Medium-Light", swatch: "#d4a574" },
  medium: { label: "Medium", swatch: "#c68642" },
  medium_deep: { label: "Medium-Deep", swatch: "#8d5524" },
  deep: { label: "Deep", swatch: "#4a2912" },
};

// ─── Upload Zone ──────────────────────────────────────────────────────────────

function UploadZone({
  preview,
  sublabel,
  icon: Icon,
  state,
  onChange,
  result,
  resultNode,
}: {
  preview: string | null;
  sublabel: string;
  icon: React.ElementType;
  state: AnalysisState;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  result: BodyResult | SkinResult | null;
  resultNode: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label
        className={cn(
          "relative flex h-36 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed overflow-hidden transition-all duration-200",
          state === "analysing"
            ? "border-primary/60 bg-accent/30"
            : preview
              ? "border-transparent"
              : "border-border bg-muted/50 hover:bg-muted"
        )}
      >
        {preview ? (
          <img src={preview} className="h-full w-full object-cover" alt="preview" />
        ) : (
          <>
            <Icon className="h-8 w-8 text-muted-foreground" />
            <span className="mt-1 text-xs text-muted-foreground">{sublabel}</span>
          </>
        )}

        {/* Scanning overlay */}
        {state === "analysing" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
            <div className="relative">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <Scan className="absolute inset-0 m-auto h-4 w-4 text-primary" />
            </div>
            <span className="mt-2 text-xs font-medium text-primary animate-pulse">
              Analysing…
            </span>
          </div>
        )}

        {/* Done tick */}
        {state === "done" && result?.detected && (
          <div className="absolute top-2 right-2 rounded-full bg-green-500 p-0.5 shadow-sm">
            <CheckCircle2 className="h-4 w-4 text-white" />
          </div>
        )}

        <input
          type="file"
          hidden
          accept="image/*"
          onChange={onChange}
          disabled={state === "analysing"}
        />
      </label>

      {/* Result pill */}
      {state !== "idle" && (
        <div
          className={cn(
            "rounded-lg border px-3 py-2 text-xs transition-all animate-in fade-in slide-in-from-bottom-1",
            state === "analysing" && "border-border bg-muted text-muted-foreground",
            state === "done" && result?.detected && "border-green-200 bg-green-50 text-green-800",
            state === "done" && !result?.detected && "border-yellow-200 bg-yellow-50 text-yellow-800",
            state === "error" && "border-destructive/30 bg-destructive/5 text-destructive"
          )}
        >
          {state === "analysing" && (
            <span className="flex items-center gap-1.5">
              <Loader2 className="h-3 w-3 animate-spin" /> Detecting…
            </span>
          )}
          {state === "done" && !result?.detected && (
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {result?.message ?? "Detection failed. Try another photo."}
            </span>
          )}
          {state === "done" && result?.detected && resultNode}
          {state === "error" && (
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {result?.message || "Analysis failed. Check your connection."}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ProfileSetup() {
  const navigate = useNavigate();

  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [bodyFile, setBodyFile] = useState<File | null>(null);
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [bodyPreview, setBodyPreview] = useState<string | null>(null);
  const [skinPreview, setSkinPreview] = useState<string | null>(null);
  const [gender, setGender] = useState("");
  const [loading, setLoading] = useState(false);

  const [bodyState, setBodyState] = useState<AnalysisState>("idle");
  const [skinState, setSkinState] = useState<AnalysisState>("idle");
  const [bodyResult, setBodyResult] = useState<BodyResult | null>(null);
  const [skinResult, setSkinResult] = useState<SkinResult | null>(null);

  const toggleStyle = (style: string) =>
    setSelectedStyles((prev) =>
      prev.includes(style) ? prev.filter((s) => s !== style) : [...prev, style]
    );

  // ── Body upload + analysis ────────────────────────────────────────────────
  const handleBodyUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setBodyFile(file);
      setBodyPreview(URL.createObjectURL(file));
      setBodyState("analysing");
      setBodyResult(null);
      try {
        const result: BodyResult = await analyzeBodyTypeFile(file, gender);
        setBodyResult(result);
        setBodyState("done");
      } catch (err: any) {
        setBodyResult({ detected: false, message: err?.message || "Analysis failed. Please try again." });
        setBodyState("error");
      }
    },
    [gender]
  );

  // ── Skin upload + analysis ────────────────────────────────────────────────
  const handleSkinUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setSkinFile(file);
      setSkinPreview(URL.createObjectURL(file));
      setSkinState("analysing");
      setSkinResult(null);
      try {
        const result: SkinResult = await analyzeSkinToneFile(file);
        setSkinResult(result);
        setSkinState("done");
      } catch (err: any) {
        setSkinResult({ detected: false, message: err?.message || "Analysis failed. Please try again." });
        setSkinState("error");
      }
    },
    []
  );

  // ── Cloudinary with base64 fallback ──────────────────────────────────────
  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const safeUpload = async (file: File | null, preview: string | null): Promise<string> => {
    if (!file) return "";
    try {
      return await uploadToCloudinary(file);
    } catch {
      return preview ?? (await fileToDataUrl(file));
    }
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) { alert("User not logged in"); return; }
    if (!gender) { alert("Please select gender"); return; }

    try {
      setLoading(true);

      const [bodyUrl, skinUrl] = await Promise.all([
        safeUpload(bodyFile, bodyPreview),
        safeUpload(skinFile, skinPreview),
      ]);

      await setDoc(
        doc(db, "users", user.uid),
        {
          uid: user.uid, name: user.displayName || "", email: user.email || "",
          gender, styles: selectedStyles,
          bodyImage: bodyUrl, skinImage: skinUrl,
          bodyType: bodyResult?.detected ? (bodyResult.body_silhouette_hint ?? null) : null,
          bodyTypeMetrics: bodyResult?.metrics ?? null,
          skinTone: skinResult?.detected ? (skinResult.lightness_category ?? null) : null,
          skinUndertone: skinResult?.detected ? (skinResult.undertone_hint ?? null) : null,
          skinLabMedians: skinResult?.lab_medians ?? null,
          profileCompleted: true,
          createdAt: new Date(), updatedAt: new Date(),
        },
        { merge: true }
      );

      navigate("/dashboard", { replace: true });
    } catch (error: any) {
      console.error(error);
      alert(error?.message || "Failed to save profile.");
    } finally {
      setLoading(false);
    }
  };

  // ── Result nodes ──────────────────────────────────────────────────────────
  const bodyResultNode = (() => {
    if (!bodyResult?.detected) return null;
    const key = bodyResult.body_silhouette_hint ?? "";
    const info = bodyTypeLabels[key];
    return (
      <span className="flex items-center gap-1.5 font-medium">
        <span>{info?.emoji ?? "🔍"}</span>
        <span>{info?.label ?? key}</span>
        <span className="font-normal text-muted-foreground">— {bodyResult.notes}</span>
      </span>
    );
  })();

  const skinResultNode = (() => {
    if (!skinResult?.detected) return null;
    const tone = skinToneLabels[skinResult.lightness_category ?? ""];
    const undertone = skinResult.undertone_hint ?? "";
    return (
      <span className="flex flex-wrap items-center gap-2">
        {tone && (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span
              className="h-3 w-3 rounded-full border border-black/10 shrink-0"
              style={{ background: tone.swatch }}
            />
            {tone.label}
          </span>
        )}
        {undertone && (
          <span className="text-muted-foreground">
            · {undertone.charAt(0).toUpperCase() + undertone.slice(1)} undertone
          </span>
        )}
      </span>
    );
  })();

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 py-8">
      <div className="w-full max-w-sm space-y-6 rounded-lg bg-card p-8 shadow-sm">

        {/* Header */}
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground">Personalize Your Style</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Help us curate your wardrobe
          </p>
        </div>

        <form className="space-y-5" onSubmit={handleSubmit}>

          {/* GENDER */}
          <div className="space-y-1.5">
            <Label>Gender</Label>
            <Select onValueChange={setGender}>
              <SelectTrigger className="rounded-lg">
                <SelectValue placeholder="Select gender" />
              </SelectTrigger>
              <SelectContent>
                {["Female", "Male", "Prefer not to say"].map((o) => (
                  <SelectItem key={o} value={o.toLowerCase()}>{o}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* BODY TYPE */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" /> Body Type Detection
            </Label>
            <UploadZone
              preview={bodyPreview}
              sublabel="Upload a full-body standing photo"
              icon={Camera}
              state={bodyState}
              onChange={handleBodyUpload}
              result={bodyResult}
              resultNode={bodyResultNode}
            />
          </div>

          {/* SKIN TONE */}
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5" /> Skin Tone Detection
            </Label>
            <UploadZone
              preview={skinPreview}
              sublabel="Upload a clear face / skin close-up"
              icon={Camera}
              state={skinState}
              onChange={handleSkinUpload}
              result={skinResult}
              resultNode={skinResultNode}
            />
          </div>

          {/* STYLE */}
          <div className="space-y-2">
            <Label>Preferred Style</Label>
            <div className="flex flex-wrap gap-2">
              {styleOptions.map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => toggleStyle(style)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs border transition-colors",
                    selectedStyles.includes(style)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:bg-accent/50"
                  )}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>

          {/* SUBMIT */}
          <Button
            type="submit"
            className="w-full rounded-full"
            disabled={loading || bodyState === "analysing" || skinState === "analysing"}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Saving…
              </span>
            ) : (
              "Save Profile"
            )}
          </Button>

        </form>
      </div>
    </div>
  );
}