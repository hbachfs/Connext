import { useEffect, useState } from 'react';
import { acquireConversationFileUrl, releaseConversationFileUrl } from '../../api/mediaApi';
import { getErrorMessage } from '../../utils/error';

export default function useAuthedBlobUrl(conversationId, fileId, localUrl = null) {
  const [state, setState] = useState({ url: null, error: null, loading: false });

  useEffect(() => {
    if (localUrl?.startsWith('blob:')) {
      setState({ url: localUrl, error: null, loading: false });
      return undefined;
    }

    if (!fileId || !conversationId) {
      setState({
        url: null,
        error: fileId ? 'Thiếu mã hội thoại để tải tệp' : null,
        loading: false,
      });
      return undefined;
    }

    let active = true;
    setState({ url: null, error: null, loading: true });

    acquireConversationFileUrl(conversationId, fileId)
      .then((url) => {
        if (active) setState({ url, error: null, loading: false });
      })
      .catch((error) => {
        if (active) {
          setState({
            url: null,
            error: getErrorMessage(error, 'Không thể tải tệp đính kèm'),
            loading: false,
          });
        }
      });

    return () => {
      active = false;
      releaseConversationFileUrl(conversationId, fileId);
    };
  }, [conversationId, fileId, localUrl]);

  return state;
}
