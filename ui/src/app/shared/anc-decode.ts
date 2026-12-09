/** A packet's payload read as named values. */
export interface AncDecoded {
  title: string;
  fields: { key: string; value: string }[];
}

interface Packet {
  did: number;
  sdid: number;
  udw: number[];
}

function hex(value: number, width = 2): string {
  return `0x${value.toString(16).toUpperCase().padStart(width, '0')}`;
}

const AFD_CODES: Record<number, string> = {
  0: 'undefined',
  2: 'box 16:9, top',
  3: 'box 14:9, top',
  4: 'box wider than 16:9, centre',
  8: 'full frame',
  9: '4:3 image, centre',
  10: '16:9 image, centre',
  11: '14:9 image, centre',
  13: '4:3 image, protected 14:9 centre',
  14: '16:9 image, protected 14:9 centre',
  15: '16:9 image, protected 4:3 centre',
};

/** Active format description and bar data, DID 0x41 / SDID 0x05. */
function decodeAfd({ udw }: Packet): AncDecoded | null {
  if (udw.length < 8) return null;
  const afd = (udw[0] >> 3) & 0x0f;
  const bars = [
    [0x80, 'top'],
    [0x40, 'bottom'],
    [0x20, 'left'],
    [0x10, 'right'],
  ] as const;
  const present = bars.filter(([mask]) => (udw[3] & mask) !== 0).map(([, name]) => name);
  const fields = [
    { key: 'AFD', value: `${afd} - ${AFD_CODES[afd] ?? 'reserved'}` },
    { key: 'coded frame', value: (udw[0] & 0x04) !== 0 ? '16:9' : '4:3' },
  ];
  if (present.length) fields.push({ key: 'bar data', value: present.join(', ') });
  return { title: 'Active format description', fields };
}

const RATES: Record<number, string> = {
  2: '23.976',
  3: '24',
  4: '47.95',
  5: '25',
  6: '29.97',
  7: '30',
  8: '48',
  9: '50',
  10: '59.94',
  11: '60',
};

/** Format identification of the signal, DID 0x41 / SDID 0x01. */
function decodePayloadId({ udw }: Packet): AncDecoded | null {
  if (udw.length < 4) return null;
  const transport = (udw[1] & 0x80) !== 0 ? 'progressive' : 'interlaced';
  const picture = (udw[1] & 0x40) !== 0 ? 'progressive' : 'interlaced';
  let scanning = picture;
  if (transport !== picture) {
    scanning =
      picture === 'progressive' ? 'progressive in an interlaced transport (PsF)' : 'reserved';
  }
  const rate = udw[1] & 0x0f;
  return {
    title: 'Payload identification',
    fields: [
      { key: 'payload', value: hex(udw[0]) },
      { key: 'scanning', value: scanning },
      { key: 'frame rate', value: RATES[rate] ? `${RATES[rate]} Hz` : `code ${hex(rate, 1)}` },
    ],
  };
}

const SPLICE_TYPES: Record<number, string> = {
  1: 'start normal',
  2: 'start immediate',
  3: 'end normal',
  4: 'end immediate',
  5: 'cancel',
};

const OPERATIONS: Record<number, string> = {
  0x0100: 'inject_section_data_request',
  0x0101: 'splice_request_data',
  0x0102: 'splice_null_request_data',
  0x0103: 'start_schedule_download_request_data',
  0x0104: 'time_signal_request_data',
  0x0105: 'transmit_schedule_request_data',
  0x0106: 'component_mode_DPI_request_data',
  0x0107: 'encrypted_DPI_request_data',
  0x0108: 'insert_descriptor_request_data',
  0x0109: 'insert_DTMF_descriptor_request_data',
  0x010a: 'insert_avail_descriptor_request_data',
  0x010b: 'insert_segmentation_descriptor_request_data',
  0x010c: 'proprietary_command_request_data',
  0x010d: 'schedule_component_mode_request_data',
  0x010e: 'schedule_definition_data_request',
  0x010f: 'insert_tier_data',
  0x0110: 'insert_time_descriptor',
};

