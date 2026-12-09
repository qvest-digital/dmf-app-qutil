import { describe, expect, it } from 'vitest';
import { decodeAnc } from './anc-decode';

const afd = (udw: number[]) => ({ did: 0x41, sdid: 0x05, udw });
const pid = (udw: number[]) => ({ did: 0x41, sdid: 0x01, udw });
const scte = (udw: number[]) => ({ did: 0x41, sdid: 0x07, udw });

function value(d: ReturnType<typeof decodeAnc>, key: string): string | undefined {
  return d?.fields.find((f) => f.key === key)?.value;
}

describe('decodeAnc AFD', () => {
  it('reads the code, the coded frame and the bar flags', () => {
    const d = decodeAnc(afd([(10 << 3) | 0x04, 0, 0, 0xa0, 0, 0, 0, 0]));
    expect(value(d, 'AFD')).toBe('10 - 16:9 image, centre');
    expect(value(d, 'coded frame')).toBe('16:9');
    expect(value(d, 'bar data')).toBe('top, left');
  });

  it('omits bar data when no flag is set and calls an unassigned code reserved', () => {
    const d = decodeAnc(afd([1 << 3, 0, 0, 0, 0, 0, 0, 0]));
    expect(value(d, 'AFD')).toBe('1 - reserved');
    expect(value(d, 'coded frame')).toBe('4:3');
    expect(value(d, 'bar data')).toBeUndefined();
  });

  it('is not decoded when shorter than its eight words', () => {
    expect(decodeAnc(afd([0x50, 0, 0]))).toBeNull();
  });
});

describe('decodeAnc payload identification', () => {
  it('reads scanning and frame rate', () => {
    expect(value(decodeAnc(pid([0x85, 0xc5, 0, 0])), 'scanning')).toBe('progressive');
    expect(value(decodeAnc(pid([0x85, 0xc5, 0, 0])), 'frame rate')).toBe('25 Hz');
    expect(value(decodeAnc(pid([0x85, 0x05, 0, 0])), 'scanning')).toBe('interlaced');
    expect(value(decodeAnc(pid([0x85, 0x4a, 0, 0])), 'frame rate')).toBe('59.94 Hz');
    expect(value(decodeAnc(pid([0x85, 0x45, 0, 0])), 'scanning')).toContain('PsF');
  });

  it('keeps an unknown rate code visible', () => {
    expect(value(decodeAnc(pid([0x85, 0x0f, 0, 0])), 'frame rate')).toBe('code 0xF');
  });
});

