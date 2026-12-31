/**
 * Compresses and center-crops an uploaded image file to a target aspect ratio
 * as a crisp binary JPEG Blob suitable for Supabase Storage CDN upload.
 */
export async function compressImageToBlob(
  file: File,
  targetWidth: number,
  targetHeight: number,
  quality = 0.84,
): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(bitmapUrl);
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    }

    const targetRatio = canvas.width / canvas.height;
    const srcRatio = img.naturalWidth / img.naturalHeight;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (srcRatio > targetRatio) {
      sw = img.naturalHeight * targetRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / targetRatio;
      sy = (img.naturalHeight - sh) / 2;
    }

    ctx.fillStyle = '#14161C';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (!blob) {
      throw new Error('Không thể nén ảnh.');
    }
    return blob;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Converts a legacy base64 data URL (e.g. from Firestore) into a binary Blob
 * for uploading directly to Supabase Storage.
 */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

/**
 * Compresses and center-crops an uploaded image file to a compact JPEG data URL.
 */
export async function compressImageToDataUrl(
  file: File,
  targetWidth: number,
  targetHeight: number,
  maxChars = 160_000,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh hợp lệ.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(bitmapUrl);
    const canvas = document.createElement('canvas');
    let width = targetWidth;
    let height = targetHeight;

    const qualities = [0.76, 0.64, 0.52, 0.42];
    for (let scaleAttempt = 0; scaleAttempt < 3; scaleAttempt += 1) {
      canvas.width = Math.round(width);
      canvas.height = Math.round(height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
      }

      const targetRatio = canvas.width / canvas.height;
      const srcRatio = img.naturalWidth / img.naturalHeight;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;

      if (srcRatio > targetRatio) {
        sw = img.naturalHeight * targetRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / targetRatio;
        sy = (img.naturalHeight - sh) / 2;
      }

      ctx.fillStyle = '#14161C';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      for (const q of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.length <= maxChars) {
          return dataUrl;
        }
      }

      width *= 0.8;
      height *= 0.8;
    }

    throw new Error('Ảnh quá lớn, vui lòng chọn ảnh khác nhẹ hơn.');
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc tệp ảnh này.'));
    img.src = src;
  });
}
