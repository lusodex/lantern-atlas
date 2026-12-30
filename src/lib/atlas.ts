export const symbols = [
  'Lighthouse',
  'Waves',
  'Landmark',
  'Castle',
  'Anchor',
  'Tent',
  'Trees',
  'Skull',
  'Star',
  'Flag',
  'Gem',
  'MapPin'
] as const;
export type SymbolName = (typeof symbols)[number];
export type Point = { x: number; y: number };
export type Pin = Point & {
  id: string;
  name: string;
  icon: SymbolName;
  revealed: boolean;
  caption: string;
  note: string;
};
export type PublicPin = Point & { name: string; caption: string; number: number };
export type Snapshot = { revision: number; pins: Pin[] };
export type Editor = { pins: Pin[]; selected: string };
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(n, min));
export const title = (pin: Pin) => pin.name.trim() || 'Untitled pin';

export function newPin({ x, y }: Point): Pin {
  return {
    id: crypto.randomUUID(),
    x: clamp(x),
    y: clamp(y),
    icon: 'MapPin',
    name: '',
    caption: '',
    note: '',
    revealed: false
  };
}

export function bellwater(): Pin[] {
  return [
    {
      id: 'old-light',
      x: 0.757,
      y: 0.492,
      icon: 'Lighthouse',
      name: 'Old Light',
      revealed: false,
      caption: 'The lamp burns green at low tide.',
      note: 'The smugglers follow the reef to Hidden Cove. Their skiff leaves at midnight.'
    },
    {
      id: 'hidden-cove',
      x: 0.162,
      y: 0.857,
      icon: 'Waves',
      name: 'Hidden Cove',
      revealed: false,
      caption: 'Boot prints lead from the beach into the pines.',
      note: 'A loose stone beneath the cliff hides the key to the storehouse.'
    }
  ];
}

// Allowlist the fields the player renderer can read. Number *after* filtering.
export function forPlayers(pins: readonly Pin[]): PublicPin[] {
  return pins
    .filter((pin) => pin.revealed)
    .map((pin, index) => ({
      number: index + 1,
      name: title(pin),
      caption: pin.caption.trim(),
      x: pin.x,
      y: pin.y
    }));
}

export function validSnapshot(value: unknown): value is Snapshot {
  const data = value as Snapshot;
  if (!data || !Number.isSafeInteger(data.revision) || data.revision < 0 || !Array.isArray(data.pins))
    return false;
  return (
    new Set(data.pins.map((p) => p?.id)).size === data.pins.length &&
    data.pins.every(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        !!p.id &&
        typeof p.name === 'string' &&
        symbols.includes(p.icon) &&
        typeof p.caption === 'string' &&
        typeof p.note === 'string' &&
        typeof p.revealed === 'boolean' &&
        [p.x, p.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
    )
  );
}
