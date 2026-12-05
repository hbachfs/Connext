export default function cropImage(
  imageUrl,
  cropArea,
  { mimeType = 'image/webp', quality = 0.92, rotation = 0 } = {},
) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      let source = image;
      let sourceX = cropArea.x;
      let sourceY = cropArea.y;

      if (rotation % 360 !== 0) {
        const radians = (rotation * Math.PI) / 180;
        const imageWidth = image.naturalWidth || image.width;
        const imageHeight = image.naturalHeight || image.height;
        const rotatedWidth = Math.ceil(
          Math.abs(Math.cos(radians) * imageWidth) +
            Math.abs(Math.sin(radians) * imageHeight) -
            1e-10,
        );
        const rotatedHeight = Math.ceil(
          Math.abs(Math.sin(radians) * imageWidth) +
            Math.abs(Math.cos(radians) * imageHeight) -
            1e-10,
        );
        const rotatedCanvas = document.createElement('canvas');
        rotatedCanvas.width = rotatedWidth;
        rotatedCanvas.height = rotatedHeight;
        const rotatedContext = rotatedCanvas.getContext('2d');
        if (!rotatedContext) {
          reject(new Error('cropImage.contextUnavailable'));
          return;
        }
        rotatedContext.translate(rotatedWidth / 2, rotatedHeight / 2);
        rotatedContext.rotate(radians);
        rotatedContext.drawImage(image, -imageWidth / 2, -imageHeight / 2);
        source = rotatedCanvas;
      }

      const canvas = document.createElement('canvas');
      canvas.width = cropArea.width;
      canvas.height = cropArea.height;

      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('cropImage.contextUnavailable'));
        return;
      }

      context.drawImage(
        source,
        sourceX,
        sourceY,
        cropArea.width,
        cropArea.height,
        0,
        0,
        cropArea.width,
        cropArea.height,
      );
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('cropImage.exportFailed'));
        },
        mimeType,
        quality,
      );
    };
    image.onerror = () => reject(new Error('cropImage.loadFailed'));
    image.src = imageUrl;
  });
}
