import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Hộp thoại modal chuẩn accessibility: giữ focus (focus trap), đóng bằng Esc và khôi phục focus khi đóng
export default function ModalDialog({
  open,
  onClose,
  ariaLabel,
  ariaLabelledBy,
  className = '',
  overlayId,
  children,
}) {
  const dialogRef = useRef(null);
  const lastActiveRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    lastActiveRef.current = document.activeElement;

    const el = dialogRef.current;
    // Focus phần tử đầu tiên (ưu tiên input autofocus hoặc phần tử focusable)
    const timer = requestAnimationFrame(() => {
      if (!el) return;
      const auto = el.querySelector('[data-autofocus], input, select, textarea, button');
      if (auto && typeof auto.focus === 'function') auto.focus();
      else el.focus();
    });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const focusables = [...el.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
        (node) => node.offsetParent !== null,
      );
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('keydown', onKeyDown);
      if (lastActiveRef.current && typeof lastActiveRef.current.focus === 'function') {
        lastActiveRef.current.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      id={overlayId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className={className}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
