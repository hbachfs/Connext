import { useEffect, useRef, useState } from 'react';
import { useCallStore } from '../../store/callStore';
import {
  acceptCall,
  getConnectionQuality,
  hangUp,
  rejectCall,
  resetCall,
  selectCallDevice,
  toggleCamera,
  toggleMute,
  toggleScreenShare,
} from '../../services/callService';
import { toast } from '../../store/uiStore';
import Avatar from './Avatar.jsx';
import { useTranslation } from 'react-i18next';

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

// Màn hình cuộc gọi (đang gọi / cuộc gọi đến / đang nói chuyện). Nằm trong AppLayout nên cuộc gọi đến hiện ở mọi trang.
export default function CallModal() {
  const { t } = useTranslation();
  const status = useCallStore((s) => s.status);
  const callType = useCallStore((s) => s.callType);
  const peer = useCallStore((s) => s.peer);
  const muted = useCallStore((s) => s.muted);
  const cameraOff = useCallStore((s) => s.cameraOff);
  const screenSharing = useCallStore((s) => s.screenSharing);
  const connectionQuality = useCallStore((s) => s.connectionQuality);
  const setConnectionQuality = useCallStore((s) => s.setConnectionQuality);
  const startedAt = useCallStore((s) => s.startedAt);
  const endReason = useCallStore((s) => s.endReason);
  const localStream = useCallStore((s) => s.localStream);
  const remoteStream = useCallStore((s) => s.remoteStream);

  const localRef = useRef(null);
  const remoteRef = useRef(null);
  const dialogRef = useRef(null);
  const [now, setNow] = useState(Date.now());
  const [devices, setDevices] = useState([]);
  const [deviceError, setDeviceError] = useState('');
  const qualityErrorShown = useRef(false);

  // Gắn luồng hình/tiếng vào thẻ video
  useEffect(() => {
    if (localRef.current) localRef.current.srcObject = localStream;
  }, [localStream, status]);
  useEffect(() => {
    if (remoteRef.current) remoteRef.current.srcObject = remoteStream;
  }, [remoteStream, status]);

  useEffect(() => {
    if (status !== 'incoming') return undefined;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return undefined;

    let context;
    let timer;
    const playTone = () => {
      if (!context || context.state !== 'running') return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 440;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.36);
    };

    try {
      context = new AudioContextClass();
      context
        .resume()
        .then(playTone)
        .catch(() => {
          toast.warning(t('Trình duyệt đang chặn âm thanh chuông cuộc gọi'));
        });
      timer = setInterval(playTone, 1800);
    } catch {
      toast.warning(t('Không thể phát âm thanh chuông cuộc gọi trên trình duyệt này'));
    }

    return () => {
      clearInterval(timer);
      context?.close().catch(() => {});
    };
  }, [status]);

  useEffect(() => {
    if (status === 'idle' || status === 'ended' || !navigator.mediaDevices?.enumerateDevices) {
      setDevices([]);
      return undefined;
    }

    let active = true;
    const updateDevices = async () => {
      try {
        const available = await navigator.mediaDevices.enumerateDevices();
        if (active) {
          setDevices(available);
          setDeviceError('');
        }
      } catch {
        if (active) setDeviceError(t('Không thể tải danh sách thiết bị âm thanh/video'));
      }
    };
    updateDevices();
    navigator.mediaDevices.addEventListener?.('devicechange', updateDevices);
    return () => {
      active = false;
      navigator.mediaDevices.removeEventListener?.('devicechange', updateDevices);
    };
  }, [status]);

  useEffect(() => {
    if (status === 'idle' || !peer) return undefined;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const previousFocus = document.activeElement;
    const focusables = () => [
      ...dialog.querySelectorAll('button:not([disabled]), select:not([disabled]), summary'),
    ];
    const initialFocusTimer = requestAnimationFrame(() => {
      (focusables()[0] || dialog).focus();
    });

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (status === 'incoming') rejectCall();
        else if (status === 'ended') resetCall();
        else hangUp();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      cancelAnimationFrame(initialFocusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
  }, [status, peer]);

  useEffect(() => {
    if (status !== 'active') return undefined;
    let active = true;
    const measure = async () => {
      try {
        const quality = await getConnectionQuality();
        if (active) setConnectionQuality(quality);
      } catch (error) {
        if (active) {
          setConnectionQuality('unknown');
          if (!qualityErrorShown.current) {
            qualityErrorShown.current = true;
            toast.error(t(error.message || 'Không thể đo chất lượng cuộc gọi'));
          }
        }
      }
    };
    measure();
    const timer = setInterval(measure, 3000);
    return () => {
      active = false;
      clearInterval(timer);
      qualityErrorShown.current = false;
    };
  }, [status, setConnectionQuality]);

  // Đếm thời gian cuộc gọi
  useEffect(() => {
    if (status !== 'active') return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status]);

  if (status === 'idle' || !peer) return null;

  const isVideo = callType === 'video';
  const showRemoteVideo = isVideo && Boolean(remoteStream) && status === 'active';

  const statusText = {
    outgoing: t('Đang gọi...'),
    incoming: t('Cuộc gọi đến'),
    connecting: t('Đang kết nối...'),
    active: formatDuration(now - (startedAt ?? now)),
    ended: t(endReason),
  }[status];
  const qualityLabel =
    {
      unknown: t('Đang đo...'),
      good: t('Tốt'),
      fair: t('Trung bình'),
      poor: t('Yếu'),
    }[connectionQuality] ?? t('Đang đo...');
  const inputDevices = devices.filter((device) => device.kind === 'audioinput');
  const cameraDevices = devices.filter((device) => device.kind === 'videoinput');
  const outputDevices = devices.filter((device) => device.kind === 'audiooutput');

  const handleDeviceChange = async (kind, deviceId) => {
    try {
      if (kind === 'audiooutput') {
        const audio = remoteRef.current;
        if (typeof audio?.setSinkId !== 'function') {
          throw new Error(t('Trình duyệt không hỗ trợ chọn loa đầu ra'));
        }
        await audio.setSinkId(deviceId);
      } else {
        await selectCallDevice(kind, deviceId);
      }
    } catch (error) {
      toast.error(t(error.message || 'Không thể đổi thiết bị'));
    }
  };

  const handleScreenShare = async () => {
    try {
      await toggleScreenShare();
    } catch (error) {
      toast.error(t(error.message || 'Không thể chia sẻ màn hình'));
    }
  };

  return (
    <div
      ref={dialogRef}
      className="call-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('Cuộc gọi')}
      tabIndex={-1}
    >
      {/* Luôn có phần tử phát tiếng của đối phương (cuộc gọi thoại thì ẩn hình) */}
      <video
        ref={remoteRef}
        className={showRemoteVideo ? 'call-remote-video' : 'call-remote-audio'}
        autoPlay
        playsInline
        aria-label={t('Âm thanh hoặc hình ảnh từ người gọi')}
      />

      <div className={showRemoteVideo ? 'call-info on-video' : 'call-info'}>
        {!showRemoteVideo && (
          <div className="call-avatar">
            <Avatar item={peer} />
          </div>
        )}
        <div className="call-name">{peer.name}</div>
        <div className="call-status">{statusText}</div>
        {status === 'active' && (
          <div className="call-quality" aria-live="polite">
            {t('Chất lượng kết nối:')} {qualityLabel}
          </div>
        )}
      </div>

      {isVideo && localStream && (
        <video
          ref={localRef}
          className={cameraOff && !screenSharing ? 'call-local-video off' : 'call-local-video'}
          autoPlay
          playsInline
          muted
        />
      )}

      <div className="call-actions">
        {status === 'incoming' && (
          <>
            <button
              type="button"
              className="call-btn danger"
              title={t('Từ chối')}
              aria-label={t('Từ chối')}
              onClick={rejectCall}
            >
              <i className="bi bi-telephone-x-fill"></i>
            </button>
            <button
              type="button"
              className="call-btn accept"
              title={t('Answer call')}
              aria-label={t('Answer call')}
              onClick={acceptCall}
            >
              <i className="bi bi-telephone-fill"></i>
            </button>
          </>
        )}

        {['outgoing', 'connecting', 'active'].includes(status) && (
          <>
            <button
              type="button"
              className={muted ? 'call-btn off' : 'call-btn'}
              title={t(muted ? 'Bật micro' : 'Tắt micro')}
              aria-label={t(muted ? 'Bật micro' : 'Tắt micro')}
              onClick={toggleMute}
            >
              <i className={muted ? 'bi bi-mic-mute-fill' : 'bi bi-mic-fill'}></i>
            </button>
            {isVideo && (
              <button
                type="button"
                className={cameraOff ? 'call-btn off' : 'call-btn'}
                title={t(cameraOff ? 'Bật camera' : 'Tắt camera')}
                aria-label={t(cameraOff ? 'Bật camera' : 'Tắt camera')}
                onClick={toggleCamera}
              >
                <i
                  className={cameraOff ? 'bi bi-camera-video-off-fill' : 'bi bi-camera-video-fill'}
                ></i>
              </button>
            )}
            {isVideo && ['connecting', 'active'].includes(status) && (
              <button
                type="button"
                className={screenSharing ? 'call-btn off' : 'call-btn'}
                title={t(screenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình')}
                aria-label={t(screenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình')}
                onClick={handleScreenShare}
              >
                <i
                  className={`bi ${screenSharing ? 'bi-display-fill' : 'bi-display'}`}
                  aria-hidden="true"
                />
              </button>
            )}
            <button
              type="button"
              className="call-btn danger"
              title={t('Kết thúc')}
              aria-label={t('Kết thúc')}
              onClick={() => hangUp()}
            >
              <i className="bi bi-telephone-x-fill" aria-hidden="true"></i>
            </button>
          </>
        )}
      </div>
      {localStream && ['connecting', 'active'].includes(status) && (
        <details className="call-device-settings">
          <summary>{t('Thiết bị')}</summary>
          {deviceError && <p role="alert">{deviceError}</p>}
          {inputDevices.length > 0 && (
            <label>
              {t('Micro')}
              <select onChange={(event) => handleDeviceChange('audioinput', event.target.value)}>
                {inputDevices.map((device, index) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || t('Micro {{number}}', { number: index + 1 })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {isVideo && cameraDevices.length > 0 && (
            <label>
              {t('Camera')}
              <select onChange={(event) => handleDeviceChange('videoinput', event.target.value)}>
                {cameraDevices.map((device, index) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || t('Camera {{number}}', { number: index + 1 })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {outputDevices.length > 0 && (
            <label>
              {t('Loa')}
              <select onChange={(event) => handleDeviceChange('audiooutput', event.target.value)}>
                {outputDevices.map((device, index) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || t('Loa {{number}}', { number: index + 1 })}
                  </option>
                ))}
              </select>
            </label>
          )}
        </details>
      )}
    </div>
  );
}
