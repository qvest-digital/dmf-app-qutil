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
  // a multiple operation message with one splice_request_data
  const message = [
    0xff,
    0xff,
    0x00,
    0x00, // opID, size patched below
    0x00,
    0x00,
    0x00,
    0x00,
    0x00, // protocol, AS, number, DPI PID
    0x00, // SCTE-35 protocol version
    0x00, // time type: none
    0x01, // one operation
    0x01,
    0x01,
    0x00,
    0x0e, // splice_request_data, 14 bytes
    0x02,
    0x00,
    0x00,
    0x04,
    0xd2,
    0x00,
    0x07,
    0x0f,
    0xa0,
    0x01,
    0x2c,
    0x01,
    0x01,
    0x01,
  ];
  message[2] = 0;
  message[3] = message.length;

  it('lists the operations of a multiple operation message', () => {
    const d = decodeAnc(scte([0, ...message]));
    expect(value(d, 'type')).toBe('multiple operation');
    expect(value(d, 'operation 1')).toBe(
      'splice_request_data: start immediate, event 1234, pre-roll 4000 ms, duration 30.0 s, auto return',
    );
  });

  it('says so when the message continues in another packet', () => {
    const d = decodeAnc(scte([0, 0xff, 0xff, 0x01, 0x00, 0x00]));
    expect(value(d, 'note')).toBe('message continues in another packet');
  });

  it('leaves a continuation fragment raw, as it carries no message header', () => {
    expect(decodeAnc(scte([0x04, ...message]))).toBeNull();
    expect(decodeAnc(scte([0x06, ...message]))).toBeNull();
  });

  it('is not decoded when an operation overruns the message', () => {
    const bad = [...message];
    bad[14] = 0xff;
    expect(decodeAnc(scte([0, ...bad]))).toBeNull();
  });
});

describe('decodeAnc dispatch', () => {
  it('ignores other pairs and packets with a parity mismatch', () => {
    expect(decodeAnc({ did: 0x45, sdid: 0x01, udw: [1, 2, 3, 4, 5, 6, 7, 8] })).toBeNull();
    expect(decodeAnc({ ...pid([0x85, 0xc5, 0, 0]), parityOk: false })).toBeNull();
  });
});
