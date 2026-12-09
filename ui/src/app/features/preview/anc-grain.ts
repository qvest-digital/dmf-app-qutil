import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { AncElement, AncGrain, AncGrainEntry } from '../../core/api/models';
import { AncDecoded, decodeAnc } from '../../shared/anc-decode';
import { AtcTimecode, decodeAtc } from '../../shared/atc-timecode';

/** How long a grain stays fully visible after it was last polled. */
export const PAST_HOLD_MS = 5000;
/** How long it then takes to fade out; the CSS transition on .anc-pkt.fading matches. */
export const PAST_FADE_MS = 250;
/** A flow with packets in every grain must not grow the card without end. */
export const GRAIN_MAX = 100;
/**
 * The timecode at the top steps through the grains of one response over the time
 * the previous response took to arrive, so it counts frame by frame instead of
 * jumping by however many came in. The first response has no interval to go by.
 */
const PLAYOUT_FALLBACK_MS = 100;
const PLAYOUT_MIN_MS = 20;
const PLAYOUT_MAX_MS = 500;
const PLAYOUT_GRAINS = 50;
/** How often ages and fades are re-evaluated; finer than the 250 ms fade. */
export const PAST_TICK_MS = 100;

interface GrainBlock {
  key: number;
  index: number | undefined;
  seenAt: number;
  /** The grain's own timecode, so a block says when its packets were sent. */
  timecode: string | null;
  packets: { element: AncElement; decoded: AncDecoded | null }[];
}

/** A decoded timecode is only trustworthy if the words were read in step. */
function decodable(element: { parityOk?: boolean }): boolean {
  return element.parityOk !== false;
}

/**
 * The words as text: printable ASCII as itself, everything else as a dot. Each
 * word is the low 8 bits of a 10 bit word, so this reads what a sender put there
 * as characters whether or not the packet is meant to be text.
 */
export function asciiOf(words: number[]): string {
  return words.map((w) => (w >= 0x20 && w <= 0x7e ? String.fromCharCode(w) : '.')).join('');
}

function hex(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(2, '0')}`;
}

/**
 * The latest ANC grain of a data flow: what the grain is, and one block per
 * RFC-8331 packet in it.
 *
 * ANC has no transport to a browser and nothing to play, so a data preview shows
 * the decoded packets instead. It refreshes on a poll, which means what is on
 * screen is the grain that was current when the poll landed rather than every
 * grain that passed -- enough to read a timecode counting up or to see captions
 * appear, not a capture. A packet other than timecode is usually in one grain
 * and gone by the next poll, so it stays on the card for a while after it was
 * last seen.
 */
@Component({
  selector: 'mv-anc-grain',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (grain(); as g) {
      @if (g.error) {
        <div class="anc-error">{{ g.error }}</div>
      } @else {
        <!-- A timecode is the one ANC payload worth reading as a value rather than
             as bytes, so it gets the top of the card and the bytes stay below. -->
        @if (timecode(); as tc) {
          <div class="anc-tc">
            <span class="anc-tc-v">{{ tc.text }}</span>
            <span class="anc-tc-k">ST 12-2 timecode</span>
            @if (tc.dropFrame) {
              <span class="anc-flag">drop frame</span>
            }
            @if (tc.colorFrame) {
              <span class="anc-flag">colour frame</span>
            }
          </div>
        }
        <!-- Captions read as text like a screen shows them; the packets that
             carry them stay below with the rest. -->
        @for (screen of screens(); track screen.key) {
          <div class="anc-cc">
            <div class="anc-cc-head">
              <span class="anc-tc-k">{{ screen.label }}</span>
              @if (screen.language) {
                <span class="anc-tc-k">{{ screen.language }}</span>
              }
            </div>
            <div class="anc-cc-screen">
              @for (row of screen.rows; track $index) {
                <div class="anc-cc-row">{{ row }}</div>
              } @empty {
                <div class="anc-cc-blank">no caption on screen</div>
              }
            </div>
          </div>
        }
        @if (captionFaults(); as faults) {
          <div class="anc-note">{{ faults }}</div>
        }
        <div class="anc-head">
          <span class="anc-k">grain</span>
          <span class="anc-v">{{ g.index }}</span>
          <span class="anc-k">RFC-8331</span>
          <span class="anc-v">{{ g.rfc8331Length }} B</span>
          <span class="anc-k">slices</span>
          <span class="anc-v">{{ g.validSlices }}/{{ g.totalSlices }}</span>
          <!-- Only while no block is held: next to one, the empty latest grain
               read as a contradiction. Each block states its own packet count.
               A latest grain that has packets is no empty one when its block
               has expired. -->
          @if (!blocks().length && !g.elements?.length) {
            <span class="anc-note">no ANC packets in this grain</span>
          }
          <!-- The senders here declare ANC_Count 0 and still send packets, so the
               count being wrong is the normal case rather than a fault. -->
          @if (countMismatch()) {
            <span class="anc-note">header declares ANC_Count {{ g.declaredCount }}</span>
          }
        </div>
        <!-- One block per polled grain with every packet it carried, newest
             first, so a packet is read against the grain it came in. A block
             stays for a while and then fades out. -->
        <div class="anc-gbs">
          @for (block of blocks(); track block.slot) {
            <div class="anc-gb" [class.fading]="block.fading" [class.still]="!allGrains()">
              <div class="anc-gb-head">
                <span class="anc-k">grain</span>
                <span class="anc-v">{{ block.index ?? '-' }}</span>
                @if (block.timecode) {
                  <span class="anc-v">{{ block.timecode }}</span>
                }
                <span class="anc-k">{{ block.packets.length }} packets</span>
                <span class="anc-seen">{{ ago(block.seenAt) }}</span>
              </div>
              @for (packet of block.packets; track $index) {
                @let element = packet.element;
                <div class="anc-pkt" [class.all]="allBytes()">
                  <div class="anc-pkt-head">
                    <span class="anc-did">{{ hexOf(element.did) }}/{{ hexOf(element.sdid) }}</span>
                    <span class="anc-desc">{{ element.description }}</span>
                  </div>
                  <div class="anc-pkt-meta">
                    <span>Line {{ element.line }}</span>
                    <span class="anc-sep">&middot;</span>
                    <span>Data Count Header {{ element.dataCount }}</span>
                    <span class="anc-sep">&middot;</span>
                    <span>{{ element.udw.length }} Bytes</span>
                    @if (element.parityOk === false) {
                      <span class="anc-flag">parity mismatch</span>
                    }
                  </div>
                  @if (packet.decoded; as d) {
                    <div class="anc-dec">
                      <span class="anc-tc-k">{{ d.title }}</span>
                      @for (f of d.fields; track $index) {
                        <div class="anc-dec-row">
                          <span class="anc-k">{{ f.key }}</span>
                          <span class="anc-v">{{ f.value }}</span>
                        </div>
                      }
                    </div>
                  }
                  <div class="anc-udw">
                    @for (word of element.udw; track $index) {
                      <span class="anc-w">{{ hexOf(word) + ' ' }}</span>
                    }
                  </div>
                  @if (ascii()) {
                    <div class="anc-ascii">{{ text(element.udw) }}</div>
                  }
                </div>
              }
            </div>
          }
        </div>
      }
    } @else {
      <div class="anc-note">waiting for a grain…</div>
    }
  `,
})
export class AncGrainView {
  readonly grain = input<AncGrain | null>(null);
  /** Show each packet's words as characters under the hex. */
  readonly ascii = input(false);
  /**
   * Wrap the words over as many lines as they need. Off, each packet takes one
   * line and cuts the rest off where the card ends, so the card keeps one
   * height whatever the payload and the window width.
   */
  readonly allBytes = input(false);
  /**
   * Every grain held instead of the newest one. One grain is what a card is
   * mostly looked at for, and a list of them keeps moving.
   */
  readonly allGrains = input(false);
  /** Stops new blocks and the clock that ages and drops them. */
  readonly paused = input(false);

