import {
  Antenna,
  Battery,
  BatteryCharging,
  Box,
  Camera,
  Cpu,
  Fan,
  Frame,
  Gamepad2,
  Glasses,
  type LucideIcon,
  Radio,
  RadioTower,
  Satellite,
  Settings2,
  Wrench,
  Zap,
} from "lucide-react";

/** Ikony kategorii (nazwa z `component_categories.icon`); nieznana nazwa = ikona ogólna. */
const ICONS: Record<string, LucideIcon> = {
  frame: Frame,
  motor: Settings2,
  chip: Cpu,
  zap: Zap,
  fan: Fan,
  camera: Camera,
  "radio-tower": RadioTower,
  radio: Radio,
  antenna: Antenna,
  satellite: Satellite,
  battery: Battery,
  glasses: Glasses,
  goggles: Glasses,
  gamepad: Gamepad2,
  "gamepad-2": Gamepad2,
  charger: BatteryCharging,
  "battery-charging": BatteryCharging,
  wrench: Wrench,
  box: Box,
};

export function CategoryIcon({ name, className }: { name: string | null | undefined; className?: string }) {
  const Icon = (name && ICONS[name]) || Box;
  return <Icon className={className} aria-hidden />;
}
