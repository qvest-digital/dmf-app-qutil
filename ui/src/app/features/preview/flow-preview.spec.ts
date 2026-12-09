import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FlowPreview } from './flow-preview';
import { PreviewController } from './preview-controller';

const FLOW = 'd4d00000-0000-4000-8000-00000000a002';

/**
 * A browser is served two channels of an audio flow whatever its width, so a
 * 12-channel flow is only fully reachable if every pair can be asked for. These
 * cover the asking: that the buttons span the flow and that pressing one names
 * the pair on the wire in the form the aggregator validates.
 */
describe('FlowPreview channel pairs', () => {
  let fixture: ComponentFixture<FlowPreview>;
  let http: HttpTestingController;

  function buttons(): HTMLButtonElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.pv-chan'));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FlowPreview],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Destroying the card releases its path, and any /start left unflushed is not
    // the assertion under test.
    fixture.destroy();
    http.match(() => true).forEach((req) => req.flush({}));
    http.verify();
  });

  function openAudio(channels: number): void {
    fixture = TestBed.createComponent(FlowPreview);
    fixture.componentRef.setInput('request', {
      id: FLOW,
      label: 'telos-upmax-out',
      format: 'audio',
      channels,
    });
    fixture.detectChanges();
  }

  function pendingPreviewPosts(): ReturnType<HttpTestingController['match']> {
    return http.match((r) => r.method === 'POST' && r.url.startsWith(`/api/preview/${FLOW}`));
  }

  it('offers one button per pair of a 12-channel flow', () => {
    openAudio(12);
    expect(buttons().map((b) => b.textContent?.trim())).toEqual([
      '1/2',
      '3/4',
      '5/6',
      '7/8',
      '9/10',
      '11/12',
    ]);
  });

  it('keeps a lone trailing channel selectable on its own', () => {
    openAudio(5);
    expect(buttons().map((b) => b.textContent?.trim())).toEqual(['1/2', '3/4', '5']);
  });

  it('keeps the status line of a sound card even while it is empty', () => {
    openAudio(2);
    expect(fixture.nativeElement.querySelector('.pv-state')).not.toBeNull();
  });

  it('offers no choice when the flow is a single pair', () => {
    openAudio(2);
    expect(buttons()).toHaveLength(0);
  });

  it('caps a flow wider than twelve channels at six pairs', () => {
    openAudio(16);
    expect(buttons().map((b) => b.textContent?.trim())).toEqual([
      '1/2',
      '3/4',
      '5/6',
      '7/8',
      '9/10',
      '11/12',
    ]);
  });

  it('opens one connection per pair at once, each naming its pair on the wire', () => {
    openAudio(12);
    const requests = pendingPreviewPosts();
    expect(requests.map((r) => decodeURIComponent(r.request.urlWithParams))).toEqual([
      `/api/preview/${FLOW}?owner=preview&channels=1,2`,
      `/api/preview/${FLOW}?owner=preview&channels=3,4`,
      `/api/preview/${FLOW}?owner=preview&channels=5,6`,
      `/api/preview/${FLOW}?owner=preview&channels=7,8`,
      `/api/preview/${FLOW}?owner=preview&channels=9,10`,
      `/api/preview/${FLOW}?owner=preview&channels=11,12`,
    ]);
    requests.forEach((r, i) => r.flush({ path: `p${i}`, hls: '', whep: '', format: 'audio' }));
  });

  it('opens exactly one connection for a flow no wider than a pair', () => {
    openAudio(2);
    const requests = pendingPreviewPosts();
    expect(requests).toHaveLength(1);
    expect(decodeURIComponent(requests[0].request.urlWithParams)).not.toContain('channels=');
    requests[0].flush({ path: 'p', hls: 'h', whep: 'w', format: 'audio' });
  });

  it('marks a pair on the press rather than waiting for the next poll', () => {
    openAudio(12);
    // The first pair is heard as soon as the card opens, before any pair has
    // actually connected, so it starts marked on its own.
    expect(buttons().filter((b) => b.classList.contains('on'))).toHaveLength(1);
    expect(buttons()[0].classList.contains('on')).toBe(true);

    buttons()[2].click();
    fixture.detectChanges();
    expect(buttons().filter((b) => b.classList.contains('on'))).toHaveLength(1);
    expect(buttons()[2].classList.contains('on')).toBe(true);
  });

  it('makes no server call when picking a different pair of a wide flow', () => {
    openAudio(12);
    pendingPreviewPosts().forEach((r) =>
      r.flush({ path: 'p', hls: '', whep: '', format: 'audio' }),
    );

    buttons()[2].click();
    fixture.detectChanges();

    http.expectNone(() => true);
  });
});