  /** Polled grains with packets, most recent first. */
  protected readonly past = signal<GrainBlock[]>([]);
  private readonly now = signal(Date.now());
  private lastIndex: number | undefined;
  private seq = 0;
  private pausedAt: number | undefined;
  private lastBatchAt: number | undefined;
  private playTimers: ReturnType<typeof setTimeout>[] = [];
  private readonly shown = signal<AtcTimecode | null>(null);

  constructor() {
    effect(() => {
      const g = this.grain();
      untracked(() => this.remember(g));
    });
    effect(() => {
      const paused = this.paused();
      untracked(() => this.pause(paused));
    });
    const tick = setInterval(() => {
      if (this.paused() || !this.past().length) return;
      const now = Date.now();
      this.now.set(now);
      const keep = this.past().filter((p) => now - p.seenAt < PAST_HOLD_MS + PAST_FADE_MS);
      if (keep.length !== this.past().length) this.past.set(keep);
    }, PAST_TICK_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick);
      this.stopPlay();
    });
  }

  /**
   * A pause freezes the blocks' ages: on resume they are moved forward by the
   * time spent paused, so what was held for 3 s is still held for 2 s more. A
   * block that was fading is shown whole while paused, so on resume it starts
   * its fade again from the beginning.
   */
  private pause(paused: boolean): void {
    if (paused) {
      this.pausedAt = Date.now();
      this.lastBatchAt = undefined;
      this.stopPlay();
      return;
    }
    if (this.pausedAt === undefined) return;
    const now = Date.now();
    const idle = now - this.pausedAt;
    const pausedAt = this.pausedAt;
    this.pausedAt = undefined;
    this.past.set(
      this.past().map((b) => ({
        ...b,
        seenAt: pausedAt - b.seenAt >= PAST_HOLD_MS ? now - PAST_HOLD_MS : b.seenAt + idle,
      })),
    );
    this.now.set(now);
  }

  /**
   * Files the grain under past with all its packets. A poll that lands on the
   * grain already seen adds nothing, or a stalled flow would keep its last grain
   * on screen.
   */
  private remember(g: AncGrain | null): void {
    if (!g) return;
    // A reader with the cursor lists every grain since the last poll, which is
    // empty when none came; one without it, or a flow that restarted at a lower
    // index, answers with the newest grain alone.
    const entries = g.grains?.length ? g.grains : [g];
    const unseen = entries.filter((e) => e.index === undefined || e.index !== this.lastIndex);
    const fresh = unseen.filter((e) => e.elements?.length).slice(-GRAIN_MAX);
    const newest = entries[entries.length - 1];
    if (newest.index !== undefined) this.lastIndex = newest.index;
    this.playTimecodes(unseen);
    if (!fresh.length) return;
    const now = Date.now();
    const blocks = fresh.map((e): GrainBlock => ({
      key: this.seq++,
      index: e.index,
      seenAt: now,
      timecode: this.timecodeOf(e),
      packets: (e.elements ?? []).map((element) => ({ element, decoded: decodeAnc(element) })),
    }));
    this.now.set(now);
    this.past.set([...blocks.reverse(), ...this.past()].slice(0, GRAIN_MAX));
  }

  private timecodeOf(g: AncGrainEntry): string | null {
    return this.atcOf(g)?.text ?? null;
  }

  /** The first timecode in the grain; senders repeat it per line rather than vary it. */
  private atcOf(g: AncGrainEntry): AtcTimecode | null {
    for (const element of g.elements ?? []) {
      if (!decodable(element)) continue;
      const tc = decodeAtc(element);
      if (tc) return tc;
    }
    return null;
  }

  /**
   * Shows the first grain's timecode at once and the rest spread over the time
   * since the previous batch, so a batch of three reads as three frames in a
   * row. A batch that arrives while one is still playing replaces it.
   */
  private playTimecodes(grains: AncGrainEntry[]): void {
    // Every response counts for the interval, an empty one too, so a stall
    // between two batches is not mistaken for a slow poll.
    const now = Date.now();
    const previous = this.lastBatchAt;
    this.lastBatchAt = now;
    if (!grains.length) return;
    this.stopPlay();
    const items = grains.slice(-PLAYOUT_GRAINS).map((e) => this.atcOf(e));
    const span =
      previous === undefined
        ? PLAYOUT_FALLBACK_MS
        : Math.min(Math.max(now - previous, PLAYOUT_MIN_MS), PLAYOUT_MAX_MS);
    const step = span / items.length;
    items.forEach((tc, i) => {
      if (i === 0) {
        this.shown.set(tc);
        return;
      }
      this.playTimers.push(setTimeout(() => this.shown.set(tc), i * step));
    });
  }

  private stopPlay(): void {
    for (const timer of this.playTimers) clearTimeout(timer);
    this.playTimers = [];
  }

  protected readonly blocks = computed(() => {
    const now = this.now();
    const paused = this.paused();
    // One grain shown is one block whose text is replaced by the next grain's,
    // so a flow of the same packets reads as numbers changing in place: no
    // slide in, no fade out, and the same element rather than a new one each time.
    const all = this.allGrains();
    const held = all ? this.past() : this.past().slice(0, 1);
    return held.map((b) => ({
      ...b,
      slot: all ? b.key : 0,
      fading: all && !paused && now - b.seenAt >= PAST_HOLD_MS,
    }));
  });

  /** The timecode at the top: the one played out last, see playTimecodes. */
  protected readonly timecode = this.shown.asReadonly();

  /** CEA-708 services first: a sender writing both carries the same text twice. */
  protected readonly screens = computed(() => {
    const c = this.grain()?.captions;
    if (!c) return [];
    return [
      ...(c.cea708 ?? []).map((s) => ({
        key: `708-${s.service}`,
        label: `CEA-708 service ${s.service}`,
        language: s.language,
        rows: s.rows,
      })),
      ...(c.cea608 ?? []).map((s) => ({
        key: `608-${s.channel}`,
        label: `CEA-608 ${s.channel}`,
        language: s.language,
        rows: s.rows,
      })),
    ];
  });

  /** Only the counters that say the text may be wrong, and only when they do. */
  protected readonly captionFaults = computed(() => {
    const c = this.grain()?.captions;
    if (!c) return '';
    const faults: [number, string][] = [
      [c.badCdps, 'bad CDPs'],
      [c.parityErrors, 'parity errors'],
      [c.droppedPackets, 'dropped 708 packets'],
      [c.resets, 'screen resets'],
    ];
    return faults
      .filter(([n]) => n > 0)
      .map(([n, what]) => `${n} ${what}`)
      .join(', ');
  });

  protected readonly countMismatch = computed(() => {
    const g = this.grain();
    if (!g) return false;
    return (g.declaredCount ?? 0) !== (g.ancCount ?? 0);
  });

  protected hexOf(value: number): string {
    return hex(value);
  }

  protected ago(seenAt: number): string {
    const tenths = Math.max(0, Math.floor((this.now() - seenAt) / 100));
    return `${(tenths / 10).toFixed(1)} s ago`;
  }

  protected text(words: number[]): string {
    return asciiOf(words);
  }
}
