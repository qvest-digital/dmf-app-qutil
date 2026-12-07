import { afterEach, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AncCaptions, AncGrain } from '../../core/api/models';
import { AncGrainView, asciiOf } from './anc-grain';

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

describe('asciiOf', () => {
  it('keeps printable ASCII and dots out the rest', () => {
    expect(asciiOf([0x48, 0x69, 0x00, 0x1f, 0x20, 0x7e, 0x7f, 0xff])).toBe('Hi.. ~..');
  });
});
