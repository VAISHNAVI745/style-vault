import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const notifications = [
  { id: "outfit", label: "Daily Outfit Suggestions", defaultOn: true },
  { id: "wardrobe", label: "Wardrobe Reminders", defaultOn: true },
];

export default function NotificationSettings() {
  const navigate = useNavigate();
  return (
    <div className="px-6 pt-8 pb-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors">
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>
        <h1 className="text-xl font-bold text-foreground">Notifications</h1>
      </div>
      <div className="space-y-4">
        {notifications.map(({ id, label, defaultOn }) => (
          <div key={id} className="flex items-center justify-between rounded-lg bg-card p-4 shadow-sm">
            <Label htmlFor={id} className="text-sm font-medium text-foreground cursor-pointer">{label}</Label>
            <Switch id={id} defaultChecked={defaultOn} />
          </div>
        ))}
      </div>
      <Button className="w-full rounded-full mt-6" onClick={() => navigate(-1)}>Save</Button>
    </div>
  );
}
