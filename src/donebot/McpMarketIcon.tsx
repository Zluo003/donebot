import { useState } from "react";
import {
  BarChart3,
  Bell,
  Blocks,
  BookMarked,
  BookOpen,
  Box,
  Briefcase,
  CalendarDays,
  ChefHat,
  Clapperboard,
  Coffee,
  Database,
  FileText,
  Film,
  Flame,
  FolderOpen,
  GitBranch,
  GraduationCap,
  Home,
  Hotel,
  Landmark,
  Layers,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  Palette,
  PieChart,
  Plane,
  Scissors,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  TrainFront,
  TrendingUp,
  Video,
  Wand2,
  Webhook,
} from "lucide-react";
import { cn } from "@/lib/cn";

type Tone = "accent" | "success" | "warning" | "danger" | "neutral";

const TONE_CLASS: Record<Tone, string> = {
  accent: "bg-accent/12 text-accent-text ring-1 ring-inset ring-accent/20",
  success: "bg-success/12 text-success ring-1 ring-inset ring-success/20",
  warning: "bg-warning/12 text-warning ring-1 ring-inset ring-warning/20",
  danger: "bg-danger/12 text-danger ring-1 ring-inset ring-danger/20",
  neutral: "bg-control text-ink ring-1 ring-inset ring-hairline/60",
};

type GlyphKind =
  | "amap"
  | "feishu"
  | "miaoshou"
  | "qianchuan"
  | "mijia"
  | "fliggy"
  | "rollinggo"
  | "kuaidi100"
  | "train"
  | "cook"
  | "calendar"
  | "wechat-push"
  | "im-webhook"
  | "bocha"
  | "trends"
  | "jina"
  | "tikhub"
  | "market-quote"
  | "tushare"
  | "yuque"
  | "flomo"
  | "siyuan"
  | "obsidian"
  | "anki"
  | "academic"
  | "echarts"
  | "github"
  | "dreamina"
  | "douyin"
  | "libtv"
  | "tapnow"
  | "jianying"
  | "davinci"
  | "blender"
  | "creative"
  | "travel"
  | "office"
  | "ecommerce"
  | "life"
  | "learning"
  | "media"
  | "finance"
  | "devops"
  | "default";

interface IconTheme {
  tone: Tone;
  glyph: GlyphKind;
}

function resolveTheme(iconKey?: string, slug?: string): IconTheme {
  const key = `${iconKey || ""} ${slug || ""}`.toLowerCase();
  if (key.includes("amap") || key.includes("gaode")) return { tone: "accent", glyph: "amap" };
  if (key.includes("feishu") || key.includes("lark")) return { tone: "accent", glyph: "feishu" };
  if (key.includes("miaoshou") || key.includes("erp")) return { tone: "warning", glyph: "miaoshou" };
  if (key.includes("qianchuan")) return { tone: "danger", glyph: "qianchuan" };
  if (key.includes("mijia") || key.includes("xiaomi")) return { tone: "success", glyph: "mijia" };
  if (key.includes("fliggy") || key.includes("flyai")) return { tone: "warning", glyph: "fliggy" };
  if (key.includes("rollinggo")) return { tone: "accent", glyph: "rollinggo" };
  if (key.includes("kuaidi")) return { tone: "warning", glyph: "kuaidi100" };
  if (key.includes("train") || key.includes("12306")) return { tone: "accent", glyph: "train" };
  if (key.includes("utensils") || key.includes("cook")) return { tone: "warning", glyph: "cook" };
  if (key.includes("calendar")) return { tone: "success", glyph: "calendar" };
  if (key.includes("wechat-push")) return { tone: "success", glyph: "wechat-push" };
  if (key.includes("webhook")) return { tone: "accent", glyph: "im-webhook" };
  if (key.includes("bocha")) return { tone: "accent", glyph: "bocha" };
  if (key.includes("trend")) return { tone: "danger", glyph: "trends" };
  if (key.includes("jina")) return { tone: "accent", glyph: "jina" };
  if (key.includes("tikhub")) return { tone: "danger", glyph: "tikhub" };
  if (key.includes("douyin")) return { tone: "danger", glyph: "douyin" };
  if (key.includes("market-quote")) return { tone: "danger", glyph: "market-quote" };
  if (key.includes("tushare")) return { tone: "warning", glyph: "tushare" };
  if (key.includes("yuque")) return { tone: "success", glyph: "yuque" };
  if (key.includes("flomo")) return { tone: "success", glyph: "flomo" };
  if (key.includes("siyuan")) return { tone: "accent", glyph: "siyuan" };
  if (key.includes("obsidian")) return { tone: "neutral", glyph: "obsidian" };
  if (key.includes("anki")) return { tone: "accent", glyph: "anki" };
  if (key.includes("academic") || key.includes("paper")) return { tone: "accent", glyph: "academic" };
  if (key.includes("echarts") || key.includes("chart")) return { tone: "warning", glyph: "echarts" };
  if (key.includes("github")) return { tone: "neutral", glyph: "github" };
  if (key.includes("dreamina")) return { tone: "accent", glyph: "dreamina" };
  if (key.includes("libtv")) return { tone: "danger", glyph: "libtv" };
  if (key.includes("tapnow")) return { tone: "accent", glyph: "tapnow" };
  if (key.includes("jianying") || key.includes("capcut")) return { tone: "neutral", glyph: "jianying" };
  if (key.includes("davinci") || key.includes("resolve")) return { tone: "danger", glyph: "davinci" };
  if (key.includes("blender")) return { tone: "warning", glyph: "blender" };
  if (key.includes("creative") || key.includes("palette")) return { tone: "accent", glyph: "creative" };

  if (key.includes("travel") || key.includes("map")) return { tone: "accent", glyph: "travel" };
  if (key.includes("office")) return { tone: "accent", glyph: "office" };
  if (key.includes("ecommerce") || key.includes("shop")) return { tone: "warning", glyph: "ecommerce" };
  if (key.includes("life")) return { tone: "success", glyph: "life" };
  if (key.includes("learning") || key.includes("note")) return { tone: "success", glyph: "learning" };
  if (key.includes("media")) return { tone: "danger", glyph: "media" };
  if (key.includes("finance")) return { tone: "warning", glyph: "finance" };
  if (key.includes("devops") || key.includes("dev")) return { tone: "neutral", glyph: "devops" };
  return { tone: "accent", glyph: "default" };
}

