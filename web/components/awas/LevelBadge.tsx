import { Flame, ShieldCheck, Siren, TriangleAlert } from 'lucide-react';
import type { Lang } from '@/lib/flood-data';
import { display, STATUS_STYLE, type Status } from './theme';

const ICON = {
  SAFE: ShieldCheck,
  WATCH: TriangleAlert,
  EVACUATE: Siren,
  FIRE: Flame,
} as const;

const SIZE = {
  sm: { box: 'gap-1 px-2 py-0.5 text-xs', icon: 'h-3.5 w-3.5' },
  md: { box: 'gap-1.5 px-3 py-1 text-sm', icon: 'h-4 w-4' },
  lg: { box: 'gap-2 px-4 py-1.5 text-xl', icon: 'h-6 w-6' },
} as const;

/**
 * A level shown three ways at once: colour, word and icon. Never colour alone,
 * so it still reads for someone who cannot tell red from green.
 */
export function LevelBadge({
  status,
  lang = 'en',
  size = 'md',
  className = '',
}: {
  status: Status;
  lang?: Lang;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const style = STATUS_STYLE[status];
  const Icon = ICON[status];
  const s = SIZE[size];
  return (
    <span
      className={`${display.className} inline-flex shrink-0 items-center rounded-full font-bold uppercase tracking-wider ${s.box} ${className}`}
      style={{ background: style.bg, color: style.fg }}
    >
      <Icon className={s.icon} aria-hidden="true" />
      {style.label[lang]}
    </span>
  );
}
