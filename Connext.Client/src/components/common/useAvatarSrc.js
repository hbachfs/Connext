import { useEffect, useState } from 'react';
import { acquireAuthedImageUrl, isProtectedApiPath } from '../../api/mediaApi';

// Trả về đường dẫn dùng được cho <img>:
// - link thường (http, blob, data) → dùng thẳng
// - "/api/..." (ảnh đại diện cần token) → tải kèm token, trả blob URL; lỗi thì trả null để hiện chữ cái
export default function useAvatarSrc(url) {
  const protectedPath = isProtectedApiPath(url);
  const [loaded, setLoaded] = useState({ path: null, src: null });

  useEffect(() => {
    if (!protectedPath) return undefined;
    let active = true;
    acquireAuthedImageUrl(url)
      .then((src) => active && setLoaded({ path: url, src }))
      .catch(() => active && setLoaded({ path: url, src: null }));
    return () => {
      active = false;
    };
  }, [url, protectedPath]);

  if (!url) return null;
  if (!protectedPath) return url;
  return loaded.path === url ? loaded.src : null;
}
