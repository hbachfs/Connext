import { getAvatarClass, getAvatarLetter } from '../../utils/format';
import useAvatarSrc from './useAvatarSrc';

// item: { id, name, letter?, avatarClass?, avatarUrl? }
// Một số nơi (trang Danh bạ) truyền src/name thay vì item, nên dựng item từ chúng khi thiếu
export default function Avatar({ item, src, name, online = false }) {
  const data = item ?? { name, avatarUrl: src };
  // Ảnh đại diện của BE cần token: hook tải kèm token, lỗi thì hiện chữ cái đầu
  const imageSrc = useAvatarSrc(data.avatarUrl);
  const cls = ('avatar ' + getAvatarClass(data)).trim();
  return (
    <div className={cls}>
      {imageSrc ? (
        <img
          src={imageSrc}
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
