import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Landing from "./pages/Landing";
import Signup from "./pages/Signup";
import Login from "./pages/Login";
import ProfileSetup from "./pages/ProfileSetup";

import Dashboard from "./pages/Dashboard";
import AddItem from "./pages/AddItem";
import EditClothing from "./pages/EditClothing";
import EditAccessory from "./pages/EditAccessory";
import EditFootwear from "./pages/EditFootwear";
import MyWardrobe from "./pages/MyWardrobe";
import WardrobeCategory from "./pages/WardrobeCategory";
import OutfitRecommendation from "./pages/OutfitRecommendation";
import SavedOutfits from "./pages/SavedOutfits";
import WardrobeInsights from "./pages/WardrobeInsights";

import SettingsPage from "./pages/SettingsPage";
import EditProfile from "./pages/settings/EditProfile";
import ChangePassword from "./pages/settings/ChangePassword";

import VirtualTryOn from "./pages/VirtualTryOn";

import AppLayout from "./components/AppLayout";
import NotFound from "./pages/NotFound";
import ProtectedRoute from "./components/ProtectedRoute";

const App = () => {
  console.log("Cloud Name:", import.meta.env.VITE_CLOUDINARY_CLOUD_NAME);
  console.log("Preset:", import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET);

  return (
    <TooltipProvider>
      <Toaster />
      <Sonner />

      <BrowserRouter>
        <Routes>

          {/* 🔓 PUBLIC ROUTES */}
          <Route path="/" element={<Landing />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/login" element={<Login />} />
          <Route path="/profile-setup" element={<ProfileSetup />} />

          {/* 🔒 PROTECTED ROUTES (WRAPPED) */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/add-item" element={<AddItem />} />
            <Route path="/edit-clothing/:id" element={<EditClothing />} />
            <Route path="/edit-accessory/:id" element={<EditAccessory />} />
            <Route path="/edit-footwear/:id" element={<EditFootwear />} />
            <Route path="/wardrobe" element={<MyWardrobe />} />
            <Route path="/wardrobe/:type/:category" element={<WardrobeCategory />} />
            <Route path="/outfit" element={<OutfitRecommendation />} />
            <Route path="/saved-outfits" element={<SavedOutfits />} />
            <Route path="/insights" element={<WardrobeInsights />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/profile" element={<EditProfile />} />
            <Route path="/settings/password" element={<ChangePassword />} />
            <Route path="/virtual-tryon" element={<VirtualTryOn />} />
          </Route>

          {/* ❌ 404 */}
          <Route path="*" element={<NotFound />} />

        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  );
};

export default App;