/** segmentation_type_id, SCTE 35 Table 23. */
const SEGMENTATION_TYPES: Record<number, string> = {
  0x00: 'not indicated',
  0x01: 'content identification',
  0x10: 'program start',
  0x11: 'program end',
  0x12: 'program early termination',
  0x13: 'program breakaway',
  0x14: 'program resumption',
  0x15: 'program runover planned',
  0x16: 'program runover unplanned',
  0x17: 'program overlap start',
  0x18: 'program blackout override',
  0x19: 'program start - in progress',
  0x20: 'chapter start',
  0x21: 'chapter end',
  0x22: 'break start',
  0x23: 'break end',
  0x24: 'opening credit start',
  0x25: 'opening credit end',
  0x26: 'closing credit start',
  0x27: 'closing credit end',
  0x30: 'provider advertisement start',
  0x31: 'provider advertisement end',
  0x32: 'distributor advertisement start',
  0x33: 'distributor advertisement end',
  0x34: 'provider placement opportunity start',
  0x35: 'provider placement opportunity end',
  0x36: 'distributor placement opportunity start',
  0x37: 'distributor placement opportunity end',
  0x38: 'provider overlay placement opportunity start',
  0x39: 'provider overlay placement opportunity end',
  0x3a: 'distributor overlay placement opportunity start',
  0x3b: 'distributor overlay placement opportunity end',
  0x3c: 'provider promo start',
  0x3d: 'provider promo end',
  0x3e: 'distributor promo start',
  0x3f: 'distributor promo end',
  0x40: 'unscheduled event start',
  0x41: 'unscheduled event end',
  0x42: 'alternate content opportunity start',
  0x43: 'alternate content opportunity end',
  0x44: 'provider ad block start',
  0x45: 'provider ad block end',
  0x46: 'distributor ad block start',
  0x47: 'distributor ad block end',
  0x50: 'network start',
  0x51: 'network end',
};

/** segmentation_upid_type, SCTE 35 Table 22. */
const UPID_TYPES: Record<number, string> = {
  0x00: 'not used',
  0x01: 'user defined',
  0x02: 'ISCI',
  0x03: 'Ad-ID',
  0x04: 'UMID',
  0x05: 'ISAN (deprecated)',
  0x06: 'ISAN',
  0x07: 'TID',
  0x08: 'TI',
  0x09: 'ADI',
  0x0a: 'EIDR',
  0x0b: 'ATSC content identifier',
  0x0c: 'MPU',
  0x0d: 'MID',
  0x0e: 'ADS information',
  0x0f: 'URI',
  0x10: 'UUID',
  0x11: 'SCR',
};

const DEVICE_RESTRICTIONS = ['restrict group 0', 'restrict group 1', 'restrict group 2', 'none'];

function u16(bytes: number[], at: number): number {
  return (bytes[at] << 8) | bytes[at + 1];
}

function u32(bytes: number[], at: number): number {
  return ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
}

function named(table: Record<number, string>, code: number): string {
  return `${table[code] ?? 'reserved'} (${hex(code)})`;
}

