import type { AnyLab } from "./labs";
import { obsLab } from "./obs-lab";

// Observability track: Loki logs → LogQL → Grafana dashboards and alerts.
export const OBS_LABS: AnyLab[] = [obsLab];
