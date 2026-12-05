import { useCallback, useEffect, useState } from 'react';
import Avatar from '../components/common/Avatar.jsx';
import { ContactsGridSkeleton } from '../components/common/Skeleton.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import NetworkErrorState from '../components/common/NetworkErrorState.jsx';
import { useFriendStore } from '../store/friendStore';
import * as userApi from '../api/userApi';
import { getErrorMessage } from '../utils/error';
import { useTranslation } from 'react-i18next';

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

// Mục 5 của thầy: liệt kê danh sách người dùng. Tìm kiếm và phân trang đều do BE xử lý.
export default function UsersPage() {
  const { t } = useTranslation();
  const friends = useFriendStore((s) => s.friends);
  const onlineStatuses = useFriendStore((s) => s.onlineStatuses);
  const loadFriends = useFriendStore((s) => s.loadFriends);

  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ items: [], totalCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Chờ người dùng gõ xong mới gọi BE, tránh gửi yêu cầu sau mỗi phím
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(keyword);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [keyword]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await userApi.getUsers({ page, pageSize: PAGE_SIZE, search }));
    } catch (err) {
      setError(getErrorMessage(err, t('Không tải được danh sách người dùng')));
    } finally {
      setLoading(false);
    }
  }, [page, search, t]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  const friendIds = new Set(friends.map((f) => String(f.id)));
  const totalPages = Math.max(1, Math.ceil(result.totalCount / PAGE_SIZE));

  const goPage = (e, p) => {
    e.preventDefault();
    if (p >= 1 && p <= totalPages && p !== page) setPage(p);
  };

  const renderBody = () => {
    if (loading) return <ContactsGridSkeleton />;
    if (error) {
      return (
        <NetworkErrorState
          title={t('Không tải được danh sách người dùng')}
          message={error}
          onRetry={load}
        />
      );
    }
    if (result.items.length === 0) {
      return (
        <EmptyState
          icon="bi-people"
          title={t(search.trim() ? 'Không tìm thấy người dùng phù hợp' : 'Chưa có người dùng nào')}
          description={
            search.trim()
              ? t('Thử tìm bằng tên khác hoặc số điện thoại đầy đủ.')
              : t('Người dùng đăng ký sẽ xuất hiện ở đây.')
          }
          actionLabel={search.trim() ? t('Xóa tìm kiếm') : undefined}
          onAction={search.trim() ? () => setKeyword('') : undefined}
        />
      );
    }
    return (
      <div className="friend-grid">
        {result.items.map((u) => {
          const userId = String(u.id).toLowerCase();
          const online = Object.prototype.hasOwnProperty.call(onlineStatuses, userId)
            ? onlineStatuses[userId]
            : u.online;
          return (
            <div className="friend-card" key={u.id}>
              <Avatar item={u} online={online} />
              <div className="friend-name">{u.name}</div>
              <div className="friend-status">
                {online ? t('Đang hoạt động') : t('Ngoại tuyến')}
              </div>
              {friendIds.has(String(u.id)) && (
                <span className="badge text-bg-primary">{t('Bạn bè')}</span>
              )}
            </div>
          );
        })}
      </div>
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
              placeholder={t('Tìm theo tên hoặc số điện thoại...')}
              aria-label={t('Tìm người dùng')}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
        </div>
        <div className="text-muted-cnx small">
          {t('{{count}} người dùng', { count: result.totalCount })}
        </div>
      </div>

      <div className="contacts-body">
        {renderBody()}

        {!loading && !error && totalPages > 1 && (
          <div className="contacts-footer">
            <span>{t('Trang {{page}}/{{total}}', { page, total: totalPages })}</span>
            <ul className="pagination pagination-sm mb-0">
              <li className={page === 1 ? 'page-item disabled' : 'page-item'}>
                <a
                  className="page-link"
                  href="#"
                  aria-label={t('Trang trước')}
                  onClick={(e) => goPage(e, page - 1)}
                >
                  &laquo;
                </a>
              </li>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <li key={p} className={p === page ? 'page-item active' : 'page-item'}>
                  <a className="page-link" href="#" onClick={(e) => goPage(e, p)}>
                    {p}
                  </a>
                </li>
              ))}
              <li className={page === totalPages ? 'page-item disabled' : 'page-item'}>
                <a
                  className="page-link"
                  href="#"
                  aria-label={t('Trang sau')}
                  onClick={(e) => goPage(e, page + 1)}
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
