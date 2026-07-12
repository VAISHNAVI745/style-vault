// src/api/analysis.ts
import { getAuth } from "firebase/auth";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function getAuthToken(): Promise<string> {
  const auth = getAuth();
  const user = auth.currentUser;
  if (!user) throw new Error("User not logged in");
  return user.getIdToken();
}

// ─── Skin Tone (URL) ─────────────────────────────────────────────────────────

export async function analyzeSkinTone(secureUrlFromCloudinary: string) {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/analysis/skin-tone`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ image_url: secureUrlFromCloudinary }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

// ─── Skin Tone (File upload – calls MediaPipe directly) ───────────────────────

export async function analyzeSkinToneFile(file: File) {
  const token = await getAuthToken();
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/api/analysis/skin-tone/file`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}

// ─── Body Type (URL) ──────────────────────────────────────────────────────────

export async function analyzeBodyType(secureUrlFromCloudinary: string) {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/analysis/body-type`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ image_url: secureUrlFromCloudinary }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

// ─── Body Type (File upload – calls MediaPipe directly) ───────────────────────

export async function analyzeBodyTypeFile(file: File, gender?: string) {
  const token = await getAuthToken();
  const form = new FormData();
  form.append("file", file);
  const genderParam = gender ? `?gender=${encodeURIComponent(gender)}` : "";
  const res = await fetch(`${API_URL}/api/analysis/body-type/file${genderParam}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}

// ─── Dominant Color Extraction (File upload) ──────────────────────────────────

export async function extractColorsFile(file: File, k: number = 5) {
  const token = await getAuthToken();
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/api/analysis/colors/file?k=${k}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}

// ─── Dominant Color Extraction (URL) ──────────────────────────────────────────

export async function extractColorsUrl(imageUrl: string, k: number = 5) {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/analysis/colors?k=${k}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ image_url: imageUrl }),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}

// ─── Outfit Recommendation (Weather-Aware) ────────────────────────────────────
// The WeatherAPI key lives ONLY on the backend. The frontend just sends
// city + preferences and receives outfit suggestions.

export interface OutfitItem {
  category: string;
  suggestion: string;
  reason: string;
}

export interface WeatherContext {
  city: string;
  temperature: number;
  condition: string;
  weather_category: string;
}

export interface OutfitRecommendationResponse {
  weather: WeatherContext;
  style_tier: string;        // e.g. "Light / Casual"
  style_tier_id: number;     // 0 | 1 | 2
  confidence: number;        // 0-1
  top_wear: OutfitItem;
  bottom_wear: OutfitItem;
  footwear: OutfitItem;
  accessory: OutfitItem;
  outerwear: OutfitItem | null;
  style_tip: string;
  weather_note: string;
  ml_inputs: Record<string, string | number>;
}

export interface OutfitRequest {
  city: string;
  occasion?: string;
  venue?: string;
  crowd?: string;
  color_palette?: string;
  custom_color?: string;
  body_type?: string;
  skin_tone?: string;
}

export async function getOutfitRecommendation(
  request: OutfitRequest
): Promise<OutfitRecommendationResponse> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/outfit/recommend`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(request),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}

// ─── Clothing Classification (StyleVault Keras model — 28 classes) ────────────
// The H5 model lives on the backend; image bytes never leave the server raw.

export interface ClassLabel {
  class_id: number;
  category: string;    // "clothes" | "footwear" | "accessories"
  subcategory: string; // "shirt", "sneakers", "bag", etc.
  confidence: number;  // 0-1
}

export interface ClassificationResponse {
  top_prediction: ClassLabel;
  top_5: ClassLabel[];
  all_predictions: ClassLabel[];
}

/** Classify a clothing image uploaded as a File */
export async function classifyClothingFile(
  file: File
): Promise<ClassificationResponse> {
  const token = await getAuthToken();
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/api/classify/file`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}

/** Classify a clothing image from a public URL (e.g. Cloudinary) */
export async function classifyClothingUrl(
  imageUrl: string
): Promise<ClassificationResponse> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/classify/url`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ image_url: imageUrl }),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(detail?.detail ?? `API error: ${res.status}`);
  }
  return res.json();
}