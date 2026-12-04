import { useRef, useState } from 'react';
import { toast, useUiStore } from '../../store/uiStore';
import { useFriendStore } from '../../store/friendStore';
import * as friendApi from '../../api/friendApi';
import Avatar from '../common/Avatar.jsx';
import ModalDialog from '../common/ModalDialog.jsx';
import LoadingButton from '../common/LoadingButton.jsx';
import { getErrorMessage } from '../../utils/error';
import { normalizePhone, validatePhone } from '../../utils/validation';
import { sameId } from '../../utils/format';
import { useTranslation } from 'react-i18next';

// Tìm người theo số điện thoại rồi gửi lời mời kết bạn
export default function AddFriendModal() {
  const { t } = useTranslation();
  const open = useUiStore((s) => s.modal === 'addFriend');
  const closeModal = useUiStore((s) => s.closeModal);
  const acceptRequest = useFriendStore((s) => s.acceptRequest);
  const addSentRequest = useFriendStore((s) => s.addSentRequest);
  const friends = useFriendStore((s) => s.friends);
  const requests = useFriendStore((s) => s.requests);
  const sentRequests = useFriendStore((s) => s.sentRequests);

  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState(false);
  const phoneRef = useRef(null);

  const resetResult = () => {
    setResult(null);
    setMessage('');
  };

  const handleClose = () => {
    setPhone('');
    setPhoneError('');
    setResult(null);
    setMessage('');
    closeModal();
  };

  const handleSearch = async (e) => {
    e?.preventDefault?.();
    const cleaned = normalizePhone(phone);
    resetResult();
    const err = validatePhone(cleaned);
    if (err) {
      setPhoneError(err);
      phoneRef.current?.focus();
      return;
    }
    setPhoneError('');
    setSearching(true);
    try {
      const user = await friendApi.searchUserByPhone(cleaned);
      if (!user) {
        setMessage(t('Không tìm thấy người dùng với số điện thoại này'));
      } else {
        const received = requests.find((request) => sameId(request.userId, user.id));
        const sent = sentRequests.find((request) => sameId(request.userId, user.id));
        const isFriend = friends.some((friend) => sameId(friend.userId, user.id));
        const relationship =
          isFriend || user.relationship === 'friend'
            ? 'friend'
            : received
              ? 'pending_received'
              : sent
                ? 'pending_sent'
                : 'unknown';
        setResult({
          ...user,
          relationship,
          requestId: received?.requestId ?? sent?.requestId ?? sent?.id,
        });
      }
    } catch (errRes) {
      setMessage(getErrorMessage(errRes, t('Không thể tìm kiếm, vui lòng thử lại')));
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async () => {
    if (!result || sending) return;
    setSending(true);
    try {
      const request = await friendApi.sendFriendRequest({
        phoneNumber: result.phone || normalizePhone(phone),
      });
      addSentRequest({ ...result, requestId: request?.requestId ?? request?.id });
      setResult({ ...result, relationship: 'pending_sent' });
      toast.success(t('Đã gửi lời mời kết bạn'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Gửi lời mời thất bại')));
    } finally {
      setSending(false);
    }
  };

  // Chấp nhận lời mời ngay từ kết quả tìm kiếm (khi relationship === 'pending_received')
  const handleAcceptFromResult = async () => {
    if (!result || sending) return;
    setSending(true);
    try {
      const requestId = result.requestId;
      if (!requestId) throw new Error(t('Không tìm thấy mã lời mời để chấp nhận'));
      await friendApi.acceptFriendRequest(requestId);
      acceptRequest(requestId);
      setResult({ ...result, relationship: 'friend' });
      toast.success(t('Đã kết bạn với {{name}}', { name: result.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Chấp nhận lời mời thất bại')));
    } finally {
      setSending(false);
    }
  };

  const action = (() => {
    switch (result?.relationship) {
      case 'friend':
        return <span className="find-state">{t('Đã là bạn bè')}</span>;
      case 'pending_sent':
        return <span className="find-state">{t('Đã gửi lời mời')}</span>;
      case 'pending_received':
        // Người kia đã gửi lời mời — cho phép chấp nhận ngay
        return (
          <LoadingButton
            type="button"
            className="btn btn-primary"
            loading={sending}
            loadingText={t('Đang xử lý...')}
            onClick={handleAcceptFromResult}
          >
            {t('Chấp nhận lời mời')}
          </LoadingButton>
        );
      default:
        return (
          <LoadingButton
            type="button"
            className="btn btn-primary"
            loading={sending}
            loadingText={t('Đang gửi...')}
            onClick={handleAddFriend}
          >
            {t('Kết bạn')}
          </LoadingButton>
        );
    }
  })();

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      overlayId="addFriendModal"
      ariaLabel={t('Thêm bạn bằng số điện thoại')}
      className="add-friend-box"
    >
      <div className="modal-box-head">
        <h5 className="m-0 fw-semibold">{t('Thêm bạn')}</h5>
        <button
          type="button"
          className="icon-btn modal-close-x"
          aria-label={t('Đóng')}
          onClick={handleClose}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      </div>

      <form className="add-friend-row" onSubmit={handleSearch} noValidate>
        <input
          ref={phoneRef}
          type="tel"
          className={`form-control ${phoneError ? 'is-invalid' : ''}`}
          placeholder={t('Nhập số điện thoại')}
          data-autofocus
          aria-label={t('Số điện thoại')}
          aria-invalid={Boolean(phoneError)}
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            if (phoneError) setPhoneError('');
            resetResult();
          }}
        />
        <LoadingButton
          type="submit"
          className="btn btn-primary"
          loading={searching}
          loadingText={t('Đang tìm...')}
        >
          {t('Tìm kiếm')}
        </LoadingButton>
      </form>

      {phoneError && (
        <div className="field-error" role="alert">
          {phoneError}
        </div>
      )}

      {message && (
        <p className="find-message" role="status" aria-live="polite">
          {message}
        </p>
      )}

      {result && (
        <div className="find-result">
          <Avatar item={result} />
          <div className="find-info">
            <div className="find-name">{result.name}</div>
            <div className="find-phone">{result.phone || phone}</div>
          </div>
          {action}
        </div>
      )}
    </ModalDialog>
  );
}
