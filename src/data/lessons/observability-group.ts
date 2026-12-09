import type { Extra } from "@/data/curriculum";
import { OBS_INTRO } from "@/data/lessons/observability";
import { OBS_LOKI } from "@/data/lessons/observability-loki";
import { OBS_GRAFANA } from "@/data/lessons/observability-grafana";

// Observability module: the three signals, Grafana Loki, and Grafana dashboards + alerts.
export const EXTRA_OBSERVABILITY: Extra = {
  observability: { after: [OBS_INTRO, OBS_LOKI, OBS_GRAFANA] },
};
