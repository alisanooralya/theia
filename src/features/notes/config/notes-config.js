export const NOTE_SCOPE = Object.freeze({
  GROUP: 'group',
  PERSONAL: 'personal',
});

export const NOTE_NAME_MAX_LENGTH = 64;
export const NOTE_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const NOTE_CONTENT_MAX_LENGTH = 50_000;
export const NOTE_MEDIA_MAX_BYTES = 10 * 1024 * 1024;
export const NOTE_MEDIA_CAPTION_MAX_LENGTH = 1_024;
export const NOTE_LIST_LIMIT = 50;
export const NOTE_SEARCH_LIMIT = 25;

export const MEDIA_KIND = Object.freeze({
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio',
  DOCUMENT: 'document',
  STICKER: 'sticker',
});

export const MEDIA_KIND_BY_TYPE = Object.freeze({
  imageMessage: MEDIA_KIND.IMAGE,
  videoMessage: MEDIA_KIND.VIDEO,
  ptvMessage: MEDIA_KIND.VIDEO,
  audioMessage: MEDIA_KIND.AUDIO,
  documentMessage: MEDIA_KIND.DOCUMENT,
  stickerMessage: MEDIA_KIND.STICKER,
});

export const MEDIA_DEFAULT_MIMETYPE = Object.freeze({
  [MEDIA_KIND.IMAGE]: 'image/jpeg',
  [MEDIA_KIND.VIDEO]: 'video/mp4',
  [MEDIA_KIND.AUDIO]: 'audio/mp4',
  [MEDIA_KIND.DOCUMENT]: 'application/octet-stream',
  [MEDIA_KIND.STICKER]: 'image/webp',
});
