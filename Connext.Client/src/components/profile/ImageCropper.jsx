import { useEffect, useState } from 'react';
import Cropper from 'react-easy-crop';
import { useDropzone } from 'react-dropzone';
import { useTranslation } from 'react-i18next';
import { compressImage } from '../../utils/compressImage.js';
import cropImage from '../../utils/cropImage.js';
import ModalDialog from '../common/ModalDialog.jsx';
import Tooltip from '../ui/Tooltip.jsx';
import './ImageCropper.css';

export default function ImageCropper({
  open,
  image,
  aspect = 1,
  cropShape = 'round',
  onSave,
  onCancel,
}) {
  const { t } = useTranslation();
  const [selectedImage, setSelectedImage] = useState(image ?? null);
  const [imageUrl, setImageUrl] = useState('');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [cropArea, setCropArea] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    setSelectedImage(image ?? null);
  }, [image]);

  useEffect(() => {
    if (!open || !selectedImage) {
      setImageUrl('');
      return undefined;
    }

    if (typeof selectedImage === 'string') {
      setImageUrl(selectedImage);
      return undefined;
    }

    const url = URL.createObjectURL(selectedImage);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [open, selectedImage]);

  const onDrop = (files) => {
    if (files[0]) {
      setSelectedImage(files[0]);
      setSaveError('');
    }
  };
  const {
    getInputProps,
    getRootProps,
    isDragActive,
    fileRejections,
    open: openFileDialog,
  } = useDropzone({
    accept: { 'image/*': [] },
    maxFiles: 1,
    multiple: false,
    noClick: true,
    onDrop,
  });

  const handleSave = async () => {
    if (!imageUrl || !cropArea || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const croppedBlob = await cropImage(imageUrl, cropArea, { rotation });
      const croppedFile = new File([croppedBlob], 'cropped-image.webp', {
        type: croppedBlob.type || 'image/webp',
      });
      const compressed = await compressImage(croppedFile);
      await onSave?.(compressed);
    } catch {
      setSaveError(t('Không thể xử lý ảnh này'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onCancel}
      ariaLabel={t('Cắt ảnh')}
      className="image-cropper-dialog"
    >
      <section className="image-cropper">
        <header className="image-cropper-header">
          <h2>{t('Cắt ảnh')}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('Đóng')}
            disabled={saving}
            onClick={onCancel}
          >
            <i className="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </header>

        <input {...getInputProps({ 'aria-label': t('Chọn ảnh') })} />
        {imageUrl ? (
          <>
            <div
              {...getRootProps({
                className: `image-cropper-area ${isDragActive ? 'is-dragging' : ''}`,
                onClick: (event) => event.preventDefault(),
              })}
            >
              <Cropper
                image={imageUrl}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={aspect}
                cropShape={cropShape}
                showGrid
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onRotationChange={setRotation}
                onCropComplete={(_, pixels) => setCropArea(pixels)}
              />
            </div>
            <div className="image-cropper-controls">
              <label htmlFor="image-crop-zoom">{t('Thu phóng ảnh')}</label>
              <input
                id="image-crop-zoom"
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                aria-label={t('Thu phóng ảnh')}
                onChange={(event) => setZoom(Number(event.target.value))}
              />
              <Tooltip content={t('Xoay ảnh')}>
                <button
                  type="button"
                  className="btn btn-gray"
                  aria-label={t('Xoay ảnh')}
                  onClick={() => setRotation((value) => (value + 90) % 360)}
                >
                  <i className="bi bi-arrow-clockwise" aria-hidden="true"></i>
                </button>
              </Tooltip>
              <button type="button" className="btn btn-gray" onClick={openFileDialog}>
                {t('Chọn ảnh khác')}
              </button>
            </div>
          </>
        ) : (
          <div
            {...getRootProps({
              className: `image-cropper-dropzone ${isDragActive ? 'is-dragging' : ''}`,
            })}
          >
            <button type="button" className="btn btn-primary" onClick={openFileDialog}>
              {isDragActive ? t('Thả ảnh vào đây') : t('Chọn ảnh')}
            </button>
          </div>
        )}

        {fileRejections.length > 0 && (
          <p className="image-cropper-error" role="alert">
            {t('Vui lòng chọn tệp hình ảnh hợp lệ')}
          </p>
        )}
        {saveError && (
          <p className="image-cropper-error" role="alert">
            {saveError}
          </p>
        )}

        <footer className="image-cropper-actions">
          <button type="button" className="btn btn-gray" disabled={saving} onClick={onCancel}>
            {t('Hủy')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!imageUrl || !cropArea || saving}
            onClick={handleSave}
          >
            {saving ? t('Đang xử lý ảnh...') : t('Cắt và lưu')}
          </button>
        </footer>
      </section>
    </ModalDialog>
  );
}