/** Printable ASCII in quotes, anything else as hex bytes. */
function bytesText(bytes: number[]): string {
  if (bytes.length && bytes.every((b) => b >= 0x20 && b < 0x7f)) {
    return `"${String.fromCharCode(...bytes)}"`;
  }
  return bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/** splice_request_data: what to do, which event, how soon and for how long. */
function spliceRequest(data: number[]): string | null {
  if (data.length < 14) return null;
  const type = SPLICE_TYPES[data[0]] ?? `type ${data[0]}`;
  const parts = [type, `event ${u32(data, 1)}`];
  const program = u16(data, 5);
  if (program !== 0) parts.push(`program ${program}`);
  parts.push(`pre-roll ${u16(data, 7)} ms`);
  const tenths = u16(data, 9);
  if (tenths > 0) parts.push(`duration ${(tenths / 10).toFixed(1)} s`);
  if (data[11] !== 0 || data[12] !== 0) parts.push(`avail ${data[11]}/${data[12]}`);
  if (data[13] !== 0) parts.push('auto return');
  return parts.join(', ');
}

/** time_signal_request_data: the pre-roll in milliseconds. */
function timeSignal(data: number[]): string | null {
  if (data.length < 2) return null;
  return `pre-roll ${u16(data, 0)} ms`;
}

/**
 * insert_segmentation_descriptor_request_data. The duration is in whole
 * seconds plus frames; the three sub-segment bytes at the end are optional.
 */
function segmentation(data: number[]): string | null {
  if (data.length < 9) return null;
  const upidLength = data[8];
  const at = 9 + upidLength;
  if (data.length < at + 9) return null;
  // The sub-segment bytes are optional, but an indicator that is set promises
  // both of its fields, so a tail that ends before them is truncated.
  if (data.length > at + 9 && data[at + 9] !== 0 && data.length < at + 12) return null;
  const parts = [`event ${u32(data, 0)}`];
  if (data[4] !== 0) return [...parts, 'cancel'].join(', ');

  parts.push(named(SEGMENTATION_TYPES, data[at]));
  const seconds = u16(data, 5);
  const frames = data[at + 3];
  if (seconds > 0 || frames > 0) {
    parts.push(frames > 0 ? `duration ${seconds} s + ${frames} frames` : `duration ${seconds} s`);
  }
  if (upidLength > 0 || data[7] !== 0) {
    parts.push(`UPID ${named(UPID_TYPES, data[7])} ${bytesText(data.slice(9, at))}`.trimEnd());
  }
  parts.push(`segment ${data[at + 1]}/${data[at + 2]}`);
  if (data.length >= at + 12 && data[at + 9] !== 0) {
    parts.push(`sub-segment ${data[at + 10]}/${data[at + 11]}`);
  }
  if (data[at + 4] !== 0) {
    parts.push('delivery not restricted');
  } else {
    const flags = [];
    if (data[at + 5] !== 0) flags.push('web delivery allowed');
    if (data[at + 6] !== 0) flags.push('no regional blackout');
    if (data[at + 7] !== 0) flags.push('archive allowed');
    flags.push(`devices ${DEVICE_RESTRICTIONS[data[at + 8]] ?? hex(data[at + 8])}`);
    parts.push(`restricted: ${flags.join(', ')}`);
  }
  return parts.join(', ');
}

/** insert_DTMF_descriptor_request_data: pre-roll in tenths of a second. */
function dtmf(data: number[]): string | null {
  if (data.length < 2 || data.length < 2 + data[1]) return null;
  const chars = data.slice(2, 2 + data[1]);
  const text = String.fromCharCode(...chars);
  const digits = /^[0-9*#]*$/.test(text) ? `"${text}"` : bytesText(chars);
  return `pre-roll ${(data[0] / 10).toFixed(1)} s, ${digits}`;
}

/** insert_avail_descriptor_request_data: a list of 32-bit provider avail ids. */
function avail(data: number[]): string | null {
  if (data.length < 1 || data.length < 1 + 4 * data[0]) return null;
  const ids = Array.from({ length: data[0] }, (_, i) => u32(data, 1 + 4 * i));
  return `provider avails ${ids.join(', ') || 'none'}`;
}

function descriptors(data: number[]): string | null {
  if (data.length < 1) return null;
  return `${data[0]} descriptors, ${data.length - 1} B`;
}

function proprietary(data: number[]): string | null {
  if (data.length < 5) return null;
  return `id ${bytesText(data.slice(0, 4))}, command ${hex(data[4])}, ${data.length - 5} B`;
}

/** insert_tier_data: a 12-bit tier. */
function tier(data: number[]): string | null {
  if (data.length < 2) return null;
  return `tier ${hex(u16(data, 0) & 0x0fff, 3)}`;
}

/** insert_time_descriptor: 48-bit TAI seconds, 32-bit nanoseconds, UTC offset. */
function timeDescriptor(data: number[]): string | null {
  if (data.length < 12) return null;
  const seconds = u16(data, 0) * 2 ** 32 + u32(data, 2);
  const ns = u32(data, 6);
  return `TAI ${seconds}.${String(ns).padStart(9, '0')} s, UTC offset ${u16(data, 10)} s`;
}

const OPERATION_DECODERS: Record<number, (data: number[]) => string | null> = {
  0x0101: spliceRequest,
  0x0104: timeSignal,
  0x0108: descriptors,
  0x0109: dtmf,
  0x010a: avail,
  0x010b: segmentation,
  0x010c: proprietary,
  0x010f: tier,
  0x0110: timeDescriptor,
};

/** An operation's name, and its fields where it has a decoder. */
function operation(id: number, data: number[]): string {
  const name = OPERATIONS[id] ?? `operation ${hex(id, 4)}`;
  const decode = OPERATION_DECODERS[id];
  if (!decode) return name;
  const detail = decode(data);
  if (detail === null) return `${name} (truncated)`;
  return `${name}: ${detail}`;
}

const GPI_EDGES = ['open to closed', 'closed to open'];

/**
 * The timestamp of a multiple operation message: a type byte and the data that
 * type implies. Null for a type it does not know or that runs past the end.
 */
function timestamp(body: number[], at: number): { text: string; length: number } | null {
  const type = body[at];
  const d = body.slice(at + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  switch (type) {
    case 0:
      return { text: 'none', length: 1 };
    case 1:
      if (d.length < 6) return null;
      return {
        text: `UTC ${u32(d, 0)}.${String(u16(d, 4)).padStart(6, '0')} s`,
        length: 7,
      };
    case 2:
      if (d.length < 4) return null;
      return { text: `VITC ${pad(d[0])}:${pad(d[1])}:${pad(d[2])}:${pad(d[3])}`, length: 5 };
    case 3:
      if (d.length < 2) return null;
      return { text: `GPI ${d[0]}, ${GPI_EDGES[d[1]] ?? `edge ${hex(d[1])}`}`, length: 3 };
    default:
      return null;
  }
}

/**
 * An SCTE-104 message carried as ST 2010, DID 0x41 / SDID 0x07.
 *
 * The operations of a multiple operation message are read up to the end of
 * the packet rather than to messageSize, which some encoders write without
 * its own four header bytes; a size that disagrees with the packet shows as a
 * note.
 */
function decodeScte104({ udw }: Packet): AncDecoded | null {
  // The first word is the payload descriptor. Bit 1 marks a packet that
  // continues an earlier packet's message and has no header of its own; bit 2
  // marks a message that goes on in the packets after this one.
  if (udw.length < 1 || (udw[0] & 0x02) !== 0) return null;
  const continues = (udw[0] & 0x04) !== 0;
  const msg = udw.slice(1);
  if (msg.length < 4) return null;
  const opId = u16(msg, 0);
  const size = u16(msg, 2);
  const title = 'SCTE-104 message';
  const fields: AncDecoded['fields'] = [{ key: 'message size', value: `${size} B` }];
  if (continues) {
    fields.push({ key: 'note', value: 'message continues in another packet' });
    return { title, fields };
  }
  if (size !== msg.length) {
    fields.push({ key: 'note', value: `messageSize ${size} B, packet carries ${msg.length} B` });
  }

  if (opId !== 0xffff) {
    // Single operation: 13 bytes of header, then that operation's data.
    // Bytes past a plausible messageSize are padding, not operation data.
    if (msg.length < 13) return null;
    const end = size >= 13 && size <= msg.length ? size : msg.length;
    fields.push({ key: 'type', value: 'single operation' });
    fields.push({ key: 'operation', value: operation(opId, msg.slice(13, end)) });
    return { title, fields };
  }

  // Multiple operations: header, a timestamp, a count and the operations.
  if (msg.length < 11) return null;
  fields.push({ key: 'type', value: 'multiple operation' });
  fields.push({
    key: 'header',
    value: `AS ${msg[5]}, message ${msg[6]}, DPI PID index ${u16(msg, 7)}`,
  });
  const ts = timestamp(msg, 10);
  if (!ts || msg.length < 10 + ts.length + 1) return null;
  if (ts.text !== 'none') fields.push({ key: 'timestamp', value: ts.text });
  let at = 10 + ts.length;
  const count = msg[at++];
  for (let i = 0; i < count; i++) {
    if (at + 4 > msg.length) return null;
    const id = u16(msg, at);
    const length = u16(msg, at + 2);
    at += 4;
    if (at + length > msg.length) return null;
    fields.push({ key: `operation ${i + 1}`, value: operation(id, msg.slice(at, at + length)) });
    at += length;
  }
  return { title, fields };
}

const DECODERS: Record<string, (packet: Packet) => AncDecoded | null> = {
  '65/1': decodePayloadId,
  '65/5': decodeAfd,
  '65/7': decodeScte104,
};

/**
 * What a packet's payload says, for the DID/SDID pairs that have a decoder.
 * Null for any other pair and for a payload that does not fit its format, so a
 * card shows the raw words rather than a decode that may be wrong.
 */
export function decodeAnc(packet: Packet & { parityOk?: boolean }): AncDecoded | null {
  if (packet.parityOk === false) return null;
  return DECODERS[`${packet.did}/${packet.sdid}`]?.(packet) ?? null;
}
