// Hide parts of a screenshot for reports. Draws solid boxes on a copy; the sealed original stays as it is.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { toB64 } from '../lib/encoding';
import { dataUrl } from '../lib/image';
import type { EvidenceItem } from '../lib/types';

interface Box { x: number; y: number; w: number; h: number }

export function Redactor({ item, onClose }: { item: EvidenceItem; onClose: () => void }) {
  const { t } = useI18n();
  const { upsert } = useVault();
  const canvas = useRef<HTMLCanvasElement>(null);
  const img = useRef<HTMLImageElement | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  // The drag lives in a ref so fast pointer events never see a stale value.
  const dragRef = useRef<{ x: number; y: number; cur?: Box } | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; cur?: Box } | null>(null);
  const updateDrag = (d: { x: number; y: number; cur?: Box } | null) => {
    dragRef.current = d;
    setDrag(d);
  };
  const [saving, setSaving] = useState(false);

  function draw(extra?: Box) {
    const c = canvas.current;
    const i = img.current;
    if (!c || !i) return;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(i, 0, 0);
    ctx.fillStyle = '#000';
    for (const b of [...boxes, ...(extra ? [extra] : [])]) ctx.fillRect(b.x, b.y, b.w, b.h);
  }

  useEffect(() => {
    if (!item.file) return;
    const i = new Image();
    i.onload = () => {
      img.current = i;
      if (canvas.current) {
        canvas.current.width = i.naturalWidth;
        canvas.current.height = i.naturalHeight;
      }
      draw();
    };
    i.src = dataUrl(item.file.mime, item.file.dataB64);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  useEffect(() => draw(drag?.cur), [boxes, drag]);

  function point(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = e.currentTarget.width / r.width;
    const sy = e.currentTarget.height / r.height;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // not every pointer can be captured; drawing still works without it
    }
    updateDrag(point(e));
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const d = dragRef.current;
    if (!d) return;
    const p = point(e);
    updateDrag({ ...d, cur: { x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(p.x - d.x), h: Math.abs(p.y - d.y) } });
  }
  function up() {
    const cur = dragRef.current?.cur;
    if (cur && cur.w > 4 && cur.h > 4) setBoxes((b) => [...b, cur]);
    updateDrag(null);
  }

  async function save() {
    if (!canvas.current) return;
    setSaving(true);
    draw();
    const blob = await new Promise<Blob>((res) => canvas.current!.toBlob((b) => res(b!), 'image/png'));
    try {
      await upsert({ ...item, redacted: { mime: 'image/png', dataB64: toB64(await blob.arrayBuffer()) } });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card card-tight stack">
      <strong>⬛ {t('redact.button')}</strong>
      <p className="small muted" style={{ margin: 0 }}>{t('redact.help')}</p>
      <canvas
        ref={canvas}
        className="redact-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => updateDrag(null)}
        aria-label={t('redact.help')}
      />
      <div className="row">
        <button className="btn btn-primary btn-small" disabled={!boxes.length || saving} onClick={save}>{t('redact.save')}</button>
        <button className="btn btn-ghost btn-small" disabled={!boxes.length} onClick={() => setBoxes((b) => b.slice(0, -1))}>{t('redact.undo')}</button>
        <button className="btn btn-ghost btn-small" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </div>
  );
}
