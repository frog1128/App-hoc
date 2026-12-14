import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ open, title, subtitle, onClose, children }: ModalProps) {
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="card-title" style={{ fontSize: 17 }}>
              {title}
            </h2>
            {subtitle && (
              <p className="card-meta" style={{ marginTop: 2 }}>
                {subtitle}
              </p>
            )}
          </div>
          <button type="button" className="icon-btn" aria-label="Đóng" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
