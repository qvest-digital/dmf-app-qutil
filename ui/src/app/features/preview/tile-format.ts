import { OperatorMedia } from '../../core/api/models';

/**
 * The format header of an A/V tile: what each track's flow definition says it
 * carries, in the terms a monitoring wall prints them.
 *
 * Read off the definitions, not measured. A badge left out means the
 * definition does not say; nothing here fills a gap with the register's
 * default, because a header that printed SDR for a flow that never stated a
 * transfer characteristic would be a claim nobody made.
 */
export interface TileFormat {
  /** Codec, then lines, scan and rate, e.g. `v210 1080p50`. */
  video: string | null;
  colorspace: string | null;
  transfer: string | null;
  /** Channel count and sample rate, e.g. `8ch 48 kHz`. */
  audio: string | null;
}

const COLORSPACES: Record<string, string> = {
  BT601: 'Rec. 601',
  BT709: 'Rec. 709',
  BT2020: 'Rec. 2020',
  BT2100: 'BT.2100',
};

const TRANSFERS: Record<string, string> = {
  SDR: 'SDR',
  HLG: 'HDR HLG',
  PQ: 'HDR PQ',
};

/**
 * NMOS interlace modes as a scan letter. An absent mode is progressive: the
 * register defines that default for the field itself, and a frame rate
 * printed without a scan letter reads as broken.
 */
function scan(mode: string | null | undefined): string {
  switch (mode) {
    case 'interlaced_tff':
    case 'interlaced_bff':
      return 'i';
    case 'interlaced_psf':
      return 'psf';
    default:
      return 'p';
  }
}

/** `video/v210` -> `v210`, `video/jxsv` -> `JXS`: the subtype, which is the codec. */
function codec(mediaType: string | null | undefined): string | null {
  const sub = (mediaType ?? '').split('/')[1];
  if (!sub) return null;
  return sub === 'jxsv' ? 'JXS' : sub;
}

function videoLine(media: OperatorMedia): string | null {
  const parts: string[] = [];
  const c = codec(media.mediaType);
  if (c) parts.push(c);
  if (media.height) {
    // Rate as a frame rate for every scan: 1080i25 is 25 frames of two fields.
    parts.push(`${media.height}${scan(media.interlaceMode)}${media.fps ?? ''}`);
  } else if (media.fps) {
    parts.push(`${media.fps} fps`);
  }
  return parts.length ? parts.join(' ') : null;
}

function audioLine(media: OperatorMedia): string | null {
  const parts: string[] = [];
  if (media.channels) parts.push(`${media.channels}ch`);
  if (media.sampleRate) parts.push(media.sampleRate);
  return parts.length ? parts.join(' ') : null;
}

export function tileFormat(
  video: OperatorMedia | null | undefined,
  audio: OperatorMedia | null | undefined,
): TileFormat {
  const cs = video?.colorspace ?? null;
  const tc = video?.transferCharacteristic ?? null;
  return {
    video: video ? videoLine(video) : null,
    colorspace: cs ? (COLORSPACES[cs] ?? cs) : null,
    transfer: tc ? (TRANSFERS[tc] ?? tc) : null,
    audio: audio ? audioLine(audio) : null,
  };
}
