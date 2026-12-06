import { PhotoProvider, PhotoView } from 'react-photo-view';
import 'react-photo-view/dist/react-photo-view.css';

export default function PhotoGallery({ images }) {
  if (!images.length) return null;

  return (
    <PhotoProvider>
      <div className="media-photo-grid">
        {images.map((image, index) => (
          <PhotoView key={`${image.src}-${index}`} src={image.src}>
            <button
              type="button"
              className="media-photo-thumb"
              aria-label={`Mở ảnh ${image.alt || index + 1}`}
            >
              <img src={image.src} alt={image.alt || `Ảnh ${index + 1}`} loading="lazy" />
            </button>
          </PhotoView>
        ))}
      </div>
    </PhotoProvider>
  );
}
