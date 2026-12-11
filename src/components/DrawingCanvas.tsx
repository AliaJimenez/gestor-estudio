import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { DrawnPage } from '../domain/closure';
import { deleteBlob, getBlob, saveBlob } from '../storage/idb';
import { btn } from './ui';

/*
 * Handwriting canvas for the day closure: finger or S Pen, colors, widths, eraser,
 * undo and several pages. Each page is saved as a PNG in IndexedDB after every stroke.
 *
 * Strokes are kept in normalized coordinates (0..1) so the drawing survives a resize
 * or a screen rotation. Undo works for strokes made in this session; pages saved
 * earlier come back as an image you can draw over or clear.
 */

type Point = [x: number, y: number, pressure: number];

interface Stroke {
  color: string;
  width: number;
  eraser: boolean;
  points: Point[];
}

const PAPER = '#fffdf7';
const COLORS = [
  { value: '#1b1d22', label: 'Negro' },
  { value: '#2f55c9', label: 'Azul' },
  { value: '#c0392b', label: 'Rojo' },
  { value: '#0b7a5c', label: 'Verde' },
];
const WIDTHS = [
  { value: 2, label: 'Fino' },
  { value: 4, label: 'Medio' },
  { value: 8, label: 'Grueso' },
];

function getContext(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  try {
    return canvas?.getContext('2d') ?? null;
  } catch {
    return null; // test environments without canvas
  }
}

