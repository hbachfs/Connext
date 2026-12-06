import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PasswordInput from '../components/common/PasswordInput.jsx';
import ImageCropper from '../components/profile/ImageCropper.jsx';
import ProfileSkeleton from '../components/skeleton/ProfileSkeleton.jsx';
import LoadingButton from '../components/common/LoadingButton.jsx';
import NetworkErrorState from '../components/common/NetworkErrorState.jsx';
import ConfirmModal from '../components/common/ConfirmModal.jsx';
import useAvatarSrc from '../components/common/useAvatarSrc';
import { acquireAuthedImageUrl, isProtectedApiPath } from '../api/mediaApi';
import { compressImage } from '../utils/compressImage';

// Lấy lại file ảnh đại diện hiện tại (tải kèm token) để tải lên lại sau khi cập nhật hồ sơ
async function getCurrentAvatarFile(apiPath) {
  const blobUrl = await acquireAuthedImageUrl(apiPath);
  const blob = await fetch(blobUrl).then((res) => res.blob());
  const fileName = apiPath.split('/').pop() || 'avatar.png';
  return new File([blob], fileName, { type: blob.type || 'image/png' });
}
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/uiStore';
import * as userApi from '../api/userApi';
import { getErrorMessage } from '../utils/error';
import {
  getPasswordStrength,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validateRequired,
  validateStrongPassword,
} from '../utils/validation';
import { useTranslation } from 'react-i18next';

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const logout = useAuthStore((s) => s.logout);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    avatarUrl: '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [passErrors, setPassErrors] = useState({});
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [revokingSession, setRevokingSession] = useState(false);
  const [privacy, setPrivacy] = useState({
    onlineVisibility: '',
    whoCanMessage: '',
    whoCanCall: '',
  });
  const [privacyLoading, setPrivacyLoading] = useState(false);
  const [privacyLoadError, setPrivacyLoadError] = useState('');
  const [privacyErrors, setPrivacyErrors] = useState({});
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletePasswordError, setDeletePasswordError] = useState('');
  const [deleteConfirmationError, setDeleteConfirmationError] = useState('');
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [cropperOpen, setCropperOpen] = useState(false);

  const fullNameRef = useRef(null);
  const emailRef = useRef(null);
  const curPassRef = useRef(null);
  const newPassRef = useRef(null);
  const confirmPassRef = useRef(null);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError('');
    try {
      const data = await userApi.getActiveSessions();
      if (!Array.isArray(data)) throw new Error(t('Phản hồi danh sách phiên chưa đúng định dạng'));
      setSessions(data);
    } catch (error) {
      setSessionsError(getErrorMessage(error, t('Không tải được thiết bị đang đăng nhập')));
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadPrivacy = useCallback(async () => {
    setPrivacyLoading(true);
    setPrivacyLoadError('');
    try {
      const data = await userApi.getPrivacySettings();
      if (!data || typeof data !== 'object') {
        throw new Error(t('Phản hồi cài đặt quyền riêng tư chưa đúng định dạng'));
      }
      setPrivacy({
        onlineVisibility: data.onlineVisibility ?? '',
        whoCanMessage: data.whoCanMessage ?? '',
        whoCanCall: data.whoCanCall ?? '',
      });
    } catch (error) {
      setPrivacyLoadError(getErrorMessage(error, t('Không tải được cài đặt quyền riêng tư')));
    } finally {
      setPrivacyLoading(false);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    setLoadingProfile(true);
    setProfileLoadError(null);
    try {
      const data = await userApi.getProfile();
      if (data) updateUser(data);
    } catch (err) {
      setProfileLoadError(getErrorMessage(err, t('Không tải được hồ sơ cá nhân')));
    } finally {
      setLoadingProfile(false);
    }
  }, [updateUser]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    loadSessions();
    loadPrivacy();
  }, [loadSessions, loadPrivacy]);

  useEffect(() => {
    if (!user) return;
    setForm({
      fullName: user.fullName ?? user.displayName ?? '',
      email: user.email ?? '',
      phone: user.phone ?? user.phoneNumber ?? '',
      avatarUrl: user.avatarUrl ?? '',
    });
  }, [user]);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const setField = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setProfileErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  };
  const setPassword = (key) => (e) => {
    setPasswords((p) => ({ ...p, [key]: e.target.value }));
    setPassErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    const next = {
      fullName: validateRequired(form.fullName, t('họ và tên')),
      email: validateEmail(form.email, { required: false }),
    };
    setProfileErrors(next);
    if (next.fullName) {
      fullNameRef.current?.focus();
      return;
    }
    if (next.email) {
      emailRef.current?.focus();
      return;
    }
    if (savingProfile) return;

    setSavingProfile(true);
    try {
      // PUT /users/me luôn ghi đè avatarUrl (không gửi = xóa ảnh) và chỉ nhận link http đầy đủ,
      // nên ảnh đã tải lên (/api/users/...) không gửi lại được. Vì vậy:
      // 1) chưa chọn ảnh mới mà đang có ảnh đã tải lên → giữ lại file ảnh hiện tại để tải lại
      // 2) cập nhật tên/email trước, 3) rồi mới tải ảnh lên (PUT /users/me/avatar)
      let fileToUpload = avatarFile;
      if (!fileToUpload && isProtectedApiPath(user?.avatarUrl)) {
        fileToUpload = await compressImage(await getCurrentAvatarFile(user.avatarUrl));
      }
      const absoluteAvatarUrl = /^https?:\/\//i.test(form.avatarUrl) ? form.avatarUrl : undefined;
      const data = await userApi.updateProfile({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        avatarUrl: absoluteAvatarUrl,
      });
      updateUser(data ?? { ...form, fullName: form.fullName.trim() });
      if (fileToUpload) {
        const { avatarUrl: uploadedUrl } = await userApi.uploadAvatar(fileToUpload);
        updateUser({ avatarUrl: uploadedUrl });
        setForm((f) => ({ ...f, avatarUrl: uploadedUrl }));
        setAvatarFile(null);
        setPreview(null);
      }
      toast.success(t('Cập nhật hồ sơ thành công'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Cập nhật hồ sơ thất bại')));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const next = {
      currentPassword: validatePassword(passwords.currentPassword, { minLength: 1 }),
      newPassword: validateStrongPassword(passwords.newPassword),
      confirmPassword: validateConfirmPassword(passwords.newPassword, passwords.confirmPassword),
    };
    setPassErrors(next);
    if (next.currentPassword) {
      curPassRef.current?.focus();
      return;
    }
    if (next.newPassword) {
      newPassRef.current?.focus();
      return;
    }
    if (next.confirmPassword) {
      confirmPassRef.current?.focus();
      return;
    }
    if (savingPassword) return;

    setSavingPassword(true);
    try {
      await userApi.changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success(t('Đổi mật khẩu thành công'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Đổi mật khẩu thất bại')));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async () => {
    if (!confirmRevoke || revokingSession) return;
    setRevokingSession(true);
    try {
      await userApi.revokeSession(confirmRevoke.id);
      setSessions((current) => current.filter((session) => session.id !== confirmRevoke.id));
      setConfirmRevoke(null);
      toast.success(t('Đã đăng xuất thiết bị'));
    } catch (error) {
      toast.error(getErrorMessage(error, t('Không thể đăng xuất thiết bị')));
    } finally {
      setRevokingSession(false);
    }
  };

  const handleSavePrivacy = async (event) => {
    event.preventDefault();
    const nextErrors = Object.fromEntries(
      Object.entries(privacy).map(([field, value]) => [
        field,
        value ? '' : t('Vui lòng chọn một tùy chọn'),
      ]),
    );
    setPrivacyErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean) || savingPrivacy) return;

    setSavingPrivacy(true);
    setPrivacyLoadError('');
    try {
      const saved = await userApi.updatePrivacySettings(privacy);
      if (!saved || typeof saved !== 'object') {
        throw new Error(t('Backend chưa trả cấu hình quyền riêng tư đã lưu'));
      }
      setPrivacy({
        onlineVisibility: saved.onlineVisibility ?? '',
        whoCanMessage: saved.whoCanMessage ?? '',
        whoCanCall: saved.whoCanCall ?? '',
      });
      toast.success(t('Đã lưu cài đặt quyền riêng tư'));
    } catch (error) {
      const message = getErrorMessage(error, t('Không thể lưu cài đặt quyền riêng tư'));
      setPrivacyLoadError(message);
      toast.error(message);
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deletingAccount) return;
    setDeletingAccount(true);
    try {
      await userApi.deleteAccount({ currentPassword: deletePassword });
      logout();
      toast.success(t('Tài khoản đã được xóa'));
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error(getErrorMessage(error, t('Không thể xóa tài khoản')));
    } finally {
      setDeletingAccount(false);
    }
  };

  // Ảnh đại diện đã lưu là "/api/users/..." cần token, nên tải qua useAvatarSrc
  const savedAvatarSrc = useAvatarSrc(user?.avatarUrl);
  const avatarSrc = preview || savedAvatarSrc;
  const strength = getPasswordStrength(passwords.newPassword);

  return (
    <main className="profile-page">
      <h1 className="profile-title">{t('Hồ sơ cá nhân')}</h1>

      {profileLoadError && !user && (
        <div className="mb-4">
          <NetworkErrorState
            compact
            title={t('Không tải được hồ sơ')}
            message={profileLoadError}
            retrying={loadingProfile}
            onRetry={fetchProfile}
          />
        </div>
      )}

      {loadingProfile && !user ? (
        <ProfileSkeleton />
      ) : (
      <form className="profile-info" onSubmit={handleUpdateProfile} noValidate>
        <div>
          <div className="profile-avatar">
            {avatarSrc ? (
              <img id="avatarPreview" src={avatarSrc} alt={t('Ảnh đại diện')} />
            ) : (
              <div className="profile-avatar-placeholder" aria-hidden="true">
                {(form.fullName || 'U').trim().charAt(0).toUpperCase()}
              </div>
            )}
            <button
              type="button"
              className="avatar-upload"
              title={t('Đổi ảnh đại diện')}
              aria-label={t('Đổi ảnh đại diện')}
              onClick={() => setCropperOpen(true)}
            >
              <img src="/assets/upload.svg" height="24" alt="" />
            </button>
            {avatarFile && (
              <button
                type="button"
                className="avatar-upload avatar-upload-cancel"
                aria-label={t('Bỏ ảnh đại diện mới')}
                title={t('Bỏ ảnh đại diện mới')}
                onClick={() => {
                  setAvatarFile(null);
                  setPreview(null);
                }}
              >
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            )}
          </div>
        </div>

        <div className="profile-fields">
          <div>
            <label htmlFor="fullName" className="form-label">
              {t('Họ và tên')}
            </label>
            <input
              ref={fullNameRef}
              type="text"
              id="fullName"
              className={`form-control ${profileErrors.fullName ? 'is-invalid' : ''}`}
              value={form.fullName}
              aria-invalid={Boolean(profileErrors.fullName)}
              onChange={setField('fullName')}
            />
            {profileErrors.fullName && (
              <div className="field-error" role="alert">
                {profileErrors.fullName}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="email" className="form-label">
              {t('Email')}
            </label>
            <input
              ref={emailRef}
              type="email"
              id="email"
              className={`form-control ${profileErrors.email ? 'is-invalid' : ''}`}
              value={form.email}
              aria-invalid={Boolean(profileErrors.email)}
              onChange={setField('email')}
            />
            {profileErrors.email && (
              <div className="field-error" role="alert">
                {profileErrors.email}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="phone" className="form-label">
              {t('Số điện thoại')}
            </label>
            <input
              type="tel"
              id="phone"
              className="form-control"
              value={form.phone}
              disabled
              title={t('Số điện thoại định danh tài khoản')}
            />
          </div>

          {/* Bỏ ô Giới tính: BE không có trường này nên ô chỉ hiện mà không lưu được */}
          <div className="profile-submit">
            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={savingProfile}
              loadingText={t('Đang lưu...')}
            >
              {t('Cập nhật')}
            </LoadingButton>
          </div>
        </div>
      </form>
      )}

      <h2 className="profile-title">{t('Đổi mật khẩu')}</h2>

      <form className="password-fields" onSubmit={handleChangePassword} noValidate>
        <div>
          <label htmlFor="currentPassword" className="form-label">
            {t('Mật khẩu hiện tại')}
          </label>
          <PasswordInput
            ref={curPassRef}
            id="currentPassword"
            autoComplete="current-password"
            value={passwords.currentPassword}
            hasError={Boolean(passErrors.currentPassword)}
            onChange={setPassword('currentPassword')}
          />
          {passErrors.currentPassword && (
            <div className="field-error" role="alert">
              {passErrors.currentPassword}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="newPassword" className="form-label">
            {t('Mật khẩu mới')}
          </label>
          <PasswordInput
            ref={newPassRef}
            id="newPassword"
            placeholder={t('Ít nhất 8 ký tự')}
            autoComplete="new-password"
            value={passwords.newPassword}
            hasError={Boolean(passErrors.newPassword)}
            onChange={setPassword('newPassword')}
          />
          {passwords.newPassword && (
            <div className={`password-strength ${strength.level}`} aria-live="polite">
              <span className="strength-bars">
                <i className={strength.score >= 1 ? 'on' : ''}></i>
                <i className={strength.score >= 2 ? 'on' : ''}></i>
                <i className={strength.score >= 3 ? 'on' : ''}></i>
              </span>
              <span>
                {t('Độ mạnh:')} {strength.label}
              </span>
            </div>
          )}
          {passErrors.newPassword && (
            <div className="field-error" role="alert">
              {passErrors.newPassword}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="form-label">
            {t('Nhập lại mật khẩu')}
          </label>
          <PasswordInput
            ref={confirmPassRef}
            id="confirmPassword"
            autoComplete="new-password"
            value={passwords.confirmPassword}
            hasError={Boolean(passErrors.confirmPassword)}
            onChange={setPassword('confirmPassword')}
          />
          {passErrors.confirmPassword && (
            <div className="field-error" role="alert">
              {passErrors.confirmPassword}
            </div>
          )}
        </div>

        <div className="password-submit">
          <LoadingButton
            type="submit"
            className="btn btn-primary"
            loading={savingPassword}
            loadingText={t('Đang đổi...')}
          >
            {t('Đổi mật khẩu')}
          </LoadingButton>
        </div>
      </form>

      <section className="account-settings-section" aria-labelledby="language-title">
        <h2 id="language-title" className="profile-title">
          {t('Ngôn ngữ')}
        </h2>
        <div className="d-flex align-items-center gap-3">
          <label htmlFor="language-setting" className="form-label mb-0">
            {t('Ngôn ngữ giao diện')}
          </label>
          <select
            id="language-setting"
            className="form-select"
            style={{ maxWidth: 220 }}
            value={i18n.resolvedLanguage}
            onChange={(event) => i18n.changeLanguage(event.target.value)}
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </div>
      </section>

      <section className="account-settings-section" aria-labelledby="sessions-title">
        <h2 id="sessions-title" className="profile-title">
          {t('Thiết bị đang đăng nhập')}
        </h2>
        {sessionsError ? (
          <NetworkErrorState
            compact
            title={t('Không tải được thiết bị')}
            message={sessionsError}
            retrying={sessionsLoading}
            onRetry={loadSessions}
          />
        ) : sessionsLoading ? (
          <p role="status">{t('Đang tải phiên đăng nhập...')}</p>
        ) : sessions.length === 0 ? (
          <p className="text-muted-cnx">{t('Chưa có phiên đăng nhập nào được trả về.')}</p>
        ) : (
          <ul className="account-session-list">
            {sessions.map((session) => (
              <li key={session.id} className="account-session-row">
                <div>
                  <strong>{session.deviceName || t('Thiết bị')}</strong>
                  <div className="text-muted-cnx small">
                    {t('Hoạt động gần nhất:')} {session.lastActiveAt || t('Không rõ')}
                    {session.current && ` · ${t('Thiết bị hiện tại')}`}
                  </div>
                </div>
                {!session.current && (
                  <button
                    type="button"
                    className="btn btn-gray btn-sm"
                    onClick={() => setConfirmRevoke(session)}
                  >
                    {t('Đăng xuất')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="account-settings-section" aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="profile-title">
          {t('Quyền riêng tư')}
        </h2>
        {privacyLoadError && (
          <p className="account-settings-note" role="status">
            {privacyLoadError}
          </p>
        )}
        <form className="privacy-settings-form" onSubmit={handleSavePrivacy} noValidate>
          {[
            ['onlineVisibility', t('Ai có thể xem trạng thái online?')],
            ['whoCanMessage', t('Ai có thể nhắn tin cho bạn?')],
            ['whoCanCall', t('Ai có thể gọi cho bạn?')],
          ].map(([field, label]) => (
            <div key={field}>
              <label className="form-label" htmlFor={`privacy-${field}`}>
                {label}
              </label>
              <select
                id={`privacy-${field}`}
                className={`form-select ${privacyErrors[field] ? 'is-invalid' : ''}`}
                value={privacy[field]}
                disabled={privacyLoading || savingPrivacy}
                aria-invalid={Boolean(privacyErrors[field])}
                aria-describedby={privacyErrors[field] ? `privacy-${field}-error` : undefined}
                onChange={(event) => {
                  setPrivacy((current) => ({ ...current, [field]: event.target.value }));
                  setPrivacyErrors((current) => ({ ...current, [field]: '' }));
                }}
              >
                <option value="">{t('Chọn đối tượng')}</option>
                <option value="Everyone">{t('Mọi người')}</option>
                <option value="Friends">{t('Bạn bè')}</option>
                <option value="Nobody">{t('Không ai')}</option>
              </select>
              {privacyErrors[field] && (
                <div id={`privacy-${field}-error`} className="field-error" role="alert">
                  {privacyErrors[field]}
                </div>
              )}
            </div>
          ))}
          <LoadingButton
            type="submit"
            className="btn btn-primary"
            loading={savingPrivacy}
            loadingText={t('Đang lưu...')}
          >
            {t('Lưu quyền riêng tư')}
          </LoadingButton>
        </form>
      </section>

      <section
        className="account-settings-section danger-zone"
        aria-labelledby="delete-account-title"
      >
        <h2 id="delete-account-title" className="profile-title">
          {t('Xóa tài khoản')}
        </h2>
        <p className="text-muted-cnx">
          {t('Thao tác này không thể hoàn tác. API xóa tài khoản chưa có trong hợp đồng backend.')}
        </p>
        <div className="delete-account-fields">
          <div>
            <label htmlFor="delete-account-password" className="form-label">
              {t('Mật khẩu hiện tại')}
            </label>
            <input
              id="delete-account-password"
              type="password"
              className={`form-control ${deletePasswordError ? 'is-invalid' : ''}`}
              autoComplete="current-password"
              value={deletePassword}
              aria-invalid={Boolean(deletePasswordError)}
              aria-describedby={deletePasswordError ? 'delete-account-password-error' : undefined}
              onChange={(event) => {
                setDeletePassword(event.target.value);
                setDeletePasswordError('');
              }}
            />
            {deletePasswordError && (
              <div id="delete-account-password-error" className="field-error" role="alert">
                {deletePasswordError}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="delete-account-confirmation" className="form-label">
              {t('Nhập XOA TAI KHOAN để xác nhận')}
            </label>
            <input
              id="delete-account-confirmation"
              type="text"
              className={`form-control ${deleteConfirmationError ? 'is-invalid' : ''}`}
              value={deleteConfirmation}
              onChange={(event) => {
                setDeleteConfirmation(event.target.value);
                setDeleteConfirmationError('');
              }}
              aria-invalid={Boolean(deleteConfirmationError)}
              aria-describedby={
                deleteConfirmationError ? 'delete-account-confirm-error' : undefined
              }
            />
            {deleteConfirmationError && (
              <div id="delete-account-confirm-error" className="field-error" role="alert">
                {deleteConfirmationError}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-danger-cnx"
            onClick={() => {
              const passwordError = validatePassword(deletePassword, { minLength: 1 });
              const confirmationError =
                deleteConfirmation === 'XOA TAI KHOAN' ? '' : t('Vui lòng nhập đúng cụm xác nhận');
              setDeletePasswordError(passwordError);
              setDeleteConfirmationError(confirmationError);
              if (!passwordError && !confirmationError) setConfirmDeleteAccount(true);
            }}
          >
            {t('Xóa tài khoản')}
          </button>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(confirmRevoke)}
        title={t('Đăng xuất thiết bị')}
        message={t('Bạn có chắc muốn kết thúc phiên trên "{{device}}"?', {
          device: confirmRevoke?.deviceName || t('thiết bị này'),
        })}
        confirmLabel={t('Đăng xuất')}
        danger
        loading={revokingSession}
        onConfirm={handleRevokeSession}
        onCancel={() => setConfirmRevoke(null)}
      />
      <ConfirmModal
        open={confirmDeleteAccount}
        title={t('Xóa tài khoản vĩnh viễn')}
        message={t(
          'Bạn chắc chắn muốn xóa tài khoản? Yêu cầu sẽ chỉ được thực hiện khi backend hỗ trợ API này.',
        )}
        confirmLabel={t('Xóa tài khoản')}
        danger
        loading={deletingAccount}
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDeleteAccount(false)}
      />
      <ImageCropper
        open={cropperOpen}
        image={avatarSrc || null}
        aspect={1}
        cropShape="round"
        onCancel={() => setCropperOpen(false)}
        onSave={(blob) => {
          const file =
            blob instanceof File
              ? blob
              : new File([blob], 'avatar.webp', { type: blob.type || 'image/webp' });
          setAvatarFile(file);
          setPreview(URL.createObjectURL(file));
          setCropperOpen(false);
        }}
      />
    </main>
  );
}
