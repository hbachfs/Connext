import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Avatar from '../common/Avatar.jsx';
import ConfirmModal from '../common/ConfirmModal.jsx';
import { compressImage } from '../../utils/compressImage';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../store/uiStore';
import * as chatApi from '../../api/chatApi';
import { getErrorMessage } from '../../utils/error';
import { sameId } from '../../utils/format';
import { useFriendStore } from '../../store/friendStore';
import * as friendApi from '../../api/friendApi';
import { downloadConversationFile } from '../../api/mediaApi';
import useAuthedBlobUrl from '../common/useAuthedBlobUrl';
import { useTranslation } from 'react-i18next';

function MediaThumbnail({ conversationId, item, index }) {
  const { t } = useTranslation();
  const { url, error, loading } = useAuthedBlobUrl(conversationId, item.id);
  if (loading) return <div className="conv-media-thumb conv-media-loading">{t('Đang tải...')}</div>;
  if (error || !url) {
    return (
      <div className="conv-media-thumb conv-media-empty">{error || t('Không thể tải ảnh')}</div>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="conv-media-thumb">
      <img
        src={url}
        alt={item.fileName ?? t('Ảnh {{number}}', { number: index + 1 })}
        loading="lazy"
      />
    </a>
  );
}

function MediaFileRow({ conversationId, item, index }) {
  const { t } = useTranslation();
  const handleDownload = async () => {
    try {
      await downloadConversationFile(conversationId, item.id, item.fileName);
    } catch (error) {
      toast.error(getErrorMessage(error, t('Không thể tải tệp xuống')));
    }
  };
  return (
    <button type="button" className="conv-file-item" onClick={handleDownload}>
      <i className="bi bi-file-earmark" aria-hidden="true" />
      <span className="conv-file-name">
        {item.fileName ?? t('File {{number}}', { number: index + 1 })}
      </span>
      <i className="bi bi-download conv-file-dl" aria-hidden="true" />
    </button>
  );
}

// Panel thông tin hội thoại — hiện bên phải ChatPanel
export default function ConversationInfoPanel({ onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentConvId = useChatStore((s) => s.currentConvId);
  const conv = useChatStore((s) => s.conversations.find((c) => sameId(c.id, s.currentConvId)));
  const currentConvMembers = useChatStore((s) => s.currentConvMembers);
  const currentConvMembersLoading = useChatStore((s) => s.currentConvMembersLoading);
  const currentConvMembersError = useChatStore((s) => s.currentConvMembersError);
  const loadConvMembers = useChatStore((s) => s.loadConvMembers);
  const addConvMember = useChatStore((s) => s.addConvMemberLocal);
  const removeConvMember = useChatStore((s) => s.removeConvMemberLocal);
  const updateMemberRole = useChatStore((s) => s.updateMemberRoleLocal);
  const removeConversation = useChatStore((s) => s.removeConversation);
  const updateConversationLocal = useChatStore((s) => s.updateConversationLocal);
  const me = useAuthStore((s) => s.user);
  const friends = useFriendStore((s) => s.friends);
  const blockUserLocal = useFriendStore((s) => s.blockUserLocal);
  const unblockUserLocal = useFriendStore((s) => s.unblockUserLocal);
  const blockedUsers = useFriendStore((s) => s.blockedUsers);
  const blockedUsersError = useFriendStore((s) => s.blockedUsersError);

  // Tab đang chọn trong panel
  const [tab, setTab] = useState('info'); // 'info' | 'media' | 'files'
  const [mediaImages, setMediaImages] = useState([]);
  const [mediaFiles, setMediaFiles] = useState([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState('');

  // Sửa tên nhóm inline
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const nameInputRef = useRef(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef(null);

  // Thêm thành viên
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMemberQuery, setAddMemberQuery] = useState('');
  const [addMemberBusyId, setAddMemberBusyId] = useState(null);

  // Xác nhận xóa thành viên / rời nhóm
  const [confirmKick, setConfirmKick] = useState(null); // { member }
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDisband, setConfirmDisband] = useState(false);
  const [disbandBusy, setDisbandBusy] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [kickBusy, setKickBusy] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState(null);

  // Tải lại thành viên khi mở panel
  useEffect(() => {
    if (currentConvId && conv?.isGroup) {
      loadConvMembers(currentConvId);
    }
  }, [currentConvId, conv?.isGroup, loadConvMembers]);

  // Tải media khi chuyển tab
  useEffect(() => {
    if (!currentConvId || tab === 'info') return;
    setMediaLoading(true);
    setMediaError('');
    const kind = tab === 'media' ? 'image' : 'file';
    chatApi
      .getConversationMedia(currentConvId, kind)
      .then((items) => {
        if (tab === 'media') setMediaImages(items);
        else setMediaFiles(items);
      })
      .catch((error) => {
        setMediaError(getErrorMessage(error, t('Không thể tải danh sách tệp')));
      })
      .finally(() => setMediaLoading(false));
  }, [currentConvId, tab, t]);

  // Khởi tạo tên khi vào chế độ chỉnh sửa
  useEffect(() => {
    if (editingName) {
      setNameValue(conv?.name || '');
      setTimeout(() => nameInputRef.current?.focus(), 50);
    }
  }, [editingName, conv?.name]);

  if (!conv) return null;

  const isGroup = conv.isGroup;
  const myMember = currentConvMembers.find((m) => sameId(m.id, me?.id));
  const myRole = myMember?.role;
  // Quản trị viên: đổi tên, ảnh nhóm, vai trò. Chủ nhóm (người tạo): thêm/xóa thành viên, giải tán
  // (BE chỉ cho người tạo nhóm làm 3 việc này — mục 15, 16, 17 của thầy).
  const isAdmin = myRole === 'Admin';
  const isOwner = Boolean(myMember?.isOwner);

  // Danh sách bạn chưa trong nhóm để thêm
  const friendsNotInGroup = friends.filter(
    (f) => !currentConvMembers.some((m) => sameId(m.id, f.id)),
  );
  const filteredFriends = addMemberQuery.trim()
    ? friendsNotInGroup.filter((f) => f.name.toLowerCase().includes(addMemberQuery.toLowerCase()))
    : friendsNotInGroup;

  // Kiểm tra xem người dùng kia có bị chặn không (hội thoại 1-1)
  const otherUser = !isGroup ? currentConvMembers.find((m) => !sameId(m.id, me?.id)) : null;
  const isBlocked = otherUser ? blockedUsers.some((b) => sameId(b.id, otherUser.id)) : false;

  // ----- Handlers -----
  const handleSaveName = async () => {
    const trimmed = nameValue.trim();
    if (!trimmed || trimmed === conv.name) {
      setEditingName(false);
      return;
    }
    setNameBusy(true);
    try {
      await chatApi.renameConversation(currentConvId, trimmed);
      updateConversationLocal(currentConvId, { name: trimmed });
      toast.success(t('Đã đổi tên nhóm'));
      setEditingName(false);
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể đổi tên nhóm')));
    } finally {
      setNameBusy(false);
    }
  };

  // Chọn ảnh từ máy → nén → PUT /Conversations/{id}/avatar/upload (chỉ quản trị viên)
  const handleGroupAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || avatarBusy) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('Vui lòng chọn tệp hình ảnh hợp lệ'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('Ảnh nhóm tối đa 5MB'));
      return;
    }
    setAvatarBusy(true);
    try {
      const { avatarUrl } = await chatApi.uploadGroupAvatar(
        currentConvId,
        await compressImage(file),
      );
      updateConversationLocal(currentConvId, { avatarUrl });
      toast.success(t('Đã cập nhật ảnh nhóm'));
    } catch (error) {
      toast.error(getErrorMessage(error, t('Không thể cập nhật ảnh nhóm')));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleAddMember = async (friend) => {
    setAddMemberBusyId(friend.id);
    try {
      await chatApi.addToGroup(currentConvId, friend.id);
      addConvMember(currentConvId, friend.id, friend);
      toast.success(t('Đã thêm {{name}} vào nhóm', { name: friend.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể thêm thành viên')));
    } finally {
      setAddMemberBusyId(null);
    }
  };

  const handleKickMember = async () => {
    if (!confirmKick || kickBusy) return;
    setKickBusy(true);
    try {
      await chatApi.removeGroupMember(currentConvId, confirmKick.member.id);
      removeConvMember(confirmKick.member.id);
      toast.success(t('Đã xóa {{name}} khỏi nhóm', { name: confirmKick.member.name }));
      setConfirmKick(null);
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể xóa thành viên')));
    } finally {
      setKickBusy(false);
    }
  };

  const handleChangeRole = async (member, newRole) => {
    if (roleBusyId) return;
    setRoleBusyId(member.id);
    try {
      await chatApi.changeMemberRole(currentConvId, member.id, newRole);
      updateMemberRole(currentConvId, member.id, newRole);
      toast.success(
        t(newRole === 'Admin' ? 'Đã thăng quyền {{name}}' : 'Đã hạ cấp {{name}}', {
          name: member.name,
        }),
      );
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể thay đổi vai trò')));
    } finally {
      setRoleBusyId(null);
    }
  };

  const handleLeaveGroup = async () => {
    if (leaveBusy) return;
    setLeaveBusy(true);
    try {
      await chatApi.leaveGroup(currentConvId);
      removeConversation(currentConvId);
      toast.success(t('Đã rời khỏi nhóm'));
      navigate('/chat');
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể rời nhóm')));
      return;
    } finally {
      setLeaveBusy(false);
    }
    setConfirmLeave(false);
  };

  // Mục 17: trưởng nhóm giải tán nhóm
  const handleDisbandGroup = async () => {
    if (disbandBusy) return;
    setDisbandBusy(true);
    try {
      await chatApi.disbandGroup(currentConvId);
      removeConversation(currentConvId);
      toast.success(t('Đã giải tán nhóm'));
      setConfirmDisband(false);
      navigate('/chat');
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể giải tán nhóm')));
    } finally {
      setDisbandBusy(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!otherUser) return;
    try {
      if (isBlocked) {
        await friendApi.unblockUser(otherUser.id);
        unblockUserLocal(otherUser.id);
        toast.success(t('Đã bỏ chặn người dùng'));
      } else {
        await friendApi.blockUser(otherUser.id);
        blockUserLocal(otherUser);
        toast.success(t('Đã chặn người dùng'));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, t('Thao tác thất bại')));
    }
  };

  return (
    <div className="conv-info-panel">
      {/* Header */}
      <div className="conv-info-header">
        <span className="conv-info-title">{t(isGroup ? 'Thông tin nhóm' : 'Thông tin')}</span>
        <button className="icon-btn" onClick={onClose} aria-label={t('Đóng panel thông tin')}>
          <i className="bi bi-x-lg" />
        </button>
      </div>

      {/* Avatar + tên */}
      <div className="conv-info-identity">
        <div className="conv-info-avatar-wrap">
          <Avatar src={conv.avatarUrl} name={conv.name} size={72} className="conv-info-avatar" />
        </div>
        {isGroup && isAdmin && (
          <>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              className="hidden"
              onChange={handleGroupAvatarFile}
            />
            <button
              type="button"
              className="btn-link"
              disabled={avatarBusy}
              onClick={() => avatarInputRef.current?.click()}
            >
              {avatarBusy ? t('Đang tải ảnh lên...') : t('Đổi ảnh nhóm')}
            </button>
          </>
        )}
        {editingName ? (
          <div className="conv-info-name-edit">
            <input
              ref={nameInputRef}
              className="conv-info-name-input"
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveName();
                if (e.key === 'Escape') setEditingName(false);
              }}
              maxLength={100}
              disabled={nameBusy}
              aria-label={t('Tên nhóm')}
            />
            <div className="conv-info-name-actions">
              <button
                className="btn-link"
                onClick={() => setEditingName(false)}
                disabled={nameBusy}
              >
                {t('Hủy')}
              </button>
              <button className="btn-primary-sm" onClick={handleSaveName} disabled={nameBusy}>
                {nameBusy ? <i className="bi bi-arrow-repeat spin" /> : t('Lưu')}
              </button>
            </div>
          </div>
        ) : (
          <div className="conv-info-name-row">
            <span className="conv-info-name">{conv.name}</span>
            {isGroup && isAdmin && (
              <button
                className="icon-btn icon-btn-sm"
                onClick={() => setEditingName(true)}
                aria-label={t('Đổi tên nhóm')}
                title={t('Đổi tên nhóm')}
              >
                <i className="bi bi-pencil" />
              </button>
            )}
          </div>
        )}

        {/* Trạng thái (DM) */}
        {!isGroup && otherUser && (
          <span className={`conv-info-status ${otherUser.online ? 'online' : ''}`}>
            {t(otherUser.online ? 'Đang hoạt động' : 'Ngoại tuyến')}
          </span>
        )}
        {/* Số thành viên (nhóm) */}
        {isGroup && (
          <span className="conv-info-status">
            {t('{{count}} thành viên', { count: currentConvMembers.length })}
          </span>
        )}
      </div>

      {/* Tab nav */}
      <div className="conv-info-tabs">
        {[
          { key: 'info', label: t(isGroup ? 'Thành viên' : 'Thông tin') },
          { key: 'media', label: t('Ảnh') },
          { key: 'files', label: t('File') },
        ].map((t) => (
          <button
            key={t.key}
            className={`conv-info-tab ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Nội dung tab */}
      <div className="conv-info-body">
        {/* -------- Tab thông tin / thành viên -------- */}
        {tab === 'info' && (
          <div className="conv-info-members">
            {isGroup ? (
              <>
                {/* Nút thêm thành viên: chỉ chủ nhóm */}
                {isOwner && (
                  <button
                    className="add-member-btn"
                    onClick={() => setAddMemberOpen((v) => !v)}
                    aria-expanded={addMemberOpen}
                  >
                    <i className="bi bi-person-plus" /> {t('Thêm thành viên')}
                  </button>
                )}

                {/* Hộp tìm kiếm bạn để thêm */}
                {addMemberOpen && (
                  <div className="add-member-dropdown">
                    <input
                      className="add-member-search"
                      placeholder={t('Tìm bạn...')}
                      value={addMemberQuery}
                      onChange={(e) => setAddMemberQuery(e.target.value)}
                      autoFocus
                    />
                    <div className="add-member-list">
                      {filteredFriends.length === 0 ? (
                        <div className="add-member-empty">
                          {t(addMemberQuery ? 'Không tìm thấy' : 'Tất cả bạn bè đã trong nhóm')}
                        </div>
                      ) : (
                        filteredFriends.slice(0, 10).map((f) => (
                          <div key={f.id} className="add-member-item">
                            <Avatar src={f.avatarUrl} name={f.name} size={32} />
                            <span className="add-member-name">{f.name}</span>
                            <button
                              className="btn-primary-sm"
                              onClick={() => handleAddMember(f)}
                              disabled={addMemberBusyId === f.id}
                            >
                              {addMemberBusyId === f.id ? (
                                <i className="bi bi-arrow-repeat spin" />
                              ) : (
                                t('Thêm')
                              )}
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Danh sách thành viên */}
                {currentConvMembersLoading ? (
                  <div className="conv-media-empty" role="status">
                    {t('Đang tải thành viên...')}
                  </div>
                ) : currentConvMembersError ? (
                  <div className="conv-media-empty" role="alert">
                    {currentConvMembersError}
                  </div>
                ) : currentConvMembers.length === 0 ? (
                  <div className="conv-media-empty" role="status">
                    {t('Nhóm hiện chưa có thành viên nào.')}
                  </div>
                ) : (
                  currentConvMembers.map((member) => {
                    const isMe = sameId(member.id, me?.id);
                    const memberIsAdmin = member.role === 'Admin';
                    return (
                      <div key={member.id} className="member-row">
                        <Avatar src={member.avatarUrl} name={member.name} size={36} />
                        <div className="member-info">
                          <span className="member-name">
                            {member.name}
                            {isMe && <span className="member-me-badge"> ({t('Bạn')})</span>}
                          </span>
                          {member.isOwner ? (
                            <span className="member-role-badge">{t('Trưởng nhóm')}</span>
                          ) : (
                            memberIsAdmin && (
                              <span className="member-role-badge">{t('Quản trị viên')}</span>
                            )
                          )}
                        </div>
                        {/* Hành động: quản trị viên đổi vai trò, chủ nhóm xóa thành viên.
                            Không thao tác với chính mình và với chủ nhóm. */}
                        {isAdmin && !isMe && !member.isOwner && (
                          <div className="member-actions">
                            <button
                              className="icon-btn icon-btn-sm"
                              title={t(
                                memberIsAdmin
                                  ? 'Hạ cấp xuống thành viên'
                                  : 'Thăng lên quản trị viên',
                              )}
                              aria-label={t(
                                memberIsAdmin ? 'Hạ cấp {{name}}' : 'Thăng quyền {{name}}',
                                { name: member.name },
                              )}
                              disabled={sameId(roleBusyId, member.id)}
                              onClick={() =>
                                handleChangeRole(member, memberIsAdmin ? 'Member' : 'Admin')
                              }
                            >
                              {sameId(roleBusyId, member.id) ? (
                                <i className="bi bi-arrow-repeat spin" aria-hidden="true" />
                              ) : (
                                <i
                                  className={`bi ${memberIsAdmin ? 'bi-person-dash' : 'bi-person-up'}`}
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                            {isOwner && (
                              <button
                                className="icon-btn icon-btn-sm icon-btn-danger"
                                title={t('Xóa khỏi nhóm')}
                                onClick={() => setConfirmKick({ member })}
                              >
                                <i className="bi bi-x-circle" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Rời nhóm */}
                <button className="leave-group-btn" onClick={() => setConfirmLeave(true)}>
                  <i className="bi bi-box-arrow-right" /> {t('Rời nhóm')}
                </button>

                {/* Giải tán nhóm: chỉ chủ nhóm (người tạo) thấy */}
                {isOwner && (
                  <button
                    className="leave-group-btn disband-group-btn"
                    onClick={() => setConfirmDisband(true)}
                  >
                    <i className="bi bi-trash3" /> {t('Giải tán nhóm')}
                  </button>
                )}
              </>
            ) : (
              /* DM — hiện thông tin người kia + nút chặn */
              <div className="dm-info">
                {otherUser && (
                  <>
                    {otherUser.phone && (
                      <div className="dm-info-row">
                        <i className="bi bi-telephone" />
                        <span>{otherUser.phone}</span>
                      </div>
                    )}
                    {blockedUsersError && !isBlocked && (
                      <p className="text-muted-cnx small" role="status">
                        {t(
                          'Chưa tải được trạng thái chặn. Bạn vẫn có thể gửi yêu cầu chặn; nếu người này đã bị chặn, máy chủ có thể từ chối yêu cầu.',
                        )}
                      </p>
                    )}
                    <button
                      className={`block-btn ${isBlocked ? 'blocked' : ''}`}
                      onClick={handleBlockToggle}
                    >
                      <i
                        className={`bi ${isBlocked ? 'bi-slash-circle' : 'bi-shield-exclamation'}`}
                      />
                      {t(isBlocked ? 'Bỏ chặn người dùng' : 'Chặn người dùng')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* -------- Tab Ảnh -------- */}
        {tab === 'media' && (
          <div className="conv-media-grid">
            {mediaLoading ? (
              <div className="conv-media-loading">
                <i className="bi bi-arrow-repeat spin" /> {t('Đang tải...')}
              </div>
            ) : mediaError ? (
              <div className="conv-media-empty" role="alert">
                {mediaError}
              </div>
            ) : mediaImages.length === 0 ? (
              <div className="conv-media-empty">{t('Chưa có ảnh nào được chia sẻ')}</div>
            ) : (
              mediaImages.map((item, i) => (
                <MediaThumbnail
                  key={item.id ?? i}
                  conversationId={currentConvId}
                  item={item}
                  index={i}
                />
              ))
            )}
          </div>
        )}

        {/* -------- Tab File -------- */}
        {tab === 'files' && (
          <div className="conv-files-list">
            {mediaLoading ? (
              <div className="conv-media-loading">
                <i className="bi bi-arrow-repeat spin" /> {t('Đang tải...')}
              </div>
            ) : mediaError ? (
              <div className="conv-media-empty" role="alert">
                {mediaError}
              </div>
            ) : mediaFiles.length === 0 ? (
              <div className="conv-media-empty">{t('Chưa có file nào được chia sẻ')}</div>
            ) : (
              mediaFiles.map((item, i) => (
                <MediaFileRow
                  key={item.id ?? i}
                  conversationId={currentConvId}
                  item={item}
                  index={i}
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* Confirm xóa thành viên */}
      <ConfirmModal
        open={Boolean(confirmKick)}
        title={t('Xóa thành viên')}
        message={t('Xóa {{name}} khỏi nhóm?', { name: confirmKick?.member?.name })}
        confirmLabel={t('Xóa')}
        danger
        loading={kickBusy}
        onConfirm={handleKickMember}
        onCancel={() => setConfirmKick(null)}
      />

      {/* Confirm rời nhóm */}
      <ConfirmModal
        open={confirmLeave}
        title={t('Rời nhóm')}
        message={t('Bạn có chắc muốn rời khỏi nhóm này?')}
        confirmLabel={t('Rời nhóm')}
        danger
        loading={leaveBusy}
        onConfirm={handleLeaveGroup}
        onCancel={() => setConfirmLeave(false)}
      />

      {/* Confirm giải tán nhóm */}
      <ConfirmModal
        open={confirmDisband}
        title={t('Giải tán nhóm')}
        message={t(
          'Nhóm và toàn bộ tin nhắn, ảnh, file trong nhóm sẽ bị xóa với mọi thành viên. Không thể hoàn tác.',
        )}
        confirmLabel={t('Giải tán nhóm')}
        danger
        loading={disbandBusy}
        onConfirm={handleDisbandGroup}
        onCancel={() => setConfirmDisband(false)}
      />
    </div>
  );
}
