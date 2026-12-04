import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Avatar from '../components/common/Avatar.jsx';
import { ContactsGridSkeleton } from '../components/common/Skeleton.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import NetworkErrorState from '../components/common/NetworkErrorState.jsx';
import { useFriendStore } from '../store/friendStore';
import { toast, useUiStore } from '../store/uiStore';
import * as friendApi from '../api/friendApi';
import * as chatApi from '../api/chatApi';
import { getErrorMessage } from '../utils/error';
import { useTranslation } from 'react-i18next';

const PER_PAGE = 12;

export default function ContactsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openModal = useUiStore((s) => s.openModal);
  const {
    friends,
    requests,
    sentRequests,
    suggestions,
    blockedUsers,
    requestsError,
    suggestionsError,
    blockedUsersError,
    loading,
    error,
    loadFriends,
    loadRequests,
    loadSuggestions,
    loadBlockedUsers,
    removeFriend,
    removeRequest,
    acceptRequest,
    addSentRequest,
    cancelSentRequestLocal,
    blockUserLocal,
    unblockUserLocal,
  } = useFriendStore();

  // 'all' | 'online' | 'invite' | 'sent' | 'blocked'
  const [tab, setTab] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [sortOpen, setSortOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);

  // Tải tất cả dữ liệu khi mount
  useEffect(() => {
    loadFriends();
    loadRequests();
    loadSuggestions();
    loadBlockedUsers();
  }, [loadFriends, loadRequests, loadSuggestions, loadBlockedUsers]);

  // Đóng dropdown sort khi click ngoài
  useEffect(() => {
    const onClick = (e) => {
      if (!e.target.closest('.sort-wrap')) setSortOpen(false);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  const onlineCount = friends.filter((f) => f.online).length;

  // Danh sách hiển thị theo tab
  const list = useMemo(() => {
    let source;
    if (tab === 'invite') source = requests;
    else if (tab === 'online') source = friends.filter((f) => f.online);
    else if (tab === 'sent') source = sentRequests;
    else if (tab === 'blocked') source = blockedUsers;
    else source = friends;

    const kw = keyword.trim().toLowerCase();
    const filtered = kw ? source.filter((x) => (x.name ?? '').toLowerCase().includes(kw)) : source;

    // Chỉ sắp xếp tab không phải sent/blocked (không cần)
    if (tab === 'sent' || tab === 'blocked') return filtered;
    return [...filtered].sort(
      (a, b) => a.name.localeCompare(b.name, 'vi') * (sortDir === 'asc' ? 1 : -1),
    );
  }, [tab, friends, requests, sentRequests, blockedUsers, keyword, sortDir]);

  const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = list.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  let start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, start + 4);
  start = Math.max(1, end - 4);
  const pageNumbers = Array.from({ length: end - start + 1 }, (_, i) => start + i);

  const goPage = (e, p) => {
    e.preventDefault();
    if (p >= 1 && p <= totalPages) setPage(p);
  };

  const changeTab = (t) => {
    setTab(t);
    setPage(1);
  };

  const chooseSort = (dir) => {
    setSortDir(dir);
    setSortOpen(false);
    setPage(1);
  };

  // ---- Handlers ----
  const handleMessage = async (friend) => {
    setBusyId(friend.id);
    try {
      const conv = await chatApi.getOrCreateDirectConversation(friend.id);
      if (conv?.id) navigate(`/chat/${conv.id}`);
      else toast.error(t('Không mở được cuộc trò chuyện'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không mở được cuộc trò chuyện')));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfriend = async (friend) => {
    setBusyId(friend.id);
    try {
      await friendApi.unfriend(friend.userId);
      removeFriend(friend.userId);
      toast.success(t('Đã hủy kết bạn với {{name}}', { name: friend.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Hủy kết bạn thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  const handleBlock = async (user) => {
    setBusyId(user.id);
    try {
      await friendApi.blockUser(user.id);
      blockUserLocal(user);
      toast.success(t('Đã chặn {{name}}', { name: user.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Chặn người dùng thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (user) => {
    setBusyId(user.id);
    try {
      await friendApi.unblockUser(user.id);
      unblockUserLocal(user.id);
      toast.success(t('Đã bỏ chặn {{name}}', { name: user.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Bỏ chặn thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (req) => {
    setBusyId(req.id);
    try {
      await friendApi.acceptFriendRequest(req.id);
      acceptRequest(req.id);
      toast.success(t('Đã trở thành bạn bè với {{name}}', { name: req.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Chấp nhận lời mời thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (req) => {
    setBusyId(req.id);
    try {
      await friendApi.declineFriendRequest(req.id);
      removeRequest(req.id);
      toast.info(t('Đã từ chối lời mời kết bạn'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Từ chối lời mời thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSent = async (req) => {
    setBusyId(req.id);
    try {
      await friendApi.cancelFriendRequest(req.id);
      cancelSentRequestLocal(req.id);
      toast.info(t('Đã thu hồi lời mời kết bạn'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Thu hồi lời mời thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSuggestion = async (user) => {
    setBusyId(user.id);
    try {
      await friendApi.sendFriendRequest({ phoneNumber: user.phone || user.phoneNumber });
      addSentRequest(user);
      toast.success(t('Đã gửi lời mời kết bạn tới {{name}}', { name: user.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Gửi lời mời thất bại')));
    } finally {
      setBusyId(null);
    }
  };

  // ----- Render -----
  const pill = (key, label) => (
    <button
      key={key}
      type="button"
      className={tab === key ? 'tab-pill active' : 'tab-pill'}
      aria-pressed={tab === key}
      onClick={() => changeTab(key)}
    >
      {label}
    </button>
  );

  const renderBody = () => {
    if (loading && friends.length === 0 && requests.length === 0) {
      return <ContactsGridSkeleton />;
    }
    if (error && friends.length === 0 && requests.length === 0) {
      return (
        <NetworkErrorState
          title={t('Không tải được danh bạ')}
          message={error}
          retrying={loading}
          onRetry={() => {
            loadFriends();
            loadRequests();
          }}
        />
      );
    }

    // Tab Lời mời đã gửi
    if (tab === 'sent') {
      if (requestsError) {
        return (
          <NetworkErrorState
            title={t('Không tải được lời mời đã gửi')}
            message={requestsError}
            onRetry={loadRequests}
          />
        );
      }
      if (sentRequests.length === 0) {
        return (
          <EmptyState
            icon="bi-send"
            title={t('Chưa gửi lời mời nào')}
            description={t('Các lời mời kết bạn bạn đã gửi sẽ xuất hiện ở đây.')}
            actionLabel={t('Thêm bạn')}
            onAction={() => openModal('addFriend')}
          />
        );
      }
      return (
        <div className="friend-grid">
          {pageItems.map((req) => (
            <div className="friend-card" key={req.id ?? req.userId}>
              <Avatar src={req.avatarUrl} name={req.name} />
              <div className="friend-name">{req.name}</div>
              <div className="friend-status">{t('Đang chờ xác nhận')}</div>
              <div className="friend-actions">
                <button
                  type="button"
                  className="btn btn-gray"
                  disabled={busyId === req.id}
                  onClick={() => handleCancelSent(req)}
                >
                  {busyId === req.id ? (
                    <i className="bi bi-arrow-repeat spin" />
                  ) : (
                    t('Thu hồi lời mời')
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Tab Đã chặn
    if (tab === 'blocked') {
      if (blockedUsersError) {
        return (
          <NetworkErrorState
            title={t('Không tải được danh sách đã chặn')}
            message={blockedUsersError}
            onRetry={loadBlockedUsers}
          />
        );
      }
      if (blockedUsers.length === 0) {
        return (
          <EmptyState
            icon="bi-slash-circle"
            title={t('Chưa chặn ai')}
            description={t('Danh sách người dùng bị chặn sẽ xuất hiện ở đây.')}
          />
        );
      }
      return (
        <div className="friend-grid">
          {pageItems.map((u) => (
            <div className="friend-card" key={u.id}>
              <Avatar src={u.avatarUrl} name={u.name} />
              <div className="friend-name">{u.name}</div>
              <div className="friend-status">{t('Đã chặn')}</div>
              <div className="friend-actions">
                <button
                  type="button"
                  className="btn btn-gray"
                  disabled={busyId === u.id}
                  onClick={() => handleUnblock(u)}
                >
                  {busyId === u.id ? <i className="bi bi-arrow-repeat spin" /> : t('Bỏ chặn')}
                </button>
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Tab lời mời nhận được
    if (tab === 'invite') {
      if (requestsError) {
        return (
          <NetworkErrorState
            title={t('Không tải được lời mời kết bạn')}
            message={requestsError}
            onRetry={loadRequests}
          />
        );
      }
      if (pageItems.length === 0) {
        return (
          <EmptyState
            icon="bi-person-plus"
            title={t('Chưa có lời mời kết bạn nào')}
            description={t('Bạn có thể tìm bạn qua số điện thoại để gửi lời mời kết bạn.')}
            actionLabel={t('Thêm bạn')}
            onAction={() => openModal('addFriend')}
          />
        );
      }
      return (
        <div className="friend-grid">
          {pageItems.map((req) => (
            <div className="friend-card" key={req.id}>
              <Avatar src={req.avatarUrl} name={req.name} />
              <div className="friend-name">{req.name}</div>
              <div className="friend-status">
                {t('{{count}} bạn chung', { count: req.mutualFriends ?? 0 })}
              </div>
              <div className="friend-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyId === req.id}
                  onClick={() => handleAccept(req)}
                >
                  {t('Chấp nhận')}
                </button>
                <button
                  type="button"
                  className="btn btn-gray"
                  disabled={busyId === req.id}
                  onClick={() => handleDecline(req)}
                >
                  {t('Xóa')}
                </button>
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Tab Tất cả / Đang hoạt động
    if (pageItems.length === 0) {
      return (
        <EmptyState
          icon="bi-people"
          title={t(keyword.trim() ? 'Không tìm thấy bạn bè phù hợp' : 'Danh sách bạn bè trống')}
          description={
            keyword.trim()
              ? t('Thử tìm kiếm với tên khác.')
              : t('Hãy thêm bạn bè mới bằng số điện thoại để kết nối.')
          }
          actionLabel={t(keyword.trim() ? 'Xóa tìm kiếm' : 'Thêm bạn ngay')}
          onAction={() => (keyword.trim() ? setKeyword('') : openModal('addFriend'))}
        />
      );
    }

    return (
      <>
        <div className="friend-grid">
          {pageItems.map((f) => (
            <div className="friend-card" key={f.id}>
              <Avatar src={f.avatarUrl} name={f.name} online={f.online} />
              <div className="friend-name">{f.name}</div>
              <div className="friend-status">{f.status}</div>
              <div className="friend-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyId === f.id}
                  onClick={() => handleMessage(f)}
                >
                  {t('Nhắn tin')}
                </button>
                <button
                  type="button"
                  className="btn btn-gray"
                  disabled={busyId === f.id}
                  onClick={() => handleUnfriend(f)}
                >
                  {t('Hủy kết bạn')}
                </button>
                <button
                  type="button"
                  className="btn btn-gray btn-sm"
                  disabled={busyId === f.id}
                  onClick={() => handleBlock(f)}
                  title={t('Chặn người dùng')}
                >
                  <i className="bi bi-shield-exclamation" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Gợi ý kết bạn */}
        {tab === 'all' && (suggestions.length > 0 || suggestionsError) && (
          <div className="suggestions-section">
            <div className="suggestions-title">
              <i className="bi bi-people" /> {t('Gợi ý kết bạn')}
            </div>
            {suggestionsError ? (
              <p className="text-muted-cnx small" role="status">
                {suggestionsError}
              </p>
            ) : (
              <div className="friend-grid">
                {suggestions.slice(0, 6).map((u) => (
                  <div className="friend-card suggestion-card" key={u.id}>
                    <Avatar src={u.avatarUrl} name={u.name} />
                    <div className="friend-name">{u.name}</div>
                    <div className="friend-status">
                      {u.mutualFriends
                        ? t('{{count}} bạn chung', { count: u.mutualFriends })
                        : t('Có thể bạn biết')}
                    </div>
                    <div className="friend-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busyId === u.id}
                        onClick={() => handleAddSuggestion(u)}
                      >
                        {busyId === u.id ? <i className="bi bi-arrow-repeat spin" /> : t('Kết bạn')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <>
      <div className="contacts-top">
        <div className="d-flex align-items-center gap-2 mb-3">
          <label className="search">
            <img src="/assets/search.svg" width="18" alt="" aria-hidden="true" />
            <input
              type="text"
              placeholder={t('Tìm bạn bè...')}
              aria-label={t('Tìm bạn bè')}
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <button
            type="button"
            className="icon-btn"
            title={t('Thêm bạn')}
            aria-label={t('Thêm bạn')}
            onClick={() => openModal('addFriend')}
          >
            <img src="/assets/add-friend.svg" width="24" alt="" aria-hidden="true" />
          </button>
        </div>

        <div className="contacts-toolbar">
          <div className="contacts-tabs">
            {pill('all', t('Tất cả ({{count}})', { count: friends.length }))}
            {pill('online', t('Đang hoạt động ({{count}})', { count: onlineCount }))}
            {pill('invite', t('Lời mời ({{count}})', { count: requests.length }))}
            {pill('sent', t('Đã gửi ({{count}})', { count: sentRequests.length }))}
            {pill('blocked', t('Đã chặn ({{count}})', { count: blockedUsers.length }))}
          </div>
          {/* Nút sắp xếp chỉ hiển thị cho tab bạn bè */}
          {(tab === 'all' || tab === 'online') && (
            <div className="sort-wrap">
              <button
                type="button"
                className={sortOpen ? 'sort-box open' : 'sort-box'}
                aria-expanded={sortOpen}
                aria-label={t('Sắp xếp danh sách')}
                onClick={() => setSortOpen((v) => !v)}
              >
                <i className="bi bi-arrow-down-up" aria-hidden="true" />
                <span>{t(sortDir === 'asc' ? 'Tên (A-Z)' : 'Tên (Z-A)')}</span>
                <i className="bi bi-chevron-down" aria-hidden="true" />
              </button>
              <div className={sortOpen ? 'sort-menu' : 'sort-menu hidden'}>
                <button
                  type="button"
                  className={sortDir === 'asc' ? 'sort-item selected' : 'sort-item'}
                  onClick={() => chooseSort('asc')}
                >
                  <i className="bi bi-check2" aria-hidden="true" />
                  {t('Tên (A-Z)')}
                </button>
                <button
                  type="button"
                  className={sortDir === 'desc' ? 'sort-item selected' : 'sort-item'}
                  onClick={() => chooseSort('desc')}
                >
                  <i className="bi bi-check2" aria-hidden="true" />
                  {t('Tên (Z-A)')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="contacts-body">
        {renderBody()}

        {list.length > PER_PAGE && (
          <div className="contacts-footer">
            <span>
              Trang {currentPage}/{totalPages}
            </span>
            <ul className="pagination pagination-sm mb-0">
              <li className={currentPage === 1 ? 'page-item disabled' : 'page-item'}>
                <a
                  className="page-link"
                  href="#"
                  aria-label={t('Trang trước')}
                  onClick={(e) => goPage(e, currentPage - 1)}
                >
                  &laquo;
                </a>
              </li>
              {pageNumbers.map((p) => (
                <li key={p} className={p === currentPage ? 'page-item active' : 'page-item'}>
                  <a className="page-link" href="#" onClick={(e) => goPage(e, p)}>
                    {p}
                  </a>
                </li>
              ))}
              <li className={currentPage === totalPages ? 'page-item disabled' : 'page-item'}>
                <a
                  className="page-link"
                  href="#"
                  aria-label={t('Trang sau')}
                  onClick={(e) => goPage(e, currentPage + 1)}
                >
                  &raquo;
                </a>
              </li>
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
