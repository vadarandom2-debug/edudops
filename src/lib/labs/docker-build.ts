import { L, type Line } from "./types";
import { HUB, MB, contextSize, fmtSize, hex, ignored, splitRef, type DockerState, type Image, type Layer } from "./docker";

type Step = { ins: string; arg: string; raw: string };
type Stage = { name?: string; base: string; steps: Step[]; key: string; layers: Layer[]; user?: string; size: number };

const hashFiles = (s: DockerState, pick: (f: string) => boolean) =>
  hex(Object.entries(s.files).filter(([f]) => pick(f)).map(([f, c]) => f + c).join("|") + ignored(s).join(","), 8);

/** How big (and which cache input) a step is, in the lab's little world. */
function weigh(s: DockerState, st: Stage, step: Step, stages: Stage[]): { size: number; input: string; secs: number } {
  const a = step.arg;
  if (step.ins === "COPY") {
    const from = a.match(/--from=(\S+)/)?.[1];
    if (from) {
      const src = stages.find((x) => x.name === from);
      const size = /node_modules/.test(a) ? 14 * MB : 1.5 * MB;
      return { size, input: src?.key ?? "?", secs: 0.4 };
    }
    if (/^package\*?\.json/.test(a) || /package\*\.json/.test(a)) return { size: 62_000, input: hashFiles(s, (f) => f.startsWith("package")), secs: 0.1 };
    const size = contextSize(s);
    return { size, input: hashFiles(s, () => true), secs: Math.max(0.3, size / (90 * MB)) };
  }
  if (step.ins === "RUN") {
    if (/npm ci/.test(a)) return { size: 98 * MB, input: "", secs: 23.4 };
    if (/npm run build/.test(a)) return { size: 2 * MB, input: "", secs: 6.8 };
    return { size: 4 * MB, input: "", secs: 2.1 };
  }
  return { size: 0, input: "", secs: 0 };
}

const LAYERED = ["COPY", "RUN", "ADD"];

export function build(s: DockerState, args: string[]): Line[] {
  let tag = "", file = "Dockerfile", ctx = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-t" || args[i] === "--tag") tag = args[++i] ?? "";
    else if (args[i] === "-f" || args[i] === "--file") file = args[++i] ?? "";
    else if (!args[i].startsWith("-")) ctx = args[i];
  }
  if (!ctx) return [L.err('ERROR: docker build requires exactly 1 argument (the build context)'), L.dim("hint: the dot at the end means \"this folder\" →  docker build -t menu-api:1.0 .")];
  if (ctx !== ".") return [L.err(`ERROR: unable to prepare context: path "${ctx}" not found`), L.dim("hint: you're already in the project folder, use  .")];
  const text = s.files[file];
  if (text === undefined) return [L.err(`ERROR: failed to solve: failed to read dockerfile: open ${file}: no such file or directory`)];
  if (!tag) return [L.err("hint: give the image a name and version so you can find it again: -t menu-api:1.0")];

  // parse into stages
  const stages: Stage[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [ins, ...rest] = line.split(/\s+/);
    const arg = rest.join(" ");
    if (ins.toUpperCase() === "FROM") {
      const [base, , name] = arg.split(/\s+/);
      stages.push({ base, name: name || undefined, steps: [], key: "", layers: [], size: 0 });
      continue;
    }
    if (!stages.length) return [L.err("ERROR: failed to solve: no build stage in current context (the first instruction must be FROM)")];
    stages[stages.length - 1].steps.push({ ins: ins.toUpperCase(), arg, raw: line });
  }
  if (!stages.length) return [L.err("ERROR: the Dockerfile is empty")];

  const total = stages.reduce((n, st) => n + st.steps.length + 1, 0);
  const out: Line[] = [];
  const ctxSize = contextSize(s);
  out.push(L.dim(`[+] Building (${total}/${total}) FINISHED`), L.dim(` => [internal] load build definition from ${file}`), L.dim(` => [internal] load .dockerignore${s.files[".dockerignore"] ? "" : " (none found!)"}`));
  out.push((ctxSize > 100 * MB ? L.warn : L.dim)(` => => transferring context: ${fmtSize(ctxSize)}`));

  let n = 0, cached = 0, secs = 0;
  const newCache: string[] = [];
  for (const st of stages) {
    const base = HUB[st.base] ? st.base : st.base.includes(":") ? st.base : st.base + ":latest";
    const hub = HUB[base];
    if (!hub) return [...out, L.err(`ERROR: failed to solve: ${st.base}: docker.io/library/${st.base}: not found`)];
    n++;
    out.push(L.out(` => [${st.name ?? "final"} ${n}/${total}] FROM docker.io/library/${base}`));
    st.key = hex("FROM" + base, 10);
    st.layers = [...hub.layers];
    st.user = hub.user ?? "root";
    st.size = hub.size;
    for (const step of st.steps) {
      n++;
      const w = weigh(s, st, step, stages);
      if (step.ins === "USER") st.user = step.arg;
      if (!LAYERED.includes(step.ins)) {
        st.key = hex(st.key + step.raw, 10);
        st.layers.push({ step: step.raw, size: 0 });
        out.push(L.dim(` => [${st.name ?? "final"} ${n}/${total}] ${step.raw}`));
        continue;
      }
      const key = hex(st.key + step.raw + w.input, 10);
      const hit = s.cache.includes(key);
      newCache.push(key);
      st.key = key;
      st.layers.push({ step: step.raw, size: w.size });
      st.size += w.size;
      if (hit) { cached++; out.push(L.ok(` => CACHED [${st.name ?? "final"} ${n}/${total}] ${step.raw}`)); }
      else { secs += w.secs; out.push(L.out(` => [${st.name ?? "final"} ${n}/${total}] ${step.raw}${w.secs >= 1 ? `   ${w.secs.toFixed(1)}s` : ""}`)); }
    }
  }
  const fin = stages[stages.length - 1];
  const [repo, t] = splitRef(tag);
  const img: Image = { repo, tag: t, id: hex(fin.key + repo, 12), size: Math.round(fin.size), layers: fin.layers, created: s.clock, user: fin.user };
  s.images = s.images.filter((i) => !(i.repo === repo && i.tag === t));
  s.images.unshift(img);
  s.cache = [...new Set([...s.cache, ...newCache])];
  s.lastBuild = { ref: `${repo}:${t}`, context: ctxSize, cached, steps: n, file };
  s.ev.push({ kind: "build", a: `${repo}:${t}` });
  out.push(L.dim(" => exporting to image"), L.dim(` => => naming to docker.io/library/${repo}:${t}`));
  out.push(L.ok(`✔ built ${repo}:${t}  ·  ${fmtSize(img.size)}  ·  ${cached} cached step${cached === 1 ? "" : "s"}  ·  ${(secs + ctxSize / (400 * MB)).toFixed(1)}s`));
  if (ctxSize > 100 * MB) out.push(L.warn(`⚠ you sent ${fmtSize(ctxSize)} of build context. node_modules/ and .git/ went along for the ride.`));
  if (stages.length > 1) out.push(L.dim(`(${stages.length} stages: only the last one becomes the image. The build tools stayed behind in "${stages[0].name ?? "stage 1"}".)`));
  return out;
}
