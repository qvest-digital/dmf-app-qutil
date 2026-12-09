import { afterEach, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AncCaptions, AncElement, AncGrain } from '../../core/api/models';
import {
  AncGrainView,
  GRAIN_MAX,
  PAST_FADE_MS,
  PAST_HOLD_MS,
  PAST_TICK_MS,
  asciiOf,
} from './anc-grain';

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

  it('shows the characters only while ascii is on', () => {
    const fixture = TestBed.createComponent(AncGrainView);
    fixture.componentRef.setInput('grain', grain);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.anc-ascii')).toBeNull();
    fixture.componentRef.setInput('ascii', true);
    fixture.detectChanges();
    expect(el.querySelector('.anc-ascii')!.textContent).toBe(asciiOf(words));
    fixture.componentRef.setInput('ascii', false);
    fixture.detectChanges();
    expect(el.querySelector('.anc-ascii')).toBeNull();
  });

  it('wraps a packet only while all bytes are asked for', () => {
    const fixture = TestBed.createComponent(AncGrainView);
    fixture.componentRef.setInput('grain', grain);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.anc-pkt')!.classList.contains('all')).toBe(false);
    fixture.componentRef.setInput('allBytes', true);
    fixture.detectChanges();
    expect(el.querySelector('.anc-pkt')!.classList.contains('all')).toBe(true);
  });
});

/**
 * A flow with packets in every grain needs each packet read against its grain,
 * so the card keeps one block per polled grain with all its packets, newest
 * first, and lets a block fade out once it has not been refreshed for a while.
 */