describe('decodeAnc SCTE-104', () => {
  type Op = [id: number, data: number[]];

  /**
   * A multiple operation message: AS index 1, message number 2, DPI PID
   * index 3, then the timestamp and the operations. messageSize counts the
   * whole message unless `sizeDelta` says otherwise. The payload descriptor
   * says version 1, a complete message.
   */
  function mom(ops: Op[], ts: number[] = [0], sizeDelta = 0): number[] {
    const body = ops.flatMap(([id, data]) => [
      id >> 8,
      id & 0xff,
      data.length >> 8,
      data.length & 0xff,
      ...data,
    ]);
    const msg = [0xff, 0xff, 0, 0, 0, 1, 2, 0, 3, 0, ...ts, ops.length, ...body];
    const size = msg.length + sizeDelta;
    msg[2] = size >> 8;
    msg[3] = size & 0xff;
    return [0x08, ...msg];
  }

  const spliceRequest: Op = [
    0x0101,
    [0x02, 0x00, 0x00, 0x04, 0xd2, 0x00, 0x00, 0x0f, 0xa0, 0x01, 0x2c, 0x00, 0x00, 0x01],
  ];

  // event 42, 30 s, Ad-ID "ABCD0001000H", break start, segment 1/1
  const adId = [...'ABCD0001000H'].map((c) => c.charCodeAt(0));
  const segment = (tail: number[]): number[] => [
    0x00,
    0x00,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x1e,
    0x03,
    adId.length,
    ...adId,
    0x22,
    1,
    1,
    0,
    ...tail,
  ];

  it('decodes splice_request_data', () => {
    expect(value(decodeAnc(scte(mom([spliceRequest]))), 'operation 1')).toBe(
      'splice_request_data: start immediate, event 1234, pre-roll 4000 ms, duration 30.0 s, auto return',
    );
  });

  it('shows the program and avail of a splice request only when set', () => {
    const data = [...spliceRequest[1]];
    data[6] = 7;
    data[11] = 1;
    data[12] = 2;
    expect(value(decodeAnc(scte(mom([[0x0101, data]]))), 'operation 1')).toContain(
      'event 1234, program 7, pre-roll 4000 ms, duration 30.0 s, avail 1/2',
    );
  });

  it('reads the header and leaves out an absent timestamp', () => {
    const d = decodeAnc(scte(mom([[0x0102, []]])));
    expect(value(d, 'type')).toBe('multiple operation');
    expect(value(d, 'header')).toBe('AS 1, message 2, DPI PID index 3');
    expect(value(d, 'timestamp')).toBeUndefined();
    expect(value(d, 'operation 1')).toBe('splice_null_request_data');
    expect(value(d, 'note')).toBeUndefined();
  });

  it('reads each timestamp type', () => {
    const ts = (bytes: number[]) => value(decodeAnc(scte(mom([[0x0102, []]], bytes))), 'timestamp');
    expect(ts([1, 0x00, 0x00, 0x01, 0x00, 0x01, 0xf4])).toBe('UTC 256.000500 s');
    expect(ts([2, 10, 4, 5, 24])).toBe('VITC 10:04:05:24');
    expect(ts([3, 2, 1])).toBe('GPI 2, closed to open');
    expect(decodeAnc(scte(mom([[0x0102, []]], [4])))).toBeNull();
  });

  it('decodes a time signal with its segmentation descriptor', () => {
    const d = decodeAnc(
      scte(
        mom([
          [0x0104, [0x07, 0xd0]],
          [0x010b, segment([1, 0, 0, 0, 3])],
        ]),
      ),
    );
    expect(value(d, 'operation 1')).toBe('time_signal_request_data: pre-roll 2000 ms');
    expect(value(d, 'operation 2')).toBe(
      'insert_segmentation_descriptor_request_data: event 42, break start (0x22), ' +
        'duration 30 s, UPID Ad-ID (0x03) "ABCD0001000H", segment 1/1, delivery not restricted',
    );
  });

  it('lists the restrictions when delivery is restricted', () => {
    const op = (tail: number[]) =>
      value(decodeAnc(scte(mom([[0x010b, segment(tail)]]))), 'operation 1');
    expect(op([0, 1, 0, 0, 2])).toContain(
      'restricted: web delivery allowed, devices restrict group 2',
    );
    expect(op([0, 0, 1, 0, 0])).toContain(
      'restricted: no regional blackout, devices restrict group 0',
    );
    expect(op([0, 0, 0, 1, 3])).toContain('restricted: archive allowed, devices none');
  });

  it('reads the optional sub-segment and the duration frames', () => {
    const data = segment([1, 0, 0, 0, 3, 1, 2, 4]);
    data[9 + adId.length + 3] = 12;
    const d = decodeAnc(scte(mom([[0x010b, data]])));
    expect(value(d, 'operation 1')).toContain('duration 30 s + 12 frames');
    expect(value(d, 'operation 1')).toContain('sub-segment 2/4');
  });

  it('shows a binary UPID as hex and a cancel as just the event', () => {
    const uuid = [
      0x00, 0x00, 0x00, 0x07, 0x00, 0x00, 0x00, 0x10, 2, 0xde, 0xad, 0x10, 0, 0, 0, 1, 0, 0, 0, 3,
    ];
    expect(value(decodeAnc(scte(mom([[0x010b, uuid]]))), 'operation 1')).toContain(
      'UPID UUID (0x10) DE AD',
    );
    const cancel = segment([1, 0, 0, 0, 3]);
    cancel[4] = 1;
    expect(value(decodeAnc(scte(mom([[0x010b, cancel]]))), 'operation 1')).toBe(
      'insert_segmentation_descriptor_request_data: event 42, cancel',
    );
  });

  it('decodes the descriptor operations', () => {
    const d = decodeAnc(
      scte(
        mom([
          [0x0109, [25, 3, 0x31, 0x32, 0x2a]],
          [0x010a, [2, 0, 0, 0, 1, 0, 0, 1, 0]],
          [0x010f, [0xf1, 0x23]],
          [0x0110, [0, 0, 0x65, 0x4a, 0x2b, 0x00, 0, 0, 0, 5, 0, 37]],
          [0x010c, [0x43, 0x55, 0x45, 0x49, 0x07, 0xaa]],
        ]),
      ),
    );
    expect(value(d, 'operation 1')).toBe(
      'insert_DTMF_descriptor_request_data: pre-roll 2.5 s, "12*"',
    );
    expect(value(d, 'operation 2')).toBe(
      'insert_avail_descriptor_request_data: provider avails 1, 256',
    );
    expect(value(d, 'operation 3')).toBe('insert_tier_data: tier 0x123');
    expect(value(d, 'operation 4')).toBe(
      'insert_time_descriptor: TAI 1699359488.000000005 s, UTC offset 37 s',
    );
    expect(value(d, 'operation 5')).toBe(
      'proprietary_command_request_data: id "CUEI", command 0x07, 1 B',
    );
  });

  it('marks an operation too short for its fields as truncated', () => {
    expect(value(decodeAnc(scte(mom([[0x0104, [0x07]]]))), 'operation 1')).toBe(
      'time_signal_request_data (truncated)',
    );
  });

  it('decodes a message whose messageSize leaves out its own header', () => {
    // as switchframe writes it: four bytes short of the message
    const d = decodeAnc(scte(mom([[0x0102, []]], [0], -4)));
    expect(value(d, 'operation 1')).toBe('splice_null_request_data');
    expect(value(d, 'note')).toBe('messageSize 12 B, packet carries 16 B');
  });

  it('reads the header of the first fragment and says the message goes on', () => {
    const d = decodeAnc(scte([0x0c, 0xff, 0xff, 0x01, 0x00, 0x00]));
    expect(value(d, 'note')).toBe('message continues in another packet');
  });

  it('leaves intermediate and final fragments raw, as they carry no header', () => {
    const message = mom([spliceRequest]).slice(1);
    expect(decodeAnc(scte([0x0e, ...message]))).toBeNull();
    expect(decodeAnc(scte([0x0a, ...message]))).toBeNull();
  });

  it('notes a messageSize beyond a complete packet instead of claiming a fragment', () => {
    const d = decodeAnc(scte(mom([[0x0102, []]], [0], 48)));
    expect(value(d, 'note')).toBe('messageSize 64 B, packet carries 16 B');
    expect(value(d, 'operation 1')).toBe('splice_null_request_data');
  });

  it('marks variable-length operations that run past their data as truncated', () => {
    const op = (o: Op) => value(decodeAnc(scte(mom([o]))), 'operation 1');
    expect(op([0x010b, [0, 0, 0, 1, 0, 0, 0, 3, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0]])).toBe(
      'insert_segmentation_descriptor_request_data (truncated)',
    );
    expect(op([0x010b, segment([1, 0, 0, 0])])).toBe(
      'insert_segmentation_descriptor_request_data (truncated)',
    );
    expect(op([0x010b, segment([1, 0, 0, 0, 3, 1])])).toBe(
      'insert_segmentation_descriptor_request_data (truncated)',
    );
    expect(op([0x010b, segment([1, 0, 0, 0, 3, 1, 2])])).toBe(
      'insert_segmentation_descriptor_request_data (truncated)',
    );
    expect(op([0x010a, [3, 0, 0, 0, 1]])).toBe('insert_avail_descriptor_request_data (truncated)');
    expect(op([0x0109, [25, 5, 0x31]])).toBe('insert_DTMF_descriptor_request_data (truncated)');
    expect(decodeAnc(scte(mom([], [1, 0, 0])))).toBeNull();
  });

  it('shows DTMF that is not digits, star or hash as hex', () => {
    expect(value(decodeAnc(scte(mom([[0x0109, [25, 2, 0xe9, 0x0a]]]))), 'operation 1')).toBe(
      'insert_DTMF_descriptor_request_data: pre-roll 2.5 s, E9 0A',
    );
  });

  it('names an unknown operation and counts descriptor bytes', () => {
    const d = decodeAnc(
      scte(
        mom([
          [0x0200, [1]],
          [0x0108, [2, 0x00, 0x01, 0x02]],
        ]),
      ),
    );
    expect(value(d, 'operation 1')).toBe('operation 0x0200');
    expect(value(d, 'operation 2')).toBe('insert_descriptor_request_data: 2 descriptors, 3 B');
  });

  it('is not decoded when an operation overruns the message', () => {
    const bad = mom([spliceRequest]);
    bad[16] = 0xff;
    expect(decodeAnc(scte(bad))).toBeNull();
  });

  it('decodes a single operation message', () => {
    const header = [0x01, 0x04, 0x00, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const d = decodeAnc(scte([0x08, ...header, 0x00, 0x64]));
    expect(value(d, 'type')).toBe('single operation');
    expect(value(d, 'operation')).toBe('time_signal_request_data: pre-roll 100 ms');
  });

  it('ends a single operation at messageSize, leaving padding out of it', () => {
    const header = [0x01, 0x0c, 0x00, 18, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const d = decodeAnc(scte([0x08, ...header, 0x43, 0x55, 0x45, 0x49, 0x07, 0, 0, 0]));
    expect(value(d, 'operation')).toBe(
      'proprietary_command_request_data: id "CUEI", command 0x07, 0 B',
    );
  });
});

describe('decodeAnc dispatch', () => {
  it('ignores other pairs and packets with a parity mismatch', () => {
    expect(decodeAnc({ did: 0x45, sdid: 0x01, udw: [1, 2, 3, 4, 5, 6, 7, 8] })).toBeNull();
    expect(decodeAnc({ ...pid([0x85, 0xc5, 0, 0]), parityOk: false })).toBeNull();
  });
});
