import { useState } from 'react';
import * as chatApi from '../../api/chatApi';
import { toast } from '../../store/uiStore';
import { getErrorMessage } from '../../utils/error';
import ModalDialog from '../common/ModalDialog.jsx';
import LoadingButton from '../common/LoadingButton.jsx';
import { useTranslation } from 'react-i18next';

export default function PollModal({ open, convId, onClose }) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateOption = (idx, value) => {
    setOptions((cur) => cur.map((v, i) => (i === idx ? value : v)));
    if (error) setError('');
  };

  const addOption = () => {
    if (options.length >= 10) return;
    setOptions((cur) => [...cur, '']);
  };

  const removeOption = (idx) => {
    if (options.length <= 2) return;
    setOptions((cur) => cur.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const q = question.trim();
    const cleaned = options.map((o) => o.trim()).filter(Boolean);
    if (!q) {
      setError(t('Vui lòng nhập câu hỏi bình chọn'));
      return;
    }
    if (cleaned.length < 2) {
      setError(t('Cần ít nhất 2 lựa chọn hợp lệ'));
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      await chatApi.createPoll(convId, { question: q, options: cleaned });
      setQuestion('');
      setOptions(['', '']);
      setError('');
      toast.success(t('Đã tạo bình chọn'));
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể tạo bình chọn')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      overlayId="pollModal"
      ariaLabel={t('Tạo bình chọn')}
      className="add-group-box"
    >
      <form className="add-group-form" onSubmit={handleSubmit}>
        <div className="group-head">
          <h5 className="group-title">{t('Tạo bình chọn')}</h5>
          <button
            type="button"
            className="icon-btn modal-close-x"
            aria-label={t('Đóng')}
            onClick={onClose}
          >
            <i className="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>

        <div className="px-3 pb-2 overflow-auto">
          <label className="form-label small fw-semibold" htmlFor="pollQuestion">
            {t('Câu hỏi')}
          </label>
          <input
            id="pollQuestion"
            type="text"
            className="form-control mb-3"
            placeholder={t('Đặt câu hỏi bình chọn...')}
            maxLength={200}
            data-autofocus
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              if (error) setError('');
            }}
          />

          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="small fw-semibold">{t('Các lựa chọn (tối đa 10)')}</span>
            {options.length < 10 && (
              <button type="button" className="btn btn-link btn-sm p-0" onClick={addOption}>
                + {t('Thêm lựa chọn')}
              </button>
            )}
          </div>

          <div className="d-flex flex-column gap-2">
            {options.map((opt, idx) => (
              <div key={idx} className="d-flex align-items-center gap-2">
                <input
                  type="text"
                  className="form-control"
                  placeholder={t('Lựa chọn {{number}}', { number: idx + 1 })}
                  value={opt}
                  onChange={(e) => updateOption(idx, e.target.value)}
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('Xóa lựa chọn {{number}}', { number: idx + 1 })}
                    onClick={() => removeOption(idx)}
                  >
                    <i className="bi bi-x-circle" aria-hidden="true"></i>
                  </button>
                )}
              </div>
            ))}
          </div>

          {error && (
            <div className="field-error mt-2" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="group-foot">
          <button type="button" className="btn btn-gray" onClick={onClose}>
            {t('Hủy')}
          </button>
          <LoadingButton
            type="submit"
            className="btn btn-primary"
            loading={submitting}
            loadingText={t('Đang tạo...')}
          >
            {t('Tạo bình chọn')}
          </LoadingButton>
        </div>
      </form>
    </ModalDialog>
  );
}