/** Paints a stroke from point `from` onwards (incremental drawing while the finger moves). */
function paintStroke(c: CanvasRenderingContext2D, s: Stroke, size: { w: number; h: number }, from = 1): void {
  c.save();
  c.globalCompositeOperation = s.eraser ? 'destination-out' : 'source-over';
  c.strokeStyle = s.color;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const { w, h } = size;
  if (s.points.length === 1) {
    const [x, y, p] = s.points[0];
    c.fillStyle = s.color;
    c.beginPath();
    c.arc(x * w, y * h, (s.width * (0.5 + p)) / 2, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = Math.max(1, from); i < s.points.length; i++) {
    const [x0, y0] = s.points[i - 1];
    const [x1, y1, p] = s.points[i];
    c.lineWidth = s.eraser ? s.width * 4 : s.width * (0.5 + p);
    c.beginPath();
    c.moveTo(x0 * w, y0 * h);
    c.lineTo(x1 * w, y1 * h);
    c.stroke();
  }
  c.restore();
}

interface DrawingCanvasProps {
  dayId: string;
  pages: DrawnPage[];
  onPagesChange: (pages: DrawnPage[]) => void;
}

export function DrawingCanvas({ dayId, pages, onPagesChange }: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [color, setColor] = useState(COLORS[0].value);
  const [width, setWidth] = useState(WIDTHS[1].value);
  const [eraser, setEraser] = useState(false);
  const [size, setSize] = useState({ w: 320, h: 400 });
  // Per-page strokes of this session and saved images from earlier sessions.
  const strokesRef = useRef<Record<string, Stroke[]>>({});
  const basesRef = useRef<Record<string, HTMLImageElement | null>>({});
  const currentRef = useRef<Stroke | null>(null);
  // Number of undoable strokes per page, mirrored in state so the toolbar re-renders.
  const [strokeCounts, setStrokeCounts] = useState<Record<string, number>>({});
  const syncCount = (id: string) =>
    setStrokeCounts((counts) => ({ ...counts, [id]: (strokesRef.current[id] ?? []).length }));

  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const pageId = page?.id;

  const ctx = () => getContext(canvasRef.current);

  const drawStroke = (c: CanvasRenderingContext2D, s: Stroke, from = 1) => paintStroke(c, s, size, from);

  const redraw = useCallback(() => {
    const c = getContext(canvasRef.current);
    if (!c || !pageId) return;
    const dpr = window.devicePixelRatio || 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size.w, size.h);
    const base = basesRef.current[pageId];
    if (base) c.drawImage(base, 0, 0, size.w, size.h);
    for (const s of strokesRef.current[pageId] ?? []) paintStroke(c, s, size);
  }, [pageId, size]);

  // Fit the canvas to its container (portrait page, 4:5).
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const fit = () => {
      const w = Math.max(240, Math.floor(el.clientWidth));
      setSize({ w, h: Math.round(w * 1.25) });
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load a page saved in an earlier session.
  useEffect(() => {
    if (!pageId || pageId in basesRef.current) {
      redraw();
      return;
    }
    let cancelled = false;
    basesRef.current[pageId] = null;
    getBlob('images', pageId)
      .then((blob) => {
        if (cancelled || !blob || typeof Image === 'undefined') return;
        const img = new Image();
        img.onload = () => {
          basesRef.current[pageId] = img;
          redraw();
        };
        img.src = URL.createObjectURL(blob);
      })
      .catch(() => undefined);
    redraw();
    return () => {
      cancelled = true;
    };
  }, [pageId, redraw]);

  useEffect(() => redraw(), [redraw]);

  const setHasStrokes = (id: string, has: boolean) => {
    if (pages.find((p) => p.id === id)?.hasStrokes === has) return;
    onPagesChange(pages.map((p) => (p.id === id ? { ...p, hasStrokes: has } : p)));
  };

  /** Saves the page as an image so the journal can show it. */
  const persist = (id: string) => {
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.toBlob !== 'function') return;
    try {
      // White paper behind the drawing, so the PNG reads well in dark mode too.
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const o = out.getContext('2d');
      if (!o) return;
      o.fillStyle = PAPER;
      o.fillRect(0, 0, out.width, out.height);
      o.drawImage(canvas, 0, 0);
      out.toBlob((blob) => {
        if (blob) void saveBlob('images', id, blob).catch(() => undefined);
      }, 'image/png');
    } catch {
      // Not supported here; the hasStrokes flag still records the effort.
    }
  };

  const toPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    const w = rect.width || size.w;
    const h = rect.height || size.h;
    const x = ((e.clientX ?? 0) - rect.left) / w;
    const y = ((e.clientY ?? 0) - rect.top) / h;
    // Fingers report 0 or 0.5; the S Pen reports real pressure.
    const p = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y)), p];
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!pageId) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    currentRef.current = { color, width, eraser, points: [toPoint(e)] };
    const c = ctx();
    if (c) drawStroke(c, currentRef.current);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = currentRef.current;
    if (!stroke) return;
    const native = e.nativeEvent as PointerEvent;
    const events = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const before = stroke.points.length;
    if (events.length > 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      for (const ev of events) {
        const p = ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5;
        stroke.points.push([(ev.clientX - rect.left) / rect.width, (ev.clientY - rect.top) / rect.height, p]);
      }
    } else {
      stroke.points.push(toPoint(e));
    }
    const c = ctx();
    if (c) drawStroke(c, stroke, before);
  };

  const onPointerUp = () => {
    const stroke = currentRef.current;
    if (!stroke || !pageId) return;
    currentRef.current = null;
    strokesRef.current[pageId] = [...(strokesRef.current[pageId] ?? []), stroke];
    syncCount(pageId);
    if (!stroke.eraser) setHasStrokes(pageId, true);
    persist(pageId);
  };

  const pageHasInk = (id: string) =>
    !!basesRef.current[id] || (strokesRef.current[id] ?? []).some((s) => !s.eraser);

  const undo = () => {
    if (!pageId) return;
    const strokes = strokesRef.current[pageId] ?? [];
    if (strokes.length === 0) return;
    strokesRef.current[pageId] = strokes.slice(0, -1);
    syncCount(pageId);
    redraw();
    setHasStrokes(pageId, pageHasInk(pageId));
    persist(pageId);
  };

  const clearPage = () => {
    if (!pageId) return;
    strokesRef.current[pageId] = [];
    basesRef.current[pageId] = null;
    syncCount(pageId);
    redraw();
    setHasStrokes(pageId, false);
    void deleteBlob('images', pageId).catch(() => undefined);
  };

  const addPage = () => {
    const id = `${dayId}-p${Date.now()}`;
    onPagesChange([...pages, { id, hasStrokes: false }]);
    setPageIndex(pages.length);
  };

  const canUndo = pageId ? (strokeCounts[pageId] ?? 0) > 0 : false;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Herramientas de dibujo">
        {COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={`Color ${c.label}`}
            aria-pressed={!eraser && color === c.value}
            onClick={() => {
              setColor(c.value);
              setEraser(false);
            }}
            className={`grid h-11 w-11 place-items-center rounded-full border-2 ${
              !eraser && color === c.value ? 'border-accent' : 'border-line'
            }`}
          >
            <span className="h-6 w-6 rounded-full" style={{ background: c.value }} />
          </button>
        ))}
        {WIDTHS.map((w) => (
          <button
            key={w.value}
            type="button"
            aria-pressed={width === w.value}
            onClick={() => setWidth(w.value)}
            className={`${btn.small} ${width === w.value ? 'border-accent bg-accent text-accent-ink' : ''}`}
          >
            {w.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={eraser}
          onClick={() => setEraser((v) => !v)}
          className={`${btn.small} ${eraser ? 'border-accent bg-accent text-accent-ink' : ''}`}
        >
          Borrador
        </button>
        <button type="button" className={btn.small} onClick={undo} disabled={!canUndo}>
          Deshacer
        </button>
      </div>

      <div ref={wrapperRef} className="mt-3 w-full">
        <canvas
          ref={canvasRef}
          width={size.w * dpr}
          height={size.h * dpr}
          style={{ width: size.w, height: size.h, background: PAPER, touchAction: 'none' }}
          className="rounded-xl border border-line"
          aria-label={`Página ${pageIndex + 1} de ${pages.length} para escribir a mano`}
          role="img"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={onPointerUp}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btn.small}
          disabled={pageIndex === 0}
          onClick={() => setPageIndex((i) => i - 1)}
        >
          Página anterior
        </button>
        <span className="text-sm font-bold tabular">
          {pageIndex + 1} / {pages.length}
        </span>
        <button
          type="button"
          className={btn.small}
          disabled={pageIndex >= pages.length - 1}
          onClick={() => setPageIndex((i) => i + 1)}
        >
          Página siguiente
        </button>
        <button type="button" className={btn.small} onClick={addPage}>
          Nueva página
        </button>
        <button type="button" className={btn.small} onClick={clearPage}>
          Borrar página
        </button>
      </div>
    </div>
  );
}
