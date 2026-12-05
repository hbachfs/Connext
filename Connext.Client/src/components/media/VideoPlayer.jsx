import { useEffect, useRef } from 'react';
import videojs from 'video.js';
import 'video.js/dist/video-js.css';

export default function VideoPlayer({
  src,
  type = 'video/mp4',
  poster,
  autoplay = false,
  controls = true,
}) {
  const playerContainerRef = useRef(null);
  const playerRef = useRef(null);

  useEffect(() => {
    if (!playerContainerRef.current || playerRef.current) return undefined;

    const videoElement = document.createElement('video-js');
    videoElement.classList.add('vjs-big-play-centered');
    playerContainerRef.current.appendChild(videoElement);

    const player = videojs(videoElement, {
      controls,
      autoplay,
      poster,
      responsive: true,
      fluid: true,
      playbackRates: [0.5, 1, 1.5, 2],
      sources: [{ src, type }],
    });
    playerRef.current = player;

    return () => {
      if (playerRef.current) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    player.src({ src, type });
    player.poster(poster || '');
    player.autoplay(autoplay);
    player.controls(controls);
  }, [src, type, poster, autoplay, controls]);

  return (
    <div className="media-video">
      <div ref={playerContainerRef} data-vjs-player />
    </div>
  );
}