function Glyph({ kind, size }: { kind: GlyphKind; size: number }) {
  switch (kind) {
    case "amap":
    case "travel":
      return <MapPin size={size} aria-hidden="true" />;
    case "feishu":
      return <MessageSquare size={size} aria-hidden="true" />;
    case "miaoshou":
    case "ecommerce":
      return <ShoppingBag size={size} aria-hidden="true" />;
    case "qianchuan":
      return <Megaphone size={size} aria-hidden="true" />;
    case "mijia":
      return <Home size={size} aria-hidden="true" />;
    case "fliggy":
      return <Plane size={size} aria-hidden="true" />;
    case "rollinggo":
      return <Hotel size={size} aria-hidden="true" />;
    case "kuaidi100":
      return <Package size={size} aria-hidden="true" />;
    case "train":
      return <TrainFront size={size} aria-hidden="true" />;
    case "cook":
      return <ChefHat size={size} aria-hidden="true" />;
    case "calendar":
      return <CalendarDays size={size} aria-hidden="true" />;
    case "wechat-push":
      return <Bell size={size} aria-hidden="true" />;
    case "im-webhook":
      return <Webhook size={size} aria-hidden="true" />;
    case "bocha":
      return <Search size={size} aria-hidden="true" />;
    case "trends":
      return <Flame size={size} aria-hidden="true" />;
    case "jina":
      return <FileText size={size} aria-hidden="true" />;
    case "tikhub":
      return <Clapperboard size={size} aria-hidden="true" />;
    case "douyin":
      return <Video size={size} aria-hidden="true" />;
    case "market-quote":
      return <TrendingUp size={size} aria-hidden="true" />;
    case "tushare":
      return <BarChart3 size={size} aria-hidden="true" />;
    case "yuque":
      return <BookMarked size={size} aria-hidden="true" />;
    case "flomo":
      return <Sparkles size={size} aria-hidden="true" />;
    case "siyuan":
      return <Database size={size} aria-hidden="true" />;
    case "obsidian":
      return <FolderOpen size={size} aria-hidden="true" />;
    case "anki":
      return <Layers size={size} aria-hidden="true" />;
    case "academic":
      return <GraduationCap size={size} aria-hidden="true" />;
    case "echarts":
      return <PieChart size={size} aria-hidden="true" />;
    case "github":
      return <GitBranch size={size} aria-hidden="true" />;
    case "dreamina":
      return <Wand2 size={size} aria-hidden="true" />;
    case "libtv":
      return <Film size={size} aria-hidden="true" />;
    case "tapnow":
      return <Sparkles size={size} aria-hidden="true" />;
    case "jianying":
      return <Scissors size={size} aria-hidden="true" />;
    case "davinci":
      return <SlidersHorizontal size={size} aria-hidden="true" />;
    case "blender":
      return <Box size={size} aria-hidden="true" />;
    case "creative":
      return <Palette size={size} aria-hidden="true" />;
    case "office":
      return <Briefcase size={size} aria-hidden="true" />;
    case "life":
      return <Coffee size={size} aria-hidden="true" />;
    case "learning":
      return <BookOpen size={size} aria-hidden="true" />;
    case "media":
      return <Video size={size} aria-hidden="true" />;
    case "finance":
      return <Landmark size={size} aria-hidden="true" />;
    case "devops":
      return <Terminal size={size} aria-hidden="true" />;
    default:
      return <Blocks size={size} aria-hidden="true" />;
  }
}

export function McpMarketIcon({
  iconKey,
  iconUrl,
  slug,
  name,
  size = 40,
  className,
}: {
  iconKey?: string;
  iconUrl?: string;
  slug?: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = resolveTheme(iconKey, slug);
  const validUrl = !imgFailed && iconUrl && /^https?:\/\//i.test(iconUrl);

  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-xl",
        validUrl ? "border border-hairline/70 bg-raised" : TONE_CLASS[theme.tone],
        className,
      )}
    >
      {validUrl ? (
        <img
          src={iconUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <Glyph kind={theme.glyph} size={Math.round(size * 0.48)} />
      )}
    </div>
  );
}
