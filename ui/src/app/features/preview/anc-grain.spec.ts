import { afterEach, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AncCaptions, AncElement, AncGrain } from '../../core/api/models';
import { AncGrainView, PAST_FADE_MS, PAST_HOLD_MS, PAST_MAX, asciiOf } from './anc-grain';

/**
 * The caption text of an ANC data flow.
 *
 * No single grain holds a caption, so the reader decodes it by following the
 * flow and hands over the screen as rows. The card shows those rows as text,
 * says when a decoder fault means they may be wrong, and keeps the packets
 * readable below for a flow that carries none.
 */

const clean: AncCaptions = {
  cdps: 305,
  badCdps: 0,
  parityErrors: 0,
  droppedPackets: 0,
  missedGrains: 0,
  resets: 0,
};

function render(grain: AncGrain): HTMLElement {
  const fixture = TestBed.createComponent(AncGrainView);
  fixture.componentRef.setInput('grain', grain);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function texts(el: HTMLElement, selector: string): string[] {
  return Array.from(el.querySelectorAll(selector)).map((n) =>
    Array.from(n.children.length ? n.children : [n])
      .map((c) => c.textContent!.trim())
      .join(' '),
  );
}

describe('AncGrainView captions', () => {
  it('shows each service and channel as its rows, 708 first', () => {
    const el = render({
      flow: 'f',
      captions: {
        ...clean,
        cea608: [
          { channel: 'CC1', language: 'ger', rows: ['Vorstandschef der', 'Deutschen Bank.'] },
        ],
        cea708: [{ service: 1, language: 'ger', rows: ['Deutschen Bank.'] }],
      },
    });

    expect(texts(el, '.anc-cc-head')).toEqual(['CEA-708 service 1 ger', 'CEA-608 CC1 ger']);
    expect(texts(el, '.anc-cc-row')).toEqual([
      'Deutschen Bank.',
      'Vorstandschef der',
      'Deutschen Bank.',
    ]);
    expect(el.querySelector('.anc-note')?.textContent).not.toContain('error');
  });

  it('keeps a cleared screen on the card instead of dropping it', () => {
    const el = render({ flow: 'f', captions: { ...clean, cea708: [{ service: 1, rows: [] }] } });

    expect(texts(el, '.anc-cc-head')).toEqual(['CEA-708 service 1']);
    expect(texts(el, '.anc-cc-blank')).toEqual(['no caption on screen']);
  });

  it('names the counters that make the text untrustworthy', () => {
    const el = render({
      flow: 'f',
      captions: { ...clean, parityErrors: 3, resets: 1, missedGrains: 7, cea608: [] },
    });

    expect(texts(el, '.anc-note')).toContain('3 parity errors, 1 screen resets');
  });

  it('shows no caption block for a flow that carried none', () => {
    const el = render({ flow: 'f', elements: [] });

    expect(el.querySelector('.anc-cc')).toBeNull();
    expect(texts(el, '.anc-note')).toEqual(['no ANC packets in this grain']);
  });
});

describe('AncGrainView packet bytes', () => {
  // Node ships its own localStorage global that does nothing useful without a file.
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const words = Array.from({ length: 40 }, (_, i) => 0x41 + (i % 26));
  const grain: AncGrain = {
    flow: 'f',
    ancCount: 1,
    declaredCount: 1,
    elements: [
      {
        line: 9,
        did: 0x62,
        sdid: 0x03,
        dataCount: 40,
        description: 'x',
        udw: words,
        parityOk: true,
      },
    ],
  };

  it('prints every word, not the first few', () => {
    const el = render(grain);
    const shown = texts(el, '.anc-udw .anc-w');

    expect(shown.length).toBe(40);
    expect(shown[39]).toBe('0x4E');
    expect(el.querySelector('.anc-udw')!.textContent).not.toContain('…');
  });

  it('states how many bytes the packet carries, from the words it holds', () => {
    const short: AncGrain = {
      ...grain,
      elements: [{ ...grain.elements![0], dataCount: 255, udw: words.slice(0, 7) }],
    };

    expect(render(grain).querySelector('.anc-pkt-meta')!.textContent).toContain('40 Bytes');
    expect(render(short).querySelector('.anc-pkt-meta')!.textContent).toContain('7 Bytes');
  });

  it('keeps a copy of the words separated by spaces', () => {
    expect(render(grain).querySelector('.anc-udw')!.textContent!.trim().split(' ').length).toBe(40);
  });

  it('shows the characters only once asked, and again hides them', () => {
    const fixture = TestBed.createComponent(AncGrainView);
    fixture.componentRef.setInput('grain', grain);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const toggle = el.querySelectorAll<HTMLButtonElement>('.anc-toggle')[0];

    expect(el.querySelector('.anc-ascii')).toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(el.querySelector('.anc-ascii')!.textContent).toBe(asciiOf(words));
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    toggle.click();
    fixture.detectChanges();
    expect(el.querySelector('.anc-ascii')).toBeNull();
  });

  it('keeps the ASCII choice for the next card', () => {
    const first = TestBed.createComponent(AncGrainView);
    first.componentRef.setInput('grain', grain);
    first.detectChanges();
    first.nativeElement.querySelector('.anc-toggle').click();

    const el = render(grain);
    expect(el.querySelector('.anc-ascii')).not.toBeNull();
  });

  it('wraps a packet only once all bytes are asked for, and remembers it', () => {
    const fixture = TestBed.createComponent(AncGrainView);
    fixture.componentRef.setInput('grain', grain);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const all = el.querySelectorAll<HTMLButtonElement>('.anc-toggle')[1];

    expect(all.textContent!.trim()).toBe('ALL BYTES');
    expect(el.querySelector('.anc-pkt')!.classList.contains('all')).toBe(false);
    all.click();
    fixture.detectChanges();
    expect(el.querySelector('.anc-pkt')!.classList.contains('all')).toBe(true);
    expect(render(grain).querySelector('.anc-pkt')!.classList.contains('all')).toBe(true);
  });

  it('offers no toggle for a grain without packets', () => {
    expect(
      render({ flow: 'f', ancCount: 0, elements: [] }).querySelector('.anc-toggle'),
    ).toBeNull();
  });
});

/**
 * Timecode is in every grain, so the latest one is what matters. Anything else
 * -- a SCTE-104 splice, a caption packet -- is usually in one grain and gone by
 * the next poll; it stays on the card for a while after it was last seen so an
 * operator gets to read it at all.
 */
describe('AncGrainView past packets', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function atc(frames: number): AncElement {
    const udw = Array<number>(16).fill(0);
    udw[0] = frames << 4;
    return { line: 9, did: 0x60, sdid: 0x60, dataCount: 16, description: 'ATC', udw };
  }

  function other(first: number): AncElement {
    return {
      line: 10,
      did: 0x41,
      sdid: 0x07,
      dataCount: 2,
      description: 'SCTE-104',
      udw: [first, 0x02],
    };
  }

  function grainOf(index: number, ...elements: AncElement[]): AncGrain {
    return { flow: 'f', index, ancCount: elements.length, declaredCount: 0, elements };
  }

  function mount(first: AncGrain) {
    const fixture = TestBed.createComponent(AncGrainView);
    fixture.componentRef.setInput('grain', first);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      show(g: AncGrain) {
        fixture.componentRef.setInput('grain', g);
        fixture.detectChanges();
      },
      wait(ms: number) {
        vi.advanceTimersByTime(ms);
        fixture.detectChanges();
      },
      descs: () => texts(el, '.anc-pkt .anc-desc'),
    };
  }

  it('replaces the timecode packet with each grain', () => {
    const v = mount(grainOf(1, atc(1)));
    v.show(grainOf(2, atc(2)));

    expect(v.descs()).toEqual(['ATC']);
    expect(v.el.querySelector('.anc-tc-v')!.textContent).toBe('00:00:00:02');
    expect(v.el.querySelector('.anc-pkt')!.classList.contains('past')).toBe(false);
    expect(v.el.querySelector('.anc-seen')).toBeNull();
  });

  it('keeps any other packet listed after a grain without it, with its age', () => {
    const v = mount(grainOf(1, atc(1), other(0x10)));
    v.wait(2000);
    v.show(grainOf(2, atc(2)));

    expect(v.descs()).toEqual(['ATC', 'SCTE-104']);
    const past = v.el.querySelectorAll('.anc-pkt')[1];
    expect(past.classList.contains('past')).toBe(true);
    expect(past.classList.contains('fading')).toBe(false);
    expect(past.querySelector('.anc-seen')!.textContent).toBe('2 s ago');
    expect(past.querySelector('.anc-udw')!.textContent!.trim()).toBe('0x10 0x02');
  });

  it('fades a past packet after five seconds and then removes it', () => {
    const v = mount(grainOf(1, other(0x10)));
    v.show(grainOf(2, atc(1)));

    v.wait(PAST_HOLD_MS - 500);
    expect(v.el.querySelector('.anc-pkt.past')!.classList.contains('fading')).toBe(false);
    v.wait(500);
    expect(v.el.querySelector('.anc-pkt.past')!.classList.contains('fading')).toBe(true);
    v.wait(PAST_FADE_MS);
    expect(v.el.querySelector('.anc-pkt.past')).toBeNull();
    expect(v.descs()).toEqual(['ATC']);
  });

  it('refreshes a repeated packet instead of listing it twice', () => {
    const v = mount(grainOf(1, other(0x10)));
    v.wait(PAST_HOLD_MS);
    v.show(grainOf(2, other(0x10)));

    expect(v.descs()).toEqual(['SCTE-104']);
    expect(v.el.querySelector('.anc-pkt.past')!.classList.contains('fading')).toBe(false);
    v.wait(PAST_HOLD_MS);
    expect(v.el.querySelector('.anc-pkt.past')).not.toBeNull();
  });

  it('does not refresh a packet when the poll lands on the same grain again', () => {
    const v = mount(grainOf(1, other(0x10)));
    v.wait(PAST_HOLD_MS);
    v.show(grainOf(1, other(0x10)));
    v.wait(PAST_FADE_MS);

    expect(v.el.querySelector('.anc-pkt.past')).toBeNull();
  });

  it('keeps no more than the newest PAST_MAX packets', () => {
    const v = mount(grainOf(0, other(0)));
    for (let i = 1; i <= PAST_MAX + 5; i++) v.show(grainOf(i, other(i)));

    const firsts = texts(v.el, '.anc-pkt.past .anc-udw').map((t) => t.split(' ')[0]);
    expect(firsts.length).toBe(PAST_MAX);
    expect(firsts[0]).toBe('0x25');
  });
});

describe('asciiOf', () => {
  it('keeps printable ASCII and dots out the rest', () => {
    expect(asciiOf([0x48, 0x69, 0x00, 0x1f, 0x20, 0x7e, 0x7f, 0xff])).toBe('Hi.. ~..');
  });
});
