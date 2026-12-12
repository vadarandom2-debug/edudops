"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { usePathname } from "next/navigation";
import { countPageView } from "@/lib/views";

// "👁 12,345 views": counts each page opened, hidden until the count arrives (and on builds without the API).
export default function ViewCount({ className, prefix }: { className?: string; prefix?: string }) {
  const [views, setViews] = useState<number | null>(null);
  const path = usePathname();
  useEffect(() => {
    let live = true;
    countPageView(path).then((v) => { if (live && v !== null) setViews(v); });
    return () => { live = false; };
  }, [path]);
  if (views === null) return null;
  return (
    <>{prefix}<span className={className} title="Total page views" style={{ whiteSpace: "nowrap" }}>
      <Eye size={14} aria-hidden style={{ verticalAlign: "-2px", marginRight: 6 }} />
      {views.toLocaleString("en-IN")} views
    </span></>
  );
}
