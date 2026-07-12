import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Scan,
  User,
  Palette,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { cn } from "@/lib/utils";
import { auth, db } from "@/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { analyzeBodyTypeFile, analyzeSkinToneFile } from "@/api/analysis";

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
  light:        { label: "Light",        swatch: "#f5deb3" },
  medium_light: { label: "Medium-Light", swatch: "#d4a574" },
  medium:       { label: "Medium",       swatch: "#c68642" },
  medium_deep:  { label: "Medium-Deep",  swatch: "#8d5524" },
  deep:         { label: "Deep",         swatch: "#4a2912" },
};

// ─── Saved Value Badges ───────────────────────────────────────────────────────

function BodyTypeBadge({ value }: { value: string }) {
  const info = bodyTypeLabels[value];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-accent/50 px-3 py-1 text-xs font-medium text-foreground">
      {info?.emoji ?? "🔍"} {info?.label ?? value}
    </span>
  );
}

function SkinToneBadge({ tone, undertone }: { tone: string; undertone?: string }) {
  const toneInfo = skinToneLabels[tone];
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {toneInfo && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-accent/50 px-3 py-1 text-xs font-medium text-foreground">
          <span
            className="h-3 w-3 rounded-full border border-black/10 shrink-0"
            style={{ background: toneInfo.swatch }}
          />
          {toneInfo.label}
        </span>
      )}
      {undertone && (
        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {undertone.charAt(0).toUpperCase() + undertone.slice(1)} undertone
        </span>
      )}
    </span>
  );
}

// ─── Re-upload Zone ───────────────────────────────────────────────────────────

