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
  0x0101: 'splice_request_data',
  0x0102: 'splice_null_request_data',
  0x0103: 'start_schedule_download_request_data',
  0x0104: 'time_signal_request_data',
  0x0105: 'transmit_schedule_request_data',
  0x0106: 'component_mode_dpi_request_data',
  0x0107: 'encrypted_dpi_request_data',
  0x0108: 'insert_descriptor_request_data',
  0x0109: 'insert_dtmf_descriptor_request_data',
  0x010a: 'insert_avail_descriptor_request_data',
  0x010b: 'insert_segmentation_descriptor_request_data',
  0x010c: 'proprietary_command_request_data',
};

function u16(bytes: number[], at: number): number {
  return (bytes[at] << 8) | bytes[at + 1];
}

function u32(bytes: number[], at: number): number {
  return ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
}

/** splice_request_data: what to do, which event, how soon and for how long. */
function spliceRequest(data: number[]): string {
  if (data.length < 14) return 'splice_request_data (truncated)';
  const type = SPLICE_TYPES[data[0]] ?? `type ${data[0]}`;
  const parts = [`${type}`, `event ${u32(data, 1)}`, `pre-roll ${u16(data, 7)} ms`];
  const tenths = u16(data, 9);
  if (tenths > 0) parts.push(`duration ${(tenths / 10).toFixed(1)} s`);
  if (data[13] !== 0) parts.push('auto return');
  return `splice_request_data: ${parts.join(', ')}`;
}

function operation(id: number, data: number[]): string {
  if (id === 0x0101) return spliceRequest(data);
  return OPERATIONS[id] ?? `operation ${hex(id, 4)}`;
}

/**
 * The timestamp of a multiple operation message: a type byte and the data that
 * type implies. Returns its length, or -1 for a type it does not know.
 */
function timestampLength(type: number): number {
  return [1, 7, 5, 3][type] ?? -1;
}

/** An SCTE-104 splice message carried as ST 2010, DID 0x41 / SDID 0x07. */
function decodeScte104({ udw }: Packet): AncDecoded | null {
  // The first word is the payload descriptor. Bit 2 marks a fragment that
  // continues an earlier packet's message, which has no header of its own.
  if ((udw[0] & 0x04) !== 0) return null;
  const msg = udw.slice(1);
  if (msg.length < 4) return null;
  const opId = u16(msg, 0);
  const size = u16(msg, 2);
  const title = 'SCTE-104 message';
  const fields: AncDecoded['fields'] = [{ key: 'message size', value: `${size} B` }];
  if (size > msg.length) {
    fields.push({ key: 'note', value: 'message continues in another packet' });
    return { title, fields };
  }
  const body = msg.slice(0, size);

  if (opId !== 0xffff) {
    // Single operation: 13 bytes of header, then that operation's data.
    if (body.length < 13) return null;
    fields.push({ key: 'type', value: 'single operation' });
    fields.push({ key: 'operation', value: operation(opId, body.slice(13)) });
    return { title, fields };
  }

  // Multiple operations: header, a timestamp, a count and the operations.
  if (body.length < 11) return null;
  fields.push({ key: 'type', value: 'multiple operation' });
  const tsType = body[10];
  const tsLength = timestampLength(tsType);
  if (tsLength < 0 || body.length < 10 + tsLength + 1) return null;
  let at = 10 + tsLength;
  const count = body[at++];
  for (let i = 0; i < count; i++) {
    if (at + 4 > body.length) return null;
    const id = u16(body, at);
    const length = u16(body, at + 2);
    at += 4;
    if (at + length > body.length) return null;
    fields.push({ key: `operation ${i + 1}`, value: operation(id, body.slice(at, at + length)) });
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
