import { Binary, Braces, Clock, Server, Shield, Stethoscope, Type, Wrench } from "lucide-react";

const ICONS = { doctor: Stethoscope, server: Server, braces: Braces, shield: Shield, binary: Binary, text: Type, clock: Clock } as const;

export function CatIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  const I = ICONS[icon as keyof typeof ICONS] ?? Wrench;
  return <I size={size} />;
}
