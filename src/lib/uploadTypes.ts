/** Content types the intake accepts (sign route and UploadForm share this list). */
export const ALLOWED_UPLOAD_TYPES = ['text/html', 'image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
export const ALLOWED_IMAGE_TYPES: readonly string[] = ALLOWED_UPLOAD_TYPES.filter((t) => t.startsWith('image/'));
