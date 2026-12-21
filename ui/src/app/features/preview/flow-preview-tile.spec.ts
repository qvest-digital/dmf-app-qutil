import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AncGrain } from '../../core/api/models';
import { FlowPreview } from './flow-preview';
import { PreviewRequest } from './preview-controller';
import { tileFormat } from './tile-format';

const VIDEO = 'c3000000-0000-4000-8000-000000000001';
const AUDIO = 'c3000000-0000-4000-8000-000000000002';
const DATA = 'c3000000-0000-4000-8000-000000000003';

class FakePeerConnection {
  iceGatheringState = 'complete';
  localDescription = { sdp: 'v=0', type: 'offer' };
  connectionState = 'new';
  ontrack: unknown = null;
  onconnectionstatechange: unknown = null;
  addTransceiver(): void {}
  async createOffer(): Promise<{ sdp: string; type: string }> {
    return { sdp: 'v=0', type: 'offer' };
  }
  async setLocalDescription(): Promise<void> {}
  async setRemoteDescription(): Promise<void> {}
  addEventListener(): void {}
  removeEventListener(): void {}
  close(): void {}
}

const CAPTIONED: AncGrain = {
  flow: DATA,
  captions: {
    cdps: 10,
    badCdps: 0,
    parityErrors: 0,
    droppedPackets: 0,
    missedGrains: 0,
    resets: 0,
    cea608: [{ channel: 'CC1', rows: ['', 'GOOD EVENING'] }],
  },
};

/**
 * A group's picture and sound open as one tile: the format header the flow
 * definitions state, and the captions the group's ANC flow carries drawn over
 * the picture. A tile that dropped either would be the plain A/V card again.
 */
describe('FlowPreview A/V tile', () => {
  let fixture: ComponentFixture<FlowPreview>;
  let http: HttpTestingController;
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.removeItem('qutil.tile.cc');
    (globalThis as unknown as { RTCPeerConnection: unknown }).RTCPeerConnection =
      FakePeerConnection;
    globalThis.fetch = (async () =>
      new Response('v=0', {
        status: 201,
        headers: { 'Content-Type': 'application/sdp' },
      })) as typeof fetch;
    TestBed.configureTestingModule({
      imports: [FlowPreview],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    fixture.destroy();
    http.match(() => true).forEach((req) => req.flush({}));
    http.verify();
    localStorage.removeItem('qutil.tile.cc');
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const ccText = () => el().querySelector('.tl-cc')?.textContent?.trim() ?? null;

  function open(extra: Partial<PreviewRequest> = {}): void {
    fixture = TestBed.createComponent(FlowPreview);
    fixture.componentRef.setInput('request', {
      id: VIDEO,
      label: 'ingest video + ingest audio',
      format: 'video',
      channels: 8,
      audioId: AUDIO,
      header: tileFormat(
        {
          mediaType: 'video/v210',
          height: 1080,
          fps: 50,
          colorspace: 'BT709',
          transferCharacteristic: 'SDR',
        },
        { channels: 8, sampleRate: '48 kHz' },
      ),
      ...extra,
    } satisfies PreviewRequest);
    fixture.detectChanges();
    http
      .expectOne((r) => r.method === 'POST' && r.url.startsWith(`/api/preview/${VIDEO}`))
      .flush({ path: 'p', hls: 'h', whep: 'w', format: 'video', audio: AUDIO });
    fixture.detectChanges();
  }

  function answerAnc(body: AncGrain | null, status = 200): void {
    const req = http.expectOne((r) => r.method === 'GET' && r.url === `/api/anc/${DATA}`);
    if (body) req.flush(body);
    else req.flush({ error: 'reader gone' }, { status, statusText: 'Bad Gateway' });
    fixture.detectChanges();
  }

  it('prints what the flow definitions state above the picture', () => {
    open({ dataId: DATA });
    answerAnc(CAPTIONED);

    const head = el().querySelector('.tl-head')!.textContent!.replace(/\s+/g, ' ');
    expect(head).toContain('v210 1080p50');
    expect(head).toContain('SDR');
    expect(head).toContain('Rec. 709');
    expect(head).toContain('8ch 48 kHz');
    expect(head).toContain('608 CC1');
  });

  it('draws the caption rows with text over the picture', () => {
    open({ dataId: DATA });
    answerAnc(CAPTIONED);

    expect(ccText()).toBe('GOOD EVENING');
  });

  it('hides captions on CC and remembers that for the next tile', () => {
    open({ dataId: DATA });
    answerAnc(CAPTIONED);

    (el().querySelector('.tl-tool') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(ccText()).toBeNull();
    expect(localStorage.getItem('qutil.tile.cc')).toBe('0');
  });

  /** Text that was on the picture a moment ago stays; the ANC dot says why. */
  it('keeps the last captions through a failed read and marks the ANC flow', () => {
    open({ dataId: DATA });
    answerAnc(CAPTIONED);
    (fixture.componentInstance as unknown as { pollCaptions(id: string): void }).pollCaptions(DATA);
    answerAnc(null, 502);

    expect(ccText()).toBe('GOOD EVENING');
    expect(el().querySelector('.tl-dot.bad')).not.toBeNull();
  });

  it('reads no ANC and offers no CC for a group without an ANC flow', () => {
    open();

    http.expectNone((r) => r.url.startsWith('/api/anc/'));
    expect(el().querySelector('.tl-tool .tl-tool-k')).toBeNull();
    expect(el().querySelector('.tl-head')!.textContent).toContain('none');
  });

  it('stands the meters beside the picture as a column', () => {
    open();

    expect(el().querySelector('.tl-body .pv-meter-col')).not.toBeNull();
    expect(el().querySelector('.pv-audio')).toBeNull();
  });

  it('lays out a single flow as the plain card', () => {
    fixture = TestBed.createComponent(FlowPreview);
    fixture.componentRef.setInput('request', {
      id: VIDEO,
      label: 'v',
      format: 'video',
      channels: 2,
    });
    fixture.detectChanges();
    http
      .expectOne((r) => r.method === 'POST')
      .flush({ path: 'p', hls: 'h', whep: 'w', format: 'video' });
    fixture.detectChanges();

    expect(el().querySelector('.tl-head')).toBeNull();
    expect(el().querySelector('.pv-full')).not.toBeNull();
  });
  /**
   * An operator knows a source by its group name, and every API and log names
   * a flow by its id; a tile that showed neither left both to be looked up in
   * the flow list.
   */
  it('names the group, a non-primary domain and every track by its flow id', () => {
    open({ dataId: DATA, group: 'mxl-audio-testsrc', domain: 'studio-b' });
    answerAnc(CAPTIONED);

    expect(el().querySelector('.tl-group')!.textContent).toContain('mxl-audio-testsrc');
    expect(el().querySelector('.tl-group .tl-badge')!.textContent!.trim()).toBe('studio-b');
    const ids = [...el().querySelectorAll('.tl-id')].map((b) => b.textContent!.trim());
    expect(ids).toEqual([VIDEO, AUDIO, DATA]);
  });

  it('shows no domain badge for the primary domain', () => {
    open({ group: 'mxl-audio-testsrc' });

    expect(el().querySelector('.tl-group .tl-badge')).toBeNull();
    expect(el().querySelectorAll('.tl-id')).toHaveLength(2);
  });

  it('copies a flow id and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    open();

    (el().querySelector('.tl-id') as HTMLButtonElement).click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith(VIDEO);
    expect(el().querySelector('.tl-id')!.textContent!.trim()).toBe('copied');
  });
});
