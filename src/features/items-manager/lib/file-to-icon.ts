/** Файл → data URL иконки 128×128 (PNG, прозрачный фон, вписывание с сохранением пропорций) */
export interface IconErrors {
  notImage: string;
  readFail: string;
  openFail: string;
  canvasFail: string;
}

export function fileToIconData(file: File, errors: IconErrors): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error(errors.notImage));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(errors.readFail));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(errors.openFail));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error(errors.canvasFail));
          return;
        }
        // вписываем с сохранением пропорций, центрируем
        const scale = Math.min(size / img.width, size / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
