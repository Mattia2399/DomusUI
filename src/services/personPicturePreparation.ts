import { MAX_IMAGE_UPLOAD_BYTES, PERSON_PICTURE_SIZE } from './personPicture';

/* What only the picture chooser needs, apart from the checks that load with the connection. */

/** Largest source image the user can pick (phone photos included). */
export const MAX_PERSON_PICTURE_SOURCE_BYTES = 15 * 1024 * 1024;

export class PersonPictureError extends Error {
  constructor(readonly reason: 'invalid' | 'too_large') {
    super(reason);
    this.name = 'PersonPictureError';
  }
}

/** The centered square of a width × height image. */
export function computeCenterSquareCrop(width: number, height: number) {
  const side = Math.min(width, height);
  return {
    x: Math.round((width - side) / 2),
    y: Math.round((height - side) / 2),
    side,
  };
}

async function decodeImage(file: Blob) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Crops the picked image to a centered square and scales it down to 512px,
 * returning a JPEG. The browser decodes the format (HEIC included on Safari),
 * so the upload is always a small, known image.
 */
export async function preparePersonPicture(file: Blob): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new PersonPictureError('invalid');
  if (file.size > MAX_PERSON_PICTURE_SOURCE_BYTES) throw new PersonPictureError('too_large');

  let image: ImageBitmap | HTMLImageElement;
  try {
    image = await decodeImage(file);
  } catch {
    throw new PersonPictureError('invalid');
  }
  const width = 'naturalWidth' in image ? image.naturalWidth : image.width;
  const height = 'naturalHeight' in image ? image.naturalHeight : image.height;
  if (!width || !height) throw new PersonPictureError('invalid');

  const crop = computeCenterSquareCrop(width, height);
  const size = Math.min(PERSON_PICTURE_SIZE, crop.side);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new PersonPictureError('invalid');
  context.drawImage(image, crop.x, crop.y, crop.side, crop.side, 0, 0, size, size);
  if ('close' in image) image.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob || blob.size > MAX_IMAGE_UPLOAD_BYTES) throw new PersonPictureError('invalid');
  return blob;
}
