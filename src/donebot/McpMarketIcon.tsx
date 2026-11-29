import { useState } from "react";
import {
  Blocks,
  BookOpen,
  Briefcase,
  Coffee,
  Landmark,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Terminal,
  Video,
} from "lucide-react";
import { cn } from "@/lib/cn";

interface IconTheme {
  bg: string;
  fg: string;
  glyph: "amap" | "feishu" | "miaoshou" | "travel" | "office" | "ecommerce" | "life" | "learning" | "media" | "finance" | "devops" | "default";
}

function resolveTheme(iconKey?: string, slug?: string): IconTheme {
  const key = (iconKey || slug || "").toLowerCase();
  if (key.includes("amap") || key.includes("gaode") || key.includes("map")) {
    return { bg: "bg-sky-500/14 ring-1 ring-inset ring-sky-500/25", fg: "text-sky-600 dark:text-sky-400", glyph: "amap" };
  }
  if (key.includes("feishu") || key.includes("lark")) {
    return { bg: "bg-teal-500/14 ring-1 ring-inset ring-teal-500/25", fg: "text-teal-600 dark:text-teal-400", glyph: "feishu" };
  }
  if (key.includes("miaoshou") || key.includes("erp")) {
    return { bg: "bg-orange-500/14 ring-1 ring-inset ring-orange-500/25", fg: "text-orange-600 dark:text-orange-400", glyph: "miaoshou" };
  }
  if (key.includes("travel")) {
    return { bg: "bg-sky-500/12", fg: "text-sky-600 dark:text-sky-400", glyph: "travel" };
  }
  if (key.includes("office")) {
    return { bg: "bg-indigo-500/12", fg: "text-indigo-600 dark:text-indigo-400", glyph: "office" };
  }
  if (key.includes("ecommerce") || key.includes("shop")) {
    return { bg: "bg-orange-500/12", fg: "text-orange-600 dark:text-orange-400", glyph: "ecommerce" };
  }
  if (key.includes("life")) {
    return { bg: "bg-emerald-500/12", fg: "text-emerald-600 dark:text-emerald-400", glyph: "life" };
  }
  if (key.includes("learning") || key.includes("note")) {
    return { bg: "bg-violet-500/12", fg: "text-violet-600 dark:text-violet-400", glyph: "learning" };
  }
  if (key.includes("media")) {
    return { bg: "bg-pink-500/12", fg: "text-pink-600 dark:text-pink-400", glyph: "media" };
  }
  if (key.includes("finance")) {
    return { bg: "bg-amber-500/12", fg: "text-amber-600 dark:text-amber-400", glyph: "finance" };
  }
  if (key.includes("devops") || key.includes("dev")) {
    return { bg: "bg-slate-500/14", fg: "text-slate-600 dark:text-slate-300", glyph: "devops" };
  }
  return { bg: "bg-accent/12 ring-1 ring-inset ring-accent/20", fg: "text-accent", glyph: "default" };
}

function Glyph({ kind, size }: { kind: IconTheme["glyph"]; size: number }) {
  switch (kind) {
    case "amap":
    case "travel":
      return <MapPin size={size} aria-hidden="true" />;
    case "feishu":
      return <MessageSquare size={size} aria-hidden="true" />;
    case "miaoshou":
    case "ecommerce":
      return <ShoppingBag size={size} aria-hidden="true" />;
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
        validUrl ? "border border-hairline/70 bg-raised" : `${theme.bg} ${theme.fg}`,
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
