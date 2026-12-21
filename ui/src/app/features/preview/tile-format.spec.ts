import { tileFormat } from './tile-format';

describe('tileFormat', () => {
  it('prints a 1080p50 v210 picture the way a monitoring wall does', () => {
    const f = tileFormat(
      {
        mediaType: 'video/v210',
        height: 1080,
        fps: 50,
        colorspace: 'BT709',
        transferCharacteristic: 'SDR',
      },
      { channels: 8, sampleRate: '48 kHz' },
    );
    expect(f).toEqual({
      video: 'v210 1080p50',
      colorspace: 'Rec. 709',
      transfer: 'SDR',
      audio: '8ch 48 kHz',
    });
  });

  it('names an HDR transfer and a wide gamut', () => {
    const f = tileFormat(
      {
        mediaType: 'video/jxsv',
        height: 2160,
        fps: 59.94,
        colorspace: 'BT2020',
        transferCharacteristic: 'PQ',
      },
      null,
    );
    expect(f.video).toBe('JXS 2160p59.94');
    expect(f.colorspace).toBe('Rec. 2020');
    expect(f.transfer).toBe('HDR PQ');
    expect(f.audio).toBeNull();
  });

  it('marks an interlaced picture by its scan, at its frame rate', () => {
    const f = tileFormat(
      { mediaType: 'video/v210', height: 1080, fps: 25, interlaceMode: 'interlaced_tff' },
      null,
    );
    expect(f.video).toBe('v210 1080i25');
  });

  // An absent transfer characteristic defaults to SDR in the register, but the
  // header shows what the flow said, so a flow that said nothing gets no badge.
  it('leaves out what the definition does not state', () => {
    const f = tileFormat({ mediaType: 'video/v210', height: 1080, fps: 50 }, {});
    expect(f.colorspace).toBeNull();
    expect(f.transfer).toBeNull();
    expect(f.audio).toBeNull();
  });

  it('passes through a value it has no print name for', () => {
    const f = tileFormat({ colorspace: 'XYZ', transferCharacteristic: 'LINEAR' }, null);
    expect(f.colorspace).toBe('XYZ');
    expect(f.transfer).toBe('LINEAR');
    expect(f.video).toBeNull();
  });
});
