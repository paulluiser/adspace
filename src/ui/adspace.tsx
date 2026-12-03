/* React versions of the InfoDotNet design-system components (design-system/components). */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';

const cx = (...c: unknown[]) => c.filter((x) => typeof x === 'string' && x).join(' ');

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'filled' | 'tinted' | 'gray' | 'plain' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
};
export function Button({ variant = 'gray', size = 'md', icon, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={cx('ds-btn', `ds-btn-${variant}`, size !== 'md' && `ds-btn-${size}`, icon && !children && 'ds-btn-icon', className)}>
      {icon}
      {children}
    </button>
  );
}

/** Segmented control with a thumb that slides to the selected option. */
export function SegmentedControl<T extends string>(p: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const index = p.options.findIndex((o) => o.value === p.value);

  useLayoutEffect(() => {
    const measure = () => {
      const btn = root.current?.querySelectorAll('button')[index] as HTMLButtonElement | undefined;
      if (btn) setThumb({ x: btn.offsetLeft, w: btn.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (root.current) ro.observe(root.current);
    return () => ro.disconnect();
  }, [index, p.options.length]);

  return (
    <div ref={root} className="ds-seg" role="group" aria-label={p.label}>
      {thumb && <span className="ds-seg-thumb" style={{ transform: `translateX(${thumb.x - 2}px)`, width: thumb.w }} aria-hidden="true" />}
      {p.options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === p.value} onClick={() => p.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch(p: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <label className="ds-switch">
      <input type="checkbox" role="switch" checked={p.checked} onChange={(e) => p.onChange(e.target.checked)} />
      {p.label && <span>{p.label}</span>}
    </label>
  );
}

const STATUS_WORD = { online: 'Online', warning: 'Warning', stale: 'Not reporting', offline: 'Offline', idle: 'Not connected' };
export function StatusPill({ status, children }: { status: keyof typeof STATUS_WORD; children?: ReactNode }) {
  return <span className={cx('ds-pill', `ds-pill-${status === 'stale' ? 'warning' : status}`)}>{children ?? STATUS_WORD[status]}</span>;
}

export function GroupedList(p: { header?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="ds-group">
      {p.header && <div className="ds-group-header">{p.header}</div>}
      <div className="ds-group-body">{p.children}</div>
      {p.footer && <div className="ds-group-footer">{p.footer}</div>}
    </section>
  );
}

export function ListRow(p: { title: ReactNode; subtitle?: ReactNode; detail?: ReactNode; leading?: ReactNode; accessory?: ReactNode; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      {p.leading}
      <div className="ds-row-main">
        <span className="ds-row-title">{p.title}</span>
        {p.subtitle && <span className="ds-row-sub">{p.subtitle}</span>}
      </div>
      {p.detail != null && <span className="ds-row-detail">{p.detail}</span>}
      {p.accessory}
      {(p.onClick || p.href) && (
        <svg className="ds-row-chevron" viewBox="0 0 8 14" fill="none" aria-hidden="true">
          <path d="M1.5 1.5 6.5 7l-5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </>
  );
  if (p.href)
    return (
      <a className="ds-row ds-row-link" href={p.href}>
        {inner}
      </a>
    );
  return p.onClick ? (
    <button type="button" className="ds-row" onClick={p.onClick}>
      {inner}
    </button>
  ) : (
    <div className="ds-row">{inner}</div>
  );
}

export function TextField({ label, hint, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={cx('ds-field', className)}>
      {label && <label className="ds-field-label" htmlFor={rest.id ?? id}>{label}</label>}
      <input id={id} className="ds-input" aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      {hint && <span id={`${id}-hint`} className="ds-field-hint">{hint}</span>}
    </div>
  );
}

export function TextArea({ label, value, onChange, rows = 3 }: { label: ReactNode; value: string; onChange: (v: string) => void; rows?: number }) {
  const id = useId();
  return (
    <div className="ds-field">
      <label className="ds-field-label" htmlFor={id}>{label}</label>
      <textarea id={id} className="ds-input" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function Select({ label, children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode }) {
  const id = useId();
  return (
    <div className={cx('ds-field', className)}>
      {label && <label className="ds-field-label" htmlFor={id}>{label}</label>}
      <select id={id} className="ds-input" {...rest}>
        {children}
      </select>
    </div>
  );
}

type Slot = ReactNode | ((close: () => void) => ReactNode);
const render = (s: Slot, close: () => void) => (typeof s === 'function' ? s(close) : s);
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal sheet. It animates in and out (the exit is shorter than the entry),
 * traps keyboard focus, closes on Escape or a click on the scrim, and returns
 * focus to whatever opened it. Children and footer may be functions that get
 * an animated `close`.
 */
export function Sheet(p: { title: string; open?: boolean; onClose: () => void; children: Slot; footer?: Slot; wide?: boolean }) {
  const open = p.open ?? true;
  const [leaving, setLeaving] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const onCloseRef = useRef(p.onClose);
  onCloseRef.current = p.onClose;

  const close = useCallback(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onCloseRef.current();
    setLeaving(true);
    window.setTimeout(() => {
      setLeaving(false);
      onCloseRef.current();
    }, 170);
  }, []);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const bodySel = FOCUSABLE.split(', ').map((x) => `.sheet-body ${x}`).join(', ');
    const first = panel.current?.querySelector<HTMLElement>(bodySel) ?? panel.current;
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
      if (e.key === 'Tab' && panel.current) {
        const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
        if (!items.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('sheet-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('sheet-open');
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open, close]);

  if (!open) return null;
  return createPortal(
    <div className={cx('sheet-scrim', leaving && 'is-leaving')} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={panel} tabIndex={-1} className={cx('sheet', p.wide && 'sheet-wide')} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <header className="sheet-head">
          <h2 id="sheet-title">{p.title}</h2>
          <Button variant="gray" size="sm" onClick={close}>
            Close
          </Button>
        </header>
        <div className="sheet-body">{render(p.children, close)}</div>
        {p.footer && <footer className="sheet-foot">{render(p.footer, close)}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState(p: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{p.title}</h3>
      <p>{p.body}</p>
      {p.action}
    </div>
  );
}
