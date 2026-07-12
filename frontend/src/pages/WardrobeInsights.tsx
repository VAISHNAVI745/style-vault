import { TrendingUp, TrendingDown, Palette, Bookmark, Shirt, Watch, Footprints } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, PieChart, Pie, Cell } from "recharts";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const clothesChartData = [
  { month: "Jan", wears: 42 }, { month: "Feb", wears: 38 }, { month: "Mar", wears: 55 },
  { month: "Apr", wears: 47 }, { month: "May", wears: 60 }, { month: "Jun", wears: 52 },
];

const accessoriesChartData = [
  { month: "Jan", wears: 18 }, { month: "Feb", wears: 22 }, { month: "Mar", wears: 30 },
  { month: "Apr", wears: 25 }, { month: "May", wears: 28 }, { month: "Jun", wears: 20 },
];

const footwearChartData = [
  { month: "Jan", wears: 30 }, { month: "Feb", wears: 28 }, { month: "Mar", wears: 35 },
  { month: "Apr", wears: 32 }, { month: "May", wears: 40 }, { month: "Jun", wears: 38 },
];

const clothesSections = [
  { title: "Most Worn", icon: TrendingUp, items: ["Blue Denim Jacket", "White Sneakers", "Black Midi Skirt"] },
  { title: "Least Worn", icon: TrendingDown, items: ["Green Blazer", "Silk Scarf", "Red Heels"] },
];

const accessoriesSections = [
  { title: "Most Worn", icon: TrendingUp, items: ["Gold Hoop Earrings", "Silver Watch", "Black Tote Bag"] },
  { title: "Least Worn", icon: TrendingDown, items: ["Pearl Necklace", "Silk Scarf", "Beaded Bracelet"] },
];

const footwearSections = [
  { title: "Most Worn", icon: TrendingUp, items: ["White Sneakers", "Black Loafers", "Brown Sandals"] },
  { title: "Least Worn", icon: TrendingDown, items: ["Red Heels", "Rain Boots", "Formal Oxfords"] },
];

const clothesColors = [
  { name: "Black", value: 35, color: "#1a1a1a" },
  { name: "White", value: 25, color: "#f5f5f5" },
  { name: "Blue", value: 20, color: "#3b82f6" },
  { name: "Beige", value: 12, color: "#d4a574" },
  { name: "Red", value: 8, color: "#ef4444" },
];

const accessoriesColors = [
  { name: "Gold", value: 30, color: "#c9a84c" },
  { name: "Silver", value: 28, color: "#a0aec0" },
  { name: "Oxidised", value: 22, color: "#5a5a5a" },
  { name: "Rose Gold", value: 12, color: "#e8a87c" },
  { name: "Pearl", value: 8, color: "#f0ebe3" },
];

const footwearColors = [
  { name: "Black", value: 32, color: "#1a1a1a" },
  { name: "White", value: 28, color: "#f5f5f5" },
  { name: "Brown", value: 22, color: "#8b7355" },
  { name: "Tan", value: 10, color: "#c2956b" },
  { name: "Red", value: 8, color: "#ef4444" },
];

type SectionData = { title: string; icon: typeof TrendingUp; items: string[] };
type ColorData = { name: string; value: number; color: string };

function InsightTab({ chartData, sections, barColor, colorData }: { chartData: typeof clothesChartData; sections: SectionData[]; barColor: string; colorData: ColorData[] }) {
  return (
    <>
      <div className="rounded-lg bg-card p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Monthly Usage</h2>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={chartData}>
            <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(20,8%,50%)" />
            <YAxis tick={{ fontSize: 11 }} stroke="hsl(20,8%,50%)" />
            <Tooltip />
            <Bar dataKey="wears" fill={barColor} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Frequent Colors */}
      <div className="mt-4 rounded-lg bg-card p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Palette className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Frequently Used Colors</h3>
        </div>
        <div className="flex items-center gap-4">
          <ResponsiveContainer width={120} height={120}>
            <PieChart>
              <Pie data={colorData} dataKey="value" cx="50%" cy="50%" outerRadius={50} innerRadius={25}>
                {colorData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} stroke="hsl(var(--card))" strokeWidth={2} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="flex-1 space-y-1.5">
            {colorData.map((c) => (
              <div key={c.name} className="flex items-center gap-2 text-xs">
                <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: c.color, border: c.color === "#f5f5f5" ? "1px solid hsl(var(--border))" : "none" }} />
                <span className="text-muted-foreground">{c.name}</span>
                <span className="ml-auto font-medium text-foreground">{c.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {sections.map(({ title, icon: Icon, items }) => (
          <div key={title} className="rounded-lg bg-card p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <Icon className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            </div>
            <ul className="space-y-1">
              {items.map((item) => <li key={item} className="text-sm text-muted-foreground">• {item}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}

export default function WardrobeInsights() {
  return (
    <div className="px-6 pt-8 pb-4">
      <h1 className="text-xl font-bold text-foreground">Wardrobe Insights</h1>
      <p className="mt-1 text-sm text-muted-foreground">Understand your fashion habits</p>

      <Tabs defaultValue="clothes" className="mt-4">
        <TabsList className="w-full grid grid-cols-3">
          <TabsTrigger value="clothes">Clothes</TabsTrigger>
          <TabsTrigger value="accessories">Accessories</TabsTrigger>
          <TabsTrigger value="footwear">Footwear</TabsTrigger>
        </TabsList>
        <TabsContent value="clothes" className="mt-4">
          <InsightTab chartData={clothesChartData} sections={clothesSections} barColor="hsl(350,60%,72%)" colorData={clothesColors} />
        </TabsContent>
        <TabsContent value="accessories" className="mt-4">
          <InsightTab chartData={accessoriesChartData} sections={accessoriesSections} barColor="hsl(45,70%,60%)" colorData={accessoriesColors} />
        </TabsContent>
        <TabsContent value="footwear" className="mt-4">
          <InsightTab chartData={footwearChartData} sections={footwearSections} barColor="hsl(200,50%,60%)" colorData={footwearColors} />
        </TabsContent>
      </Tabs>

      <div className="mt-6">
        <Button asChild className="w-full rounded-full gap-2">
          <Link to="/saved-outfits"><Bookmark className="h-4 w-4" /> View Saved Outfits</Link>
        </Button>
      </div>
    </div>
  );
}
