// Writes server/catalog.json: every lesson and lab mission with its XP.
// The API uses it to accept only real items and to award the right XP.
// Run with: npx tsx scripts/build-catalog.ts
import { writeFileSync } from "node:fs";
import { getAllArticles } from "@/data/curriculum";
import { LABS } from "@/lib/labs/labs";

const items: Record<string, number> = {};
for (const a of getAllArticles()) items[`a:${a.slug}`] = a.xp;
for (const l of LABS) for (const m of l.missions) items[`m:${l.id}:${m.id}`] = m.xp;
const catalog = { labs: LABS.map((l) => l.id), items };

writeFileSync(new URL("../server/catalog.json", import.meta.url), JSON.stringify(catalog, null, 1) + "\n");
console.log(`catalog: ${Object.keys(items).length} items, ${catalog.labs.length} labs`);
