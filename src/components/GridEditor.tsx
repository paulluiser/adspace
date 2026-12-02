import { useRef, type CSSProperties, type PointerEvent } from 'react';
import type { Layout } from '../lib/types';
import { emptyCells } from '../lib/layouts';

const MIN = 0.25;

/**
 * Editing overlay for a layout preview: drag the lines between columns and rows
 * to resize them, and click an empty cell to add a zone there.
 */
export function GridEditor({ layout, onResize, onAddZone }: { layout: Layout; onResize: (axis: 'cols' | 'rows', sizes: number[]) => void; onAddZone: (c: number, r: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const grid: CSSProperties = {
    gridTemplateColumns: layout.cols.map((c) => `${c}fr`).join(' '),
    gridTemplateRows: layout.rows.map((r) => `${r}fr`).join(' '),
    gap: `calc(var(--cqmin) * ${layout.gap})`,
    padding: `calc(var(--cqmin) * ${layout.gap})`,
  };

  function startDrag(axis: 'cols' | 'rows', i: number, e: PointerEvent<HTMLButtonElement>) {
    const el = box.current;
    if (!el) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const start = axis === 'cols' ? e.clientX : e.clientY;
    const length = axis === 'cols' ? rect.width : rect.height;
    const sizes = [...layout[axis]];
    const total = sizes.reduce((t, v) => t + v, 0);
    const pair = sizes[i] + sizes[i + 1];
    const move = (ev: globalThis.PointerEvent) => {
      const d = (((axis === 'cols' ? ev.clientX : ev.clientY) - start) / length) * total;
      const a = Math.min(pair - MIN, Math.max(MIN, sizes[i] + d));
      const next = [...sizes];
      next[i] = Math.round(a * 100) / 100;
      next[i + 1] = Math.round((pair - a) * 100) / 100;
      onResize(axis, next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // Keyboard: arrow keys nudge a divider.
  function nudge(axis: 'cols' | 'rows', i: number, step: number) {
    const sizes = [...layout[axis]];
    const pair = sizes[i] + sizes[i + 1];
    const a = Math.min(pair - MIN, Math.max(MIN, sizes[i] + step));
    sizes[i] = Math.round(a * 100) / 100;
    sizes[i + 1] = Math.round((pair - a) * 100) / 100;
    onResize(axis, sizes);
  }

  const share = (sizes: number[], upto: number) => (sizes.slice(0, upto).reduce((t, v) => t + v, 0) / sizes.reduce((t, v) => t + v, 0)) * 100;

  return (
    <div className="grid-editor" ref={box}>
      <div className="grid-editor-cells" style={grid}>
        {emptyCells(layout).map(({ c, r }) => (
          <button key={`${c},${r}`} type="button" className="grid-add" style={{ gridColumn: c + 1, gridRow: r + 1 }} onClick={() => onAddZone(c, r)} aria-label={`Add a zone at column ${c + 1}, row ${r + 1}`}>
            +
          </button>
        ))}
      </div>
      {layout.cols.slice(0, -1).map((_, i) => (
        <button
          key={`c${i}`}
          type="button"
          className="grid-handle is-col"
          style={{ left: `${share(layout.cols, i + 1)}%` }}
          onPointerDown={(e) => startDrag('cols', i, e)}
          onKeyDown={(e) => (e.key === 'ArrowLeft' ? nudge('cols', i, -0.25) : e.key === 'ArrowRight' ? nudge('cols', i, 0.25) : null)}
          aria-label={`Resize between column ${i + 1} and ${i + 2}. Use left and right arrows.`}
        />
      ))}
      {layout.rows.slice(0, -1).map((_, i) => (
        <button
          key={`r${i}`}
          type="button"
          className="grid-handle is-row"
          style={{ top: `${share(layout.rows, i + 1)}%` }}
          onPointerDown={(e) => startDrag('rows', i, e)}
          onKeyDown={(e) => (e.key === 'ArrowUp' ? nudge('rows', i, -0.25) : e.key === 'ArrowDown' ? nudge('rows', i, 0.25) : null)}
          aria-label={`Resize between row ${i + 1} and ${i + 2}. Use up and down arrows.`}
        />
      ))}
    </div>
  );
}
