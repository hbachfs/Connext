import { Fragment, useMemo, useRef, useState } from 'react';
import { toast, useUiStore } from '../../store/uiStore';
import { useFriendStore } from '../../store/friendStore';
import { useChatStore } from '../../store/chatStore';
import * as chatApi from '../../api/chatApi';
import Avatar from '../common/Avatar.jsx';
import ModalDialog from '../common/ModalDialog.jsx';
import LoadingButton from '../common/LoadingButton.jsx';
import { getErrorMessage } from '../../utils/error';
import { useTranslation } from 'react-i18next';

export default function AddGroupModal() {
  const { t } = useTranslation();
  const open = useUiStore((s) => s.modal === 'addGroup');
  const closeModal = useUiStore((s) => s.closeModal);
  const friends = useFriendStore((s) => s.friends);
  const loadConversations = useChatStore((s) => s.loadConversations);

  const [groupName, setGroupName] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({ groupName: '', members: '' });
  const [submitting, setSubmitting] = useState(false);
  const groupNameRef = useRef(null);
  const membersRef = useRef(null);

  const groups = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const sorted = friends
      .filter((f) => f.name.toLowerCase().includes(kw))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const map = new Map();
    sorted.forEach((f) => {
      const letter = f.name.trim().charAt(0).toUpperCase() || '#';
      if (!map.has(letter)) map.set(letter, []);
      map.get(letter).push(f);
    });
    return [...map.entries()];
  }, [friends, keyword]);

  const toggle = (id) => {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    if (errors.members) setErrors((prev) => ({ ...prev, members: '' }));
  };

  const handleClose = () => {
    if (submitting) return;
    setGroupName('');
    setKeyword('');
    setSelected([]);
    setErrors({ groupName: '', members: '' });
    closeModal();
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const name = groupName.trim();
    const nextErrors = { groupName: '', members: '' };
    if (!name) {
      nextErrors.groupName = t('Vui lòng nhập tên nhóm');
    }
    if (selected.length < 2) {
      nextErrors.members = t('Vui lòng chọn ít nhất 2 thành viên');
    }
    setErrors(nextErrors);
    if (nextErrors.groupName) {
      groupNameRef.current?.focus();
      return;
    }
    if (nextErrors.members) {
      membersRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await chatApi.createGroup({ name, memberIds: selected });
      await loadConversations();
      setGroupName('');
      setKeyword('');
      setSelected([]);
      closeModal();
      toast.success(t('Đã tạo nhóm "{{name}}"', { name }));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Tạo nhóm thất bại')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      overlayId="addGroupModal"
      ariaLabelledBy="addGroupTitle"
      className="add-group-box"
    >
      <form className="add-group-form" onSubmit={handleCreateGroup} noValidate>
        <div className="group-head">
          <h5 className="group-title" id="addGroupTitle">
            {t('Tạo nhóm')}
          </h5>
          <button
            type="button"
            className="icon-btn modal-close-x"
            aria-label={t('Đóng')}
            disabled={submitting}
            onClick={handleClose}
          >
            <i className="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>

        <div className="px-3">
          <input
            ref={groupNameRef}
            type="text"
            className="form-control mb-2"
            placeholder={t('Tên nhóm')}
            aria-label={t('Tên nhóm')}
            aria-invalid={Boolean(errors.groupName)}
            aria-describedby={errors.groupName ? 'group-name-error' : undefined}
            data-autofocus
            value={groupName}
            disabled={submitting}
            onChange={(e) => {
              setGroupName(e.target.value);
              if (errors.groupName) setErrors((prev) => ({ ...prev, groupName: '' }));
            }}
          />
          {errors.groupName && (
            <div id="group-name-error" className="field-error mb-2" role="alert">
              {errors.groupName}
            </div>
          )}
          <label className="search">
            <img src="/assets/search.svg" width="16" alt="" aria-hidden="true" />
            <input
              type="text"
              placeholder={t('Tìm bạn...')}
              aria-label={t('Tìm bạn để thêm vào nhóm')}
              value={keyword}
              disabled={submitting}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
        </div>

        <div
          ref={membersRef}
          className="group-list"
          role="group"
          aria-label={t('Chọn thành viên nhóm')}
          aria-invalid={Boolean(errors.members)}
          aria-describedby={errors.members ? 'group-members-error' : undefined}
          tabIndex={errors.members ? -1 : undefined}
        >
          {groups.length === 0 ? (
            <p className="conv-empty my-4">{t('Không có bạn bè phù hợp')}</p>
          ) : (
            groups.map(([letter, list]) => (
              <Fragment key={letter}>
                <div className="group-letter">{letter}</div>
                {list.map((f) => (
                  <label className="group-item" key={f.id}>
                    <input
                      type="checkbox"
                      className="form-check-input rounded-circle"
                      checked={selected.includes(f.id)}
                      disabled={submitting}
                      onChange={() => toggle(f.id)}
                    />
                    <Avatar item={f} />
                    <span>{f.name}</span>
                  </label>
                ))}
              </Fragment>
            ))
          )}
        </div>
        {errors.members && (
          <div id="group-members-error" className="field-error mx-3 mt-2" role="alert">
            {errors.members}
          </div>
        )}

        <div className="group-foot">
          <button
            type="button"
            className="btn btn-gray"
            disabled={submitting}
            onClick={handleClose}
          >
            {t('Hủy')}
          </button>
          <LoadingButton
            type="submit"
            className="btn btn-primary"
            loading={submitting}
            loadingText={t('Đang tạo...')}
          >
            {t('Tạo nhóm ({{count}})', { count: selected.length })}
          </LoadingButton>
        </div>
      </form>
    </ModalDialog>
  );
}
