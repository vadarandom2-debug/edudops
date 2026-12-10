"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { getViews } from "@/lib/views";

// "👁 12,345 views": hidden until the count arrives (and on builds without the API).
export default function ViewCount({ className, prefix }: { className?: string; prefix?: string }) {
  const [views, setViews] = useState<number | null>(null);
  useEffect(() => { getViews().then(setViews); }, []);
  if (views === null) return null;
  return (
    <>{prefix}<span className={className} title="Total site views" style={{ whiteSpace: "nowrap" }}>
      <Eye size={14} aria-hidden style={{ verticalAlign: "-2px", marginRight: 6 }} />
      {views.toLocaleString("en-IN")} views
    </span></>
  );
}
