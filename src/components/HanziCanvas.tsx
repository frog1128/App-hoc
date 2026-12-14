import { Eraser, Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface HanziCanvasProps {
  character: string;
}

export function HanziCanvas({ character }: HanziCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);
  const [showGuide, setShowGuide] = useState(true);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setStrokeCount(0);
  };

  useEffect(() => {
    clearCanvas();
  }, [character]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.strokeStyle = '#171A1D';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setDrawing(true);
    setStrokeCount((c) => c + 1);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleUp = () => setDrawing(false);

  return (
    <div className="stack-sm" style={{ alignItems: 'center' }}>
      <div className="hanzi-canvas-wrap">
        <svg className="hanzi-guide-grid" viewBox="0 0 240 240" aria-hidden="true">
          <line x1="120" y1="0" x2="120" y2="240" stroke="#e2d9c8" strokeDasharray="5 5" />
          <line x1="0" y1="120" x2="240" y2="120" stroke="#e2d9c8" strokeDasharray="5 5" />
          <line x1="0" y1="0" x2="240" y2="240" stroke="#eee7d8" strokeDasharray="4 6" />
          <line x1="240" y1="0" x2="0" y2="240" stroke="#eee7d8" strokeDasharray="4 6" />
        </svg>
        {showGuide && <div className="hanzi-guide-char">{character}</div>}
        <canvas
          ref={canvasRef}
          width={240}
          height={240}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          style={{ position: 'relative', zIndex: 2, width: '100%', height: '100%' }}
        />
      </div>
      <div className="row-wrap" style={{ justifyContent: 'center' }}>
        <span className="badge badge-neutral">Số nét đã vẽ: {strokeCount}</span>
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => setShowGuide((s) => !s)}>
          {showGuide ? <EyeOff size={14} /> : <Eye size={14} />}
          <span>{showGuide ? 'Ẩn chữ mờ' : 'Hiện chữ mờ'}</span>
        </button>
        <button type="button" className="btn btn-sm btn-secondary" onClick={clearCanvas}>
          <Eraser size={14} />
          <span>Xóa bảng</span>
        </button>
      </div>
    </div>
  );
}
