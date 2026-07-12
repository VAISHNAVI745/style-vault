import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useState } from "react";

export default function BudgetSettings() {
  const navigate = useNavigate();
  const [budget, setBudget] = useState([5000]);

  return (
    <div className="px-6 pt-8 pb-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="flex items-center justify-center h-8 w-8 rounded-full bg-muted hover:bg-accent/50 transition-colors">
          <ArrowLeft className="h-4 w-4 text-foreground" />
        </button>
        <h1 className="text-xl font-bold text-foreground">Budget Settings</h1>
      </div>
      <div className="rounded-lg bg-card p-5 shadow-sm space-y-4">
        <Label>Monthly Budget: ₹{budget[0].toLocaleString("en-IN")}</Label>
        <Slider value={budget} onValueChange={setBudget} min={0} max={50000} step={500} className="py-2" />
        <p className="text-xs text-muted-foreground">Set your monthly fashion spending limit</p>
      </div>
      <Button className="w-full rounded-full mt-6" onClick={() => navigate(-1)}>Save Budget</Button>
    </div>
  );
}
