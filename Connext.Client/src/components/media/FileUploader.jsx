import { useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import prettyBytes from 'pretty-bytes';
import {
  AlertCircle,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  UploadCloud,
  Video as VideoIcon,
  X,
} from 'lucide-react';

function getFileIcon(file) {
  if (file.type === 'application/pdf') return FileText;
  if (file.type.startsWith('image/')) return ImageIcon;
  if (file.type.startsWith('video/')) return VideoIcon;
  return FileIcon;
}

function getRejectionMessage(error, maxSize) {
  if (error.code === 'file-too-large') {
    return `Tệp vượt quá dung lượng tối đa${maxSize ? ` ${prettyBytes(maxSize)}` : ''}.`;
  }
  if (error.code === 'file-too-small') return 'Tệp nhỏ hơn dung lượng tối thiểu cho phép.';
  if (error.code === 'too-many-files') return 'Đã vượt quá số lượng tệp cho phép.';
  if (error.code === 'file-invalid-type') return 'Định dạng tệp không được hỗ trợ.';
  return error.message || 'Tệp không hợp lệ.';
}

export default function FileUploader({
  accept,
  maxSize,
  maxFiles,
  multiple = true,
  onFilesChange,
}) {
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);

  useEffect(() => {
    const previews = files.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));
    setFilePreviews(previews);

    return () => {
      previews.forEach(({ url }) => URL.revokeObjectURL(url));
    };
  }, [files]);

  const onDrop = (acceptedFiles) => {
    setFiles(acceptedFiles);
    onFilesChange?.(acceptedFiles);
  };

  const { getRootProps, getInputProps, isDragActive, isDragReject, fileRejections, open } =
    useDropzone({
      accept,
      maxSize,
      maxFiles,
      multiple,
      onDrop,
    });

  const removeFile = (fileToRemove) => {
    const remaining = files.filter((file) => file !== fileToRemove);
    setFiles(remaining);
    onFilesChange?.(remaining);
  };

  return (
    <div className="media-uploader">
      <div
        {...getRootProps({
          className: ['media-dropzone', isDragActive && 'is-active', isDragReject && 'is-rejected']
            .filter(Boolean)
            .join(' '),
        })}
      >
        <input {...getInputProps()} />
        <UploadCloud size={32} aria-hidden="true" />
        <strong>{isDragActive ? 'Thả tệp vào đây' : 'Kéo thả tệp hoặc nhấn để chọn'}</strong>
        <span>
          Hỗ trợ PDF, ảnh và video{maxSize ? ` · Tối đa ${prettyBytes(maxSize)}/tệp` : ''}
        </span>
      </div>

      {fileRejections.length > 0 && (
        <ul className="media-rejection-list" role="alert">
          {fileRejections.flatMap(({ file, errors }) =>
            errors.map((error) => (
              <li key={`${file.name}-${error.code}`}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>
                  {file.name}: {getRejectionMessage(error, maxSize)}
                </span>
              </li>
            )),
          )}
        </ul>
      )}

      {filePreviews.length > 0 && (
        <ul className="media-file-list" aria-label="Tệp đã chọn">
          {filePreviews.map(({ file, url }) => {
            const Icon = getFileIcon(file);
            return (
              <li className="media-file-item" key={`${file.name}-${file.lastModified}-${url}`}>
                {file.type.startsWith('image/') ? (
                  <img className="media-file-preview" src={url} alt="" />
                ) : (
                  <Icon size={22} aria-hidden="true" />
                )}
                <span className="media-file-info">
                  <strong title={file.name}>{file.name}</strong>
                  <small>{prettyBytes(file.size)}</small>
                </span>
                <button
                  type="button"
                  className="media-icon-button"
                  aria-label={`Xóa ${file.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeFile(file);
                  }}
                >
                  <X size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" className="media-secondary-button" onClick={open}>
        Chọn tệp từ thiết bị
      </button>
    </div>
  );
}
