import Link from 'next/link';
import { HeaderNav } from './HeaderNav';
import { body, display, INK, LINE, MUTED, PAPER } from './theme';

/** The bar across the top of an AWAS screen: the name, where you are, and a link to every other screen. */
export function Header({ title, tool = false }: { title?: string; tool?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur" style={{ borderColor: LINE }}>
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
        <Link
          href="/dashboard"
          className={`${display.className} rounded text-2xl font-bold leading-none tracking-wide outline-offset-4`}
          aria-label="AWAS operator dashboard"
        >
          AWAS
        </Link>
        {title && (
          <h1 className={`${display.className} text-lg font-semibold uppercase tracking-wider`} style={{ color: MUTED }}>
            {title}
          </h1>
        )}
        <HeaderNav />
        <div className="ml-auto flex items-center gap-2 text-xs font-medium">
          {tool && (
            <span className="rounded-full px-2.5 py-1 text-white" style={{ background: INK }}>
              Test tool
            </span>
          )}
          <span className="rounded-full border px-2.5 py-1" style={{ borderColor: LINE, color: MUTED }}>
            Sample data
          </span>
        </div>
      </div>
    </header>
  );
}

/**
 * The frame every AWAS screen sits in: the name (which leads back to the
 * operator dashboard and its map), where you are, and a standing reminder that the places shown are sample data.
 */
export function Shell({
  title,
  tool = false,
  children,
}: {
  /** Shown beside the name. Leave out on the entry page. */
  title?: string;
  /** Marks a screen that is a test tool for the team, not for the public. */
  tool?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`${body.className} min-h-dvh`} style={{ background: PAPER, color: INK }}>
      <Header title={title} tool={tool} />
      <main className="mx-auto w-full max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

/** A white panel with a small heading. */
export function Card({
  title,
  aside,
  children,
  className = '',
}: {
  title?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[18px] border bg-white p-5 ${className}`} style={{ borderColor: LINE }}>
      {(title || aside) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && (
            <h2 className={`${display.className} text-xs font-semibold uppercase tracking-[0.2em]`} style={{ color: MUTED }}>
              {title}
            </h2>
          )}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}
