export const FILTER_KEYWORD_MAX_LENGTH = 100;
export const FILTER_RESPONSE_MAX_LENGTH = 4_000;
export const FILTER_LIST_LIMIT = 100;
export const FILTER_MEDIA_MAX_BYTES = 10 * 1024 * 1024;
export const FILTER_MEDIA_CAPTION_MAX_LENGTH = 1_024;

export const FILTER_MEDIA_KIND_BY_TYPE = Object.freeze({
  imageMessage: 'image',
  videoMessage: 'video',
  ptvMessage: 'video',
  audioMessage: 'audio',
  documentMessage: 'document',
  stickerMessage: 'sticker',
});

export const FILTER_MEDIA_DEFAULT_MIMETYPE = Object.freeze({
  image: 'image/jpeg',
  video: 'video/mp4',
  audio: 'audio/mp4',
  document: 'application/octet-stream',
  sticker: 'image/webp',
});