/**
 * A data card holds no player at all: ANC has no transport to a browser, so the
 * card polls decoded grains and shows the packets. What matters is that it asks
 * the right endpoint and renders what comes back, including the sender's
 * ANC_Count disagreeing with the packets actually present.
 */
describe('FlowPreview ANC data', () => {
  let fixture: ComponentFixture<FlowPreview>;
  let http: HttpTestingController;

  const ANC = 'a0d30000-0000-4000-8000-000000000001';

  const GRAIN = {
    flow: ANC,
    index: 53595736482,
    rfc8331Length: 96,
    validSlices: 4096,
    totalSlices: 4096,
    declaredCount: 0,
    ancCount: 1,
    elements: [
      {
        line: 9,
        did: 0x60,
        sdid: 0x60,
        dataCount: 16,
        description: 'SMPTE ST 12-2 Ancillary Time Code',
        udw: [1, 33, 66, 2],
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FlowPreview],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FlowPreview);
    fixture.componentRef.setInput('request', {
      id: ANC,
      label: 'ST2110 ANC 30/1',
      format: 'data',
      channels: 0,
    });
    fixture.detectChanges();

    http
      .expectOne((req) => req.method === 'POST' && req.url.startsWith(`/api/preview/${ANC}`))
      .flush({ format: 'data', anc: `/api/anc/${ANC}` });
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    http.match(() => true).forEach((req) => req.flush({}));
    http.verify();
    try {
      localStorage.removeItem('qutil.anc.allGrains');
    } catch {
      // No storage, nothing was kept.
    }
  });

  function flushGrain(): void {
    http.expectOne(`/api/anc/${ANC}`).flush(GRAIN);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('carries no video element', () => {
    flushGrain();
    expect(fixture.nativeElement.querySelector('video')).toBeNull();
  });

  it('names the packet by its DID/SDID and registration', () => {
    flushGrain();
    expect(text()).toContain('0x60/0x60');
    expect(text()).toContain('SMPTE ST 12-2 Ancillary Time Code');
    expect(text()).toContain('Line 9');
    expect(text()).toContain('Data Count Header 16');
  });

  it('shows the UDW as hex', () => {
    flushGrain();
    expect(text()).toContain('0x01 0x21 0x42 0x02');
  });

  it('offers the print options in the header beside the close button, packets or not', () => {
    const actions = (fixture.nativeElement as HTMLElement).querySelector('.pv-actions')!;
    const labels = () =>
      Array.from(actions.querySelectorAll('button')).map(
        (b) => b.getAttribute('aria-label') ?? b.textContent!.trim(),
      );

    expect(labels()).toEqual(['Pause', 'ALL GRAINS', 'ASCII', 'ALL BYTES', '\u2715']);
    flushGrain();
    expect(labels()).toEqual(['Pause', 'ALL GRAINS', 'ASCII', 'ALL BYTES', '\u2715']);
  });

  it.each(['ASCII', 'ALL GRAINS'])('keeps the %s choice for the next card', (label) => {
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    const store = new Map<string, string>();
    const toggle = (card: ComponentFixture<FlowPreview>) =>
      Array.from(
        (card.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.pv-toggle'),
      ).find((b) => b.textContent!.trim() === label)!;
    try {
      const own = TestBed.createComponent(FlowPreview);
      own.componentRef.setInput('request', { id: ANC, label: 'x', format: 'data', channels: 0 });
      own.detectChanges();
      http.match(() => true).forEach((r) => r.flush({ format: 'data', anc: `/api/anc/${ANC}` }));
      own.detectChanges();

      expect(toggle(own).classList.contains('on')).toBe(false);
      toggle(own).click();
      own.detectChanges();
      expect(toggle(own).getAttribute('aria-pressed')).toBe('true');
      expect(toggle(own).classList.contains('on')).toBe(true);

      const next = TestBed.createComponent(FlowPreview);
      next.componentRef.setInput('request', { id: ANC, label: 'x', format: 'data', channels: 0 });
      next.detectChanges();
      expect(toggle(next).classList.contains('on')).toBe(true);
      own.destroy();
      next.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reserves no empty status line under the packets', () => {
    flushGrain();
    expect(fixture.nativeElement.querySelector('.pv-state')).toBeNull();
  });

  it('says so when the header count disagrees with the packets', () => {
    flushGrain();
    expect(text()).toContain('header declares ANC_Count 0');
    const note = Array.from(
      fixture.nativeElement.querySelectorAll('.anc-note') as NodeListOf<HTMLElement>,
    ).find((n) => n.textContent?.includes('ANC_Count'));
    expect(note?.closest('.anc-head')).not.toBeNull();
  });

  function showAllGrains(): void {
    const toggle = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.pv-toggle'),
    ).find((b) => b.textContent!.trim() === 'ALL GRAINS')!;
    // The choice is kept in the browser, so an earlier test may have left it on.
    if (toggle.getAttribute('aria-pressed') !== 'true') toggle.click();
    fixture.detectChanges();
  }

  it('asks for what came after the newest grain it has', () => {
    vi.useFakeTimers();
    try {
      flushGrain();
      showAllGrains();
      vi.advanceTimersByTime(100);
      http.expectOne(`/api/anc/${ANC}?since=${GRAIN.index}`).flush({
        ...GRAIN,
        index: GRAIN.index + 3,
        grains: [GRAIN.index + 1, GRAIN.index + 2, GRAIN.index + 3].map((index) => ({
          ...GRAIN,
          index,
        })),
        gap: false,
      });
      fixture.detectChanges();
      vi.advanceTimersByTime(100);
      http.expectOne(`/api/anc/${ANC}?since=${GRAIN.index + 3}`).flush(GRAIN);
      expect(fixture.nativeElement.querySelectorAll('.anc-gb').length).toBe(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('works with a reader that does not know the cursor', () => {
    vi.useFakeTimers();
    try {
      flushGrain();
      showAllGrains();
      vi.advanceTimersByTime(100);
      http
        .expectOne(`/api/anc/${ANC}?since=${GRAIN.index}`)
        .flush({ ...GRAIN, index: GRAIN.index + 1 });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.anc-gb').length).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  function playPause(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('.pv-play') as HTMLButtonElement;
  }

  it('offers one play and pause button that says what it does', () => {
    flushGrain();
    expect(playPause().getAttribute('aria-label')).toBe('Pause');
    expect(playPause().getAttribute('aria-pressed')).toBe('false');
    playPause().click();
    fixture.detectChanges();
    expect(playPause().getAttribute('aria-label')).toBe('Play');
    expect(playPause().getAttribute('aria-pressed')).toBe('true');
    expect(playPause().querySelector('svg')).not.toBeNull();
  });

  it('asks for no grain while paused and carries on after the newest it has', () => {
    vi.useFakeTimers();
    try {
      flushGrain();
      playPause().click();
      fixture.detectChanges();
      vi.advanceTimersByTime(5000);
      http.expectNone((req) => req.url.startsWith(`/api/anc/${ANC}`));

      playPause().click();
      fixture.detectChanges();
      http.expectOne(`/api/anc/${ANC}?since=${GRAIN.index}`).flush(GRAIN);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps one polling chain when a second one is started while a request is out', () => {
    vi.useFakeTimers();
    try {
      flushGrain();
      playPause().click();
      fixture.detectChanges();
      playPause().click();
      fixture.detectChanges();
      // What the answer of a preview that was still starting does.
      (fixture.componentInstance as unknown as { play(): void }).play();
      http.match((r) => r.url.startsWith(`/api/anc/${ANC}`)).forEach((r) => r.flush(GRAIN));
      vi.advanceTimersByTime(100);

      expect(http.match((r) => r.url.startsWith(`/api/anc/${ANC}`)).length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the answer to a request that was out when it was paused', () => {
    vi.useFakeTimers();
    try {
      flushGrain();
      vi.advanceTimersByTime(100);
      const late = http.expectOne(`/api/anc/${ANC}?since=${GRAIN.index}`);
      playPause().click();
      late.flush({ ...GRAIN, index: GRAIN.index + 1 });
      fixture.detectChanges();
      vi.advanceTimersByTime(5000);

      http.expectNone((req) => req.url.startsWith(`/api/anc/${ANC}`));
      expect(fixture.nativeElement.querySelectorAll('.anc-gb').length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the read failure once a later poll succeeds', () => {
    vi.useFakeTimers();
    try {
      http
        .expectOne(`/api/anc/${ANC}`)
        .flush({ error: 'flow gone' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(text()).toContain('grain read failed: flow gone');

      vi.advanceTimersByTime(100);
      flushGrain();
      expect(text()).not.toContain('grain read failed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the read failure once a later poll succeeds', () => {
    vi.useFakeTimers();
    try {
      http
        .expectOne(`/api/anc/${ANC}`)
        .flush({ error: 'flow gone' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(text()).toContain('grain read failed: flow gone');

      vi.advanceTimersByTime(100);
      flushGrain();
      expect(text()).not.toContain('grain read failed');
    } finally {
      vi.useRealTimers();
    }
  });
});

/**
 * The column is one card per flow. A second Preview on a flow already open would
 * resolve to the same mediamtx path, and closing either card would release it
 * under the other.
 */
describe('PreviewController', () => {
  let controller: PreviewController;

  const request = (id: string) => ({ id, label: id, format: 'video' as const, channels: 0 });

  beforeEach(() => {
    TestBed.configureTestingModule({});
    controller = TestBed.inject(PreviewController);
  });

  it('keeps the order previews were opened in', () => {
    controller.open(request('a'));
    controller.open(request('b'));
    expect(controller.requests().map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('ignores a second open of the same flow', () => {
    controller.open(request('a'));
    controller.open(request('a'));
    expect(controller.requests()).toHaveLength(1);
  });

  it('closes one preview without touching the rest', () => {
    controller.open(request('a'));
    controller.open(request('b'));
    controller.close('a');
    expect(controller.requests().map((r) => r.id)).toEqual(['b']);
  });
});

/**
 * The element's own fullscreen takes the whole screen, which hides every other
 * window the operator is watching beside the browser. Full window covers only
 * the browser window, and only by restyling the card: the <video> must stay the
 * one the player is attached to.
 */
describe('FlowPreview full window', () => {
  let fixture: ComponentFixture<FlowPreview>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FlowPreview],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.match(() => true).forEach((req) => req.flush({}));
    http.verify();
  });

  function open(format: 'video' | 'audio' | 'data'): void {
    fixture = TestBed.createComponent(FlowPreview);
    fixture.componentRef.setInput('request', { id: FLOW, label: 'cam-1', format, channels: 2 });
    fixture.detectChanges();
  }

  const card = (): HTMLElement => fixture.nativeElement.querySelector('.pv-card');
  const toggle = (): HTMLButtonElement | null => fixture.nativeElement.querySelector('.pv-full');
  const video = (): HTMLVideoElement => fixture.nativeElement.querySelector('video');

  it('fills the window and comes back without replacing the video', () => {
    open('video');
    const before = video();
    toggle()!.click();
    fixture.detectChanges();
    expect(card().classList).toContain('full');
    expect(video()).toBe(before);

    toggle()!.click();
    fixture.detectChanges();
    expect(card().classList).not.toContain('full');
    expect(video()).toBe(before);
  });

  it('leaves full window on Escape', () => {
    open('video');
    toggle()!.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(card().classList).not.toContain('full');
  });

  it('offers no full window where there is no picture', () => {
    open('audio');
    expect(toggle()).toBeNull();
    fixture.destroy();
    http.match(() => true).forEach((req) => req.flush({}));
    open('data');
    expect(toggle()).toBeNull();
  });
});
