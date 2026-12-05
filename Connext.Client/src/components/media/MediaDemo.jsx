import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { FileText, Image as ImageIcon, UploadCloud, Video as VideoIcon } from 'lucide-react';
import FileUploader from './FileUploader.jsx';
import './media.css';

const PdfViewer = lazy(() => import('./PdfViewer.jsx'));
const PhotoGallery = lazy(() => import('./PhotoGallery.jsx'));
const VideoPlayer = lazy(() => import('./VideoPlayer.jsx'));

const ACCEPTED_MEDIA = {
  'application/pdf': ['.pdf'],
  'image/*': [
    '.avif',
    '.bmp',
    '.gif',
    '.heic',
    '.heif',
    '.jpeg',
    '.jpg',
    '.png',
    '.svg',
    '.tif',
    '.tiff',
    '.webp',
  ],
  'video/*': ['.m4v', '.mov', '.mp4', '.webm'],
};

const SAMPLE_PDF = 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf';
const SAMPLE_VIDEO = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
const SAMPLE_IMAGES = [
  ['photo-1500530855697-b586d89ba3ee', 'Phong cảnh thiên nhiên'],
  ['photo-1470770841072-f978cf4d019e', 'Hồ trên núi'],
  ['photo-1470252649378-9c29740c9fa8', 'Bình minh'],
  ['photo-1501785888041-af3ef285b470', 'Hồ và núi'],
  ['photo-1441974231531-c6227db76b6e', 'Rừng xanh'],
  ['photo-1472396961693-142e6e269027', 'Động vật hoang dã'],
].map(([id, alt]) => ({
  src: `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`,
  alt,
}));

export default function MediaDemo() {
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);

  useEffect(() => {
    const nextPreviews = files.map((file) => ({
      file,
      src: URL.createObjectURL(file),
    }));
    setPreviews(nextPreviews);

    return () => {
      nextPreviews.forEach(({ src }) => URL.revokeObjectURL(src));
    };
  }, [files]);

  const uploadedPdfs = useMemo(
    () => previews.filter(({ file }) => file.type === 'application/pdf'),
    [previews],
  );
  const uploadedImages = useMemo(
    () =>
      previews
        .filter(({ file }) => file.type.startsWith('image/'))
        .map(({ file, src }) => ({ src, alt: file.name })),
    [previews],
  );
  const uploadedVideos = useMemo(
    () => previews.filter(({ file }) => file.type.startsWith('video/')),
    [previews],
  );

  return (
    <main className="media-demo">
      <header className="media-demo-header">
        <div>
          <p className="media-eyebrow">CONNEXT · MEDIA</p>
          <h1>Thư viện đa phương tiện</h1>
          <p>Tải lên PDF, ảnh hoặc video để xem trực tiếp ngay tại đây.</p>
        </div>
      </header>

      <section className="media-demo-section">
        <h2>
          <UploadCloud size={21} aria-hidden="true" />
          Tải tệp lên
        </h2>
        <FileUploader
          accept={ACCEPTED_MEDIA}
          maxSize={100 * 1024 * 1024}
          maxFiles={20}
          onFilesChange={setFiles}
        />
      </section>

      <section className="media-demo-section">
        <h2>
          <FileText size={21} aria-hidden="true" />
          Trình xem PDF
        </h2>
        {(uploadedPdfs.length ? uploadedPdfs : [{ file: null, src: SAMPLE_PDF }]).map(
          ({ file, src }, index) => (
            <div className="media-demo-item" key={src}>
              {uploadedPdfs.length > 1 && <h3>{file.name}</h3>}
              <Suspense
                key={`${src}-${index}`}
                fallback={<div className="media-loading">Đang tải trình đọc PDF…</div>}
              >
                <PdfViewer file={file || src} />
              </Suspense>
            </div>
          ),
        )}
      </section>

      <section className="media-demo-section">
        <h2>
          <ImageIcon size={21} aria-hidden="true" />
          Thư viện ảnh
        </h2>
        <Suspense fallback={<div className="media-loading">Đang tải thư viện ảnh…</div>}>
          <PhotoGallery images={uploadedImages.length ? uploadedImages : SAMPLE_IMAGES} />
        </Suspense>
      </section>

      <section className="media-demo-section">
        <h2>
          <VideoIcon size={21} aria-hidden="true" />
          Trình phát video
        </h2>
        {(uploadedVideos.length ? uploadedVideos : [{ file: null, src: SAMPLE_VIDEO }]).map(
          ({ file, src }) => (
            <div className="media-demo-item" key={src}>
              {file && <h3>{file.name}</h3>}
              <Suspense fallback={<div className="media-loading">Đang tải trình phát video…</div>}>
                <VideoPlayer src={file ? src : SAMPLE_VIDEO} type={file?.type || 'video/mp4'} />
              </Suspense>
            </div>
          ),
        )}
      </section>
    </main>
  );
}
