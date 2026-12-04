import ModalDialog from './ModalDialog.jsx';
import LoadingButton from './LoadingButton.jsx';
import { useTranslation } from 'react-i18next';

export default function ConfirmModal({
  open,
  title = 'Xác nhận',
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const { t } = useTranslation();
  return (
    <ModalDialog open={open} onClose={onCancel} ariaLabel={t(title)} className="confirm-box">
      <div className="modal-box-head">
        <h5 className="m-0 fw-semibold">{t(title)}</h5>
        <button
          type="button"
          className="icon-btn modal-close-x"
          aria-label={t('Đóng')}
          onClick={onCancel}
        >
          <i className="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
      <p className="m-0 small text-muted-cnx">{t(message)}</p>
      <div className="d-flex justify-content-end gap-2 mt-2">
        <button type="button" className="btn btn-gray" disabled={loading} onClick={onCancel}>
          {t(cancelLabel)}
        </button>
        <LoadingButton
          type="button"
          className={`btn ${danger ? 'btn-danger-cnx' : 'btn-primary'}`}
          loading={loading}
          onClick={onConfirm}
        >
          {t(confirmLabel)}
        </LoadingButton>
      </div>
    </ModalDialog>
  );
}
