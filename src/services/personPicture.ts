/**
 * Person pictures, stored the way the Home Assistant frontend stores them:
 * the image is uploaded to `/api/image/upload` and the person keeps the
 * `/api/image/serve/<id>/512x512` URL.
 *
 * Domus always uploads a centered square JPEG of at most 512px, so the panel
 * bridge only has to accept small images of a known type.
 */

export const PERSON_PICTURE_SIZE = 512;
/** Largest image the bridge forwards to Home Assistant. */
export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
export const IMAGE_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const IMAGE_ID_PATTERN = /^[a-f0-9]{32}$/;
const PERSON_PICTURE_URL_PATTERN = /^\/api\/image\/serve\/[a-f0-9]{32}\/512x512$/;

export function buildPersonPictureUrl(imageId: string) {
  return `/api/image/serve/${imageId}/${PERSON_PICTURE_SIZE}x${PERSON_PICTURE_SIZE}`;
}

export function isPersonPictureUrl(value: unknown): value is string {
  return typeof value === 'string' && PERSON_PICTURE_URL_PATTERN.test(value);
}

export function isValidImageUpload(value: unknown): value is Blob {
  return (
    typeof Blob !== 'undefined' &&
    value instanceof Blob &&
    (IMAGE_UPLOAD_TYPES as readonly string[]).includes(value.type) &&
    value.size > 0 &&
    value.size <= MAX_IMAGE_UPLOAD_BYTES
  );
}

/** Reads the image id from the `/api/image/upload` response. */
export function parseImageUploadResponse(payload: unknown) {
  const id = payload && typeof payload === 'object' ? (payload as { id?: unknown }).id : undefined;
  if (typeof id !== 'string' || !IMAGE_ID_PATTERN.test(id)) {
    throw new Error('Risposta di caricamento immagine non valida.');
  }
  return id;
}