function UploadZone({
  preview,
  sublabel,
  state,
  onChange,
  result,
  resultNode,
}: {
  preview: string | null;
  sublabel: string;
  state: AnalysisState;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  result: BodyResult | SkinResult | null;
  resultNode: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label
        className={cn(
          "relative flex h-32 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed overflow-hidden transition-all duration-200",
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
            <Camera className="h-7 w-7 text-muted-foreground" />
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

        <input type="file" hidden accept="image/*" onChange={onChange} disabled={state === "analysing"} />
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
            <span className="flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Detecting…</span>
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

export default function EditProfile() {
  const navigate = useNavigate();

  // Form fields
  const [name, setName]                     = useState("");
  const [email, setEmail]                   = useState("");
  const [gender, setGender]                 = useState("");
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [loading, setLoading]   = useState(false);
  const [fetching, setFetching] = useState(true);

  // Saved analysis values from Firestore
  const [savedBodyType, setSavedBodyType]   = useState<string | null>(null);
  const [savedSkinTone, setSavedSkinTone]   = useState<string | null>(null);
  const [savedUndertone, setSavedUndertone] = useState<string | null>(null);

  // New file uploads
  const [bodyFile, setBodyFile]     = useState<File | null>(null);
  const [skinFile, setSkinFile]     = useState<File | null>(null);
  const [bodyPreview, setBodyPreview] = useState<string | null>(null);
  const [skinPreview, setSkinPreview] = useState<string | null>(null);

  // Analysis state
  const [bodyState, setBodyState]   = useState<AnalysisState>("idle");
  const [skinState, setSkinState]   = useState<AnalysisState>("idle");
  const [bodyResult, setBodyResult] = useState<BodyResult | null>(null);
  const [skinResult, setSkinResult] = useState<SkinResult | null>(null);

  // ── Load saved profile ──────────────────────────────────────────────────
  useEffect(() => {
    const fetchProfile = async () => {
      const user = auth.currentUser;
      if (!user) return;
      setEmail(user.email || "");
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) {
          const d = snap.data();
          setName(d.name || user.displayName || "");
          setGender(d.gender || "");
          setSelectedStyles(d.styles || []);
          setBodyPreview(d.bodyImage || null);
          setSkinPreview(d.skinImage || null);
          setSavedBodyType(d.bodyType || null);
          setSavedSkinTone(d.skinTone || null);
          setSavedUndertone(d.skinUndertone || null);
        } else {
          setName(user.displayName || "");
        }
      } finally {
        setFetching(false);
      }
    };
    fetchProfile();
  }, []);

  const toggleStyle = (style: string) =>
    setSelectedStyles((prev) =>
      prev.includes(style) ? prev.filter((s) => s !== style) : [...prev, style]
    );

  // ── Body upload + re-analysis ─────────────────────────────────────────────
  const handleBodyUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      if (result.detected && result.body_silhouette_hint) setSavedBodyType(result.body_silhouette_hint);
    } catch (err: any) {
      setBodyResult({ detected: false, message: err?.message || "Analysis failed. Please try again." });
      setBodyState("error");
    }
  }, [gender]);

  // ── Skin upload + re-analysis ─────────────────────────────────────────────
  const handleSkinUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      if (result.detected) {
        if (result.lightness_category) setSavedSkinTone(result.lightness_category);
        if (result.undertone_hint)     setSavedUndertone(result.undertone_hint);
      }
    } catch (err: any) {
      setSkinResult({ detected: false, message: err?.message || "Analysis failed. Please try again." });
      setSkinState("error");
    }
  }, []);

  // ── Cloudinary with base64 fallback ────────────────────────────────────
  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload  = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const safeUpload = async (file: File | null, preview: string | null): Promise<string | null> => {
    if (!file) return null;
    try { return await uploadToCloudinary(file); }
    catch { return preview ?? (await fileToDataUrl(file)); }
  };

  // ── Save ──────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;
    try {
      setLoading(true);
      const [newBodyUrl, newSkinUrl] = await Promise.all([
        safeUpload(bodyFile, bodyPreview),
        safeUpload(skinFile, skinPreview),
      ]);

      const update: Record<string, any> = { name, email, gender, styles: selectedStyles, updatedAt: new Date() };

      if (newBodyUrl !== null) {
        update.bodyImage       = newBodyUrl;
        update.bodyType        = bodyResult?.detected ? (bodyResult.body_silhouette_hint ?? null) : savedBodyType;
        update.bodyTypeMetrics = bodyResult?.metrics ?? null;
      }
      if (newSkinUrl !== null) {
        update.skinImage      = newSkinUrl;
        update.skinTone       = skinResult?.detected ? (skinResult.lightness_category ?? null) : savedSkinTone;
        update.skinUndertone  = skinResult?.detected ? (skinResult.undertone_hint ?? null)     : savedUndertone;
        update.skinLabMedians = skinResult?.lab_medians ?? null;
      }

      await setDoc(doc(db, "users", user.uid), update, { merge: true });
      navigate("/settings");
    } catch (error: any) {
      console.error(error);
      alert(error.message || "Failed to save. Please try again.");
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
      <span className="flex items-center gap-1.5 font-medium text-green-800">
        {info?.emoji ?? "🔍"} {info?.label ?? key}
        <span className="font-normal text-green-700">— {bodyResult.notes}</span>
      </span>
    );
  })();

  const skinResultNode = (() => {
    if (!skinResult?.detected) return null;
    const tone    = skinToneLabels[skinResult.lightness_category ?? ""];
    const undertone = skinResult.undertone_hint ?? "";
    return (
      <span className="flex flex-wrap items-center gap-1.5 font-medium text-green-800">
        {tone && (
          <>
            <span className="h-3 w-3 rounded-full border border-black/10 shrink-0" style={{ background: tone.swatch }} />
            {tone.label}
          </>
        )}
        {undertone && <span className="font-normal text-green-700">· {undertone} undertone</span>}
      </span>
    );
  })();

  // ── Render ────────────────────────────────────────────────────────────────
  if (fetching) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="px-6 pt-8 pb-8">

      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>
        <h1 className="text-xl font-bold text-foreground">Edit Profile</h1>
      </div>

      <form className="space-y-5" onSubmit={handleSubmit}>

        {/* NAME */}
        <div className="space-y-1.5">
          <Label>Name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg" />
        </div>

        {/* EMAIL */}
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input value={email} disabled className="rounded-lg opacity-70" />
        </div>

        {/* GENDER */}
        <div className="space-y-1.5">
          <Label>Gender</Label>
          <Select value={gender} onValueChange={setGender}>
            <SelectTrigger className="rounded-lg">
              <SelectValue placeholder="Select gender" />
            </SelectTrigger>
            <SelectContent>
              {["female", "male", "prefer not to say"].map((g) => (
                <SelectItem key={g} value={g}>
                  {g.charAt(0).toUpperCase() + g.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* ── BODY TYPE ──────────────────────────────────────────────────── */}
        <div className="rounded-lg border border-border bg-card p-4 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Body Type</span>
          </div>

          {/* Saved value */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Detected:</span>
            {savedBodyType
              ? <BodyTypeBadge value={savedBodyType} />
              : <span className="text-xs text-muted-foreground italic">Not yet detected</span>
            }
          </div>

          {/* Re-upload */}
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <RefreshCw className="h-3 w-3" /> Upload new photo to re-detect
            </p>
            <UploadZone
              preview={bodyFile ? bodyPreview : null}
              sublabel="Upload full-body standing photo"
              state={bodyState}
              onChange={handleBodyUpload}
              result={bodyResult}
              resultNode={bodyResultNode}
            />
          </div>
        </div>

        {/* ── SKIN TONE ──────────────────────────────────────────────────── */}
        <div className="rounded-lg border border-border bg-card p-4 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Skin Tone</span>
          </div>

          {/* Saved value */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs text-muted-foreground">Detected:</span>
            {savedSkinTone
              ? <SkinToneBadge tone={savedSkinTone} undertone={savedUndertone ?? undefined} />
              : <span className="text-xs text-muted-foreground italic">Not yet detected</span>
            }
          </div>

          {/* Re-upload */}
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <RefreshCw className="h-3 w-3" /> Upload new photo to re-detect
            </p>
            <UploadZone
              preview={skinFile ? skinPreview : null}
              sublabel="Upload clear face / skin close-up"
              state={skinState}
              onChange={handleSkinUpload}
              result={skinResult}
              resultNode={skinResultNode}
            />
          </div>
        </div>

        {/* STYLE */}
        <div className="space-y-2">
          <Label>Preferred Styles</Label>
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

        {/* SAVE */}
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
            "Save Changes"
          )}
        </Button>

      </form>
    </div>
  );
}