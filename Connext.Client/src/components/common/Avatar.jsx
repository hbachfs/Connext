import { getAvatarClass, getAvatarLetter } from '../../utils/format';

// item: { id, name, letter?, avatarClass?, avatarUrl? }
// Một số nơi (trang Danh bạ) truyền src/name thay vì item, nên dựng item từ chúng khi thiếu
export default function Avatar({ item, src, name, online = false }) {
  const data = item ?? { name, avatarUrl: src };
  const cls = ('avatar ' + getAvatarClass(data)).trim();
  return (
    <div className={cls}>
      {data.avatarUrl ? (
        <img
          src={data.avatarUrl}
          alt={data.name}
          style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
        />
      ) : (
        getAvatarLetter(data)
      )}
      {online && <span className="dot"></span>}
    </div>
  );
}