describe('AncGrainView grain blocks', () => {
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

  /** Shows every grain held, as most of what is tested here is about the list. */
  function mount(first: AncGrain) {
    const fixture = TestBed.createComponent(AncGrainView);
    fixture.componentRef.setInput('allGrains', true);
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
      allGrains(on: boolean) {
        fixture.componentRef.setInput('allGrains', on);
        fixture.detectChanges();
      },
      pause(on: boolean) {
        fixture.componentRef.setInput('paused', on);
        fixture.detectChanges();
      },
      blocks: () => Array.from(el.querySelectorAll('.anc-gb')),
    };
  }

  it('lists the packets under the grain they came in, newest grain first', () => {
    const v = mount(grainOf(1, atc(1), other(0x10)));
    v.show(grainOf(2, atc(2)));
    v.show(grainOf(3, atc(3), other(0x30), other(0x31)));

    expect(texts(v.el, '.anc-gb-head')).toEqual([
      'grain 3 00:00:00:03 3 packets 0.0 s ago',
      'grain 2 00:00:00:02 1 packets 0.0 s ago',
      'grain 1 00:00:00:01 2 packets 0.0 s ago',
    ]);
    expect(texts(v.blocks()[0] as HTMLElement, '.anc-udw')).toEqual([
      '0x30 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00 0x00',
      '0x30 0x02',
      '0x31 0x02',
    ]);
  });

  it('replaces the newest grain in place, with no slide in and no fade out', () => {
    const v = mount(grainOf(1, atc(1)));
    v.allGrains(false);
    const block = v.blocks()[0];
    expect(block.classList.contains('still')).toBe(true);

    v.show(grainOf(2, atc(2)));
    expect(v.blocks()[0]).toBe(block);
    expect(block.querySelector('.anc-gb-head .anc-v')!.textContent).toBe('2');

    v.wait(PAST_HOLD_MS);
    expect(v.blocks()[0]?.classList.contains('fading') ?? false).toBe(false);
    v.allGrains(true);
    expect(v.blocks()[0].classList.contains('still')).toBe(false);
  });

  it('shows only the newest grain unless asked for all, with every packet of it', () => {
    const v = mount(grainOf(1, atc(1)));
    v.allGrains(false);
    v.show(grainOf(2, atc(2), other(0x10), other(0x11)));

    expect(v.blocks().length).toBe(1);
    expect(v.blocks()[0].querySelector('.anc-gb-head .anc-v')!.textContent).toBe('2');
    expect(v.blocks()[0].querySelectorAll('.anc-pkt').length).toBe(3);

    v.allGrains(true);
    expect(v.blocks().length).toBe(2);
    v.allGrains(false);
    expect(v.blocks().length).toBe(1);
  });

  it('shows the same packet bytes once per grain instead of merging them', () => {
    const v = mount(grainOf(1, other(0x10)));
    v.show(grainOf(2, other(0x10)));

    expect(v.blocks().length).toBe(2);
  });

  it('states how long ago a grain was polled', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(2000);
    v.show(grainOf(2, atc(2)));

    expect(v.blocks().map((b) => b.querySelector('.anc-seen')!.textContent)).toEqual([
      '0.0 s ago',
      '2.0 s ago',
    ]);
  });

  it('states the age in seconds with one decimal', () => {
    const v = mount(grainOf(1, atc(1)));
    const age = () => v.el.querySelector('.anc-seen')!.textContent;

    v.wait(300);
    expect(age()).toBe('0.3 s ago');
    v.wait(600);
    expect(age()).toBe('0.9 s ago');
    v.wait(PAST_TICK_MS);
    expect(age()).toBe('1.0 s ago');
  });

  it('fades a block after five seconds and then removes it', () => {
    const v = mount(grainOf(1, atc(1)));

    v.wait(PAST_HOLD_MS - 500);
    expect(v.blocks()[0].classList.contains('fading')).toBe(false);
    v.wait(500);
    expect(v.blocks()[0].classList.contains('fading')).toBe(true);
    v.wait(PAST_FADE_MS + PAST_TICK_MS);
    expect(v.blocks().length).toBe(0);
  });

  const topTimecode = (el: HTMLElement) => el.querySelector('.anc-tc-v')?.textContent;

  it('steps the top timecode through the grains of one response', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(90);
    const list = [grainOf(2, atc(2)), grainOf(3, atc(3)), grainOf(4, atc(4))];
    v.show({ ...list[2], grains: list });

    expect(topTimecode(v.el)).toBe('00:00:00:02');
    v.wait(30);
    expect(topTimecode(v.el)).toBe('00:00:00:03');
    v.wait(30);
    expect(topTimecode(v.el)).toBe('00:00:00:04');
  });

  it('spreads a batch over the last poll interval, not over a stall before it', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(1000);
    v.show({ ...grainOf(1, atc(1)), grains: [] });
    v.wait(100);
    const list = [grainOf(2, atc(2)), grainOf(3, atc(3)), grainOf(4, atc(4))];
    v.show({ ...list[2], grains: list });

    expect(topTimecode(v.el)).toBe('00:00:00:02');
    v.wait(40);
    expect(topTimecode(v.el)).toBe('00:00:00:03');
    v.wait(40);
    expect(topTimecode(v.el)).toBe('00:00:00:04');
  });

  it('shows the timecode of a lone grain at once', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(100);
    v.show(grainOf(5, atc(5)));
    expect(topTimecode(v.el)).toBe('00:00:00:05');
  });

  it('lets a newer response take over a run that has not finished', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(90);
    const first = [grainOf(2, atc(2)), grainOf(3, atc(3)), grainOf(4, atc(4))];
    v.show({ ...first[2], grains: first });
    v.wait(30);
    const second = [grainOf(5, atc(5)), grainOf(6, atc(6))];
    v.show({ ...second[1], grains: second });

    expect(topTimecode(v.el)).toBe('00:00:00:05');
    v.wait(200);
    expect(topTimecode(v.el)).toBe('00:00:00:06');
  });

  it('holds the top timecode while paused', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(90);
    const list = [grainOf(2, atc(2)), grainOf(3, atc(3)), grainOf(4, atc(4))];
    v.show({ ...list[2], grains: list });
    v.pause(true);
    v.wait(1000);

    expect(topTimecode(v.el)).toBe('00:00:00:02');
  });

  it('holds its blocks, their age and their opacity while paused', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(3000);
    v.pause(true);
    v.wait(PAST_HOLD_MS * 4);

    expect(v.blocks().length).toBe(1);
    expect(v.blocks()[0].classList.contains('fading')).toBe(false);
    expect(v.blocks()[0].querySelector('.anc-seen')!.textContent).toBe('3.0 s ago');
  });

  it('carries on with the time it had left once resumed', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(3000);
    v.pause(true);
    v.wait(60000);
    v.pause(false);

    v.wait(1900);
    expect(v.blocks().length).toBe(1);
    expect(v.blocks()[0].classList.contains('fading')).toBe(false);
    v.wait(200);
    expect(v.blocks()[0].classList.contains('fading')).toBe(true);
    v.wait(PAST_FADE_MS + PAST_TICK_MS);
    expect(v.blocks().length).toBe(0);
  });

  it('fades a block again from the start when it was paused while fading', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(PAST_HOLD_MS + 200);
    expect(v.blocks()[0].classList.contains('fading')).toBe(true);
    v.pause(true);
    expect(v.blocks()[0].classList.contains('fading')).toBe(false);
    v.wait(10000);
    v.pause(false);

    expect(v.blocks()[0].classList.contains('fading')).toBe(true);
    v.wait(PAST_FADE_MS - PAST_TICK_MS);
    expect(v.blocks().length).toBe(1);
    v.wait(2 * PAST_TICK_MS);
    expect(v.blocks().length).toBe(0);
  });

  it('does not refresh a block when the poll lands on the same grain again', () => {
    const v = mount(grainOf(1, atc(1)));
    v.wait(PAST_HOLD_MS);
    v.show(grainOf(1, atc(1)));
    v.wait(PAST_FADE_MS + PAST_TICK_MS);

    expect(v.blocks().length).toBe(0);
  });

  it('does not call a grain empty that carries packets once its block has expired', () => {
    const v = mount(grainOf(1, other(0x10)));

    v.wait(PAST_HOLD_MS + PAST_FADE_MS + PAST_TICK_MS);
    expect(v.blocks().length).toBe(0);
    expect(texts(v.el, '.anc-note').filter((t) => t.startsWith('no ANC'))).toEqual([]);
  });

  it('says a grain has no packets only while no earlier block is on screen', () => {
    const empty: AncGrain = { flow: 'f', index: 2, ancCount: 0, declaredCount: 0, elements: [] };
    const v = mount(grainOf(1, other(0x10)));
    const note = () => texts(v.el, '.anc-note').filter((t) => t.startsWith('no ANC'));

    v.show(empty);
    expect(v.blocks().length).toBe(1);
    expect(note()).toEqual([]);

    v.wait(PAST_HOLD_MS + PAST_FADE_MS + PAST_TICK_MS);
    expect(v.blocks().length).toBe(0);
    expect(note()).toEqual(['no ANC packets in this grain']);
    expect(v.el.querySelector('.anc-head .anc-note')).not.toBeNull();
  });

  it('leaves the packet count to the blocks, not the latest grain', () => {
    const v = mount(grainOf(1, atc(1), other(0x10)));

    expect(v.el.querySelector('.anc-head')!.textContent).not.toContain('packets');
    expect(v.el.querySelector('.anc-gb-head')!.textContent).toContain('2 packets');
  });

  it('files every grain a cursor response lists, newest first', () => {
    const v = mount(grainOf(1, atc(1)));
    const list = [grainOf(2, atc(2)), grainOf(3, atc(3), other(1)), grainOf(4, atc(4))];
    v.show({ ...grainOf(4, atc(4)), grains: list, gap: false });

    const grains = v.blocks().map((b) => b.querySelector('.anc-gb-head .anc-v')!.textContent);
    expect(grains).toEqual(['4', '3', '2', '1']);
  });

  it('files nothing when the cursor lists no grain and the newest was seen', () => {
    const v = mount(grainOf(7, atc(7)));
    v.show({ ...grainOf(7, atc(7)), grains: [], gap: false });
    expect(v.blocks().length).toBe(1);
  });

  it('takes the newest grain of a flow that restarted at a lower index', () => {
    const v = mount(grainOf(900, atc(1)));
    v.show({ ...grainOf(3, atc(3)), grains: [], gap: false });
    expect(v.blocks().map((b) => b.querySelector('.anc-gb-head .anc-v')!.textContent)).toEqual([
      '3',
      '900',
    ]);
  });

  it('builds no more than GRAIN_MAX blocks out of one long list', () => {
    const v = mount(grainOf(0, atc(0)));
    const list = Array.from({ length: GRAIN_MAX * 4 }, (_, i) => grainOf(i + 1, atc(i + 1)));
    v.show({ ...list[list.length - 1], grains: list, gap: true });

    const grains = v
      .blocks()
      .map((b) => Number(b.querySelector('.anc-gb-head .anc-v')!.textContent));
    expect(grains.length).toBe(GRAIN_MAX);
    expect(grains[0]).toBe(GRAIN_MAX * 4);
    expect(grains[GRAIN_MAX - 1]).toBe(GRAIN_MAX * 3 + 1);
  });

  it('keeps no more than the newest GRAIN_MAX grains', () => {
    const v = mount(grainOf(0, atc(0)));
    for (let i = 1; i <= GRAIN_MAX + 5; i++) v.show(grainOf(i, atc(i)));

    const grains = v.blocks().map((b) => b.querySelector('.anc-gb-head .anc-v')!.textContent);
    expect(grains.length).toBe(GRAIN_MAX);
    expect(grains[0]).toBe(`${GRAIN_MAX + 5}`);
  });
});

describe('asciiOf', () => {
  it('keeps printable ASCII and dots out the rest', () => {
    expect(asciiOf([0x48, 0x69, 0x00, 0x1f, 0x20, 0x7e, 0x7f, 0xff])).toBe('Hi.. ~..');
  });
});
