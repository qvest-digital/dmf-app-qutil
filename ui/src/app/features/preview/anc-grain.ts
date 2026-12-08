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
import { AncElement, AncGrain } from '../../core/api/models';
import { AncDecoded, decodeAnc } from '../../shared/anc-decode';
import { decodeAtc, isAtc } from '../../shared/atc-timecode';
import { readFlag, writeFlag } from '../../shared/stored-flag';

const ASCII_KEY = 'qutil.anc.ascii';
const ALL_BYTES_KEY = 'qutil.anc.allBytes';

/** How long a packet that is no longer in the grain stays fully visible. */
export const PAST_HOLD_MS = 5000;
/** How long it then takes to fade out; the CSS transition on .anc-pkt.fading matches. */
export const PAST_FADE_MS = 3000;
/** A flow with a different packet in every grain must not grow the card without end. */
export const PAST_MAX = 32;
const PAST_TICK_MS = 500;

interface PastPacket {
  key: string;
  element: AncElement;
  decoded: AncDecoded | null;
  seenAt: number;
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
          <span class="anc-k">packets</span>
          <span class="anc-v">{{ g.ancCount ?? 0 }}</span>
          <span class="anc-k">slices</span>
          <span class="anc-v">{{ g.validSlices }}/{{ g.totalSlices }}</span>
        </div>
        <!-- The senders here declare ANC_Count 0 and still send packets, so the
             count being wrong is the normal case rather than a fault. -->
        @if (countMismatch()) {
          <div class="anc-note">header declares ANC_Count {{ g.declaredCount }}</div>
        }
        @if (g.elements?.length || past().length) {
          <div class="anc-tools">
            <button
              type="button"
              class="anc-toggle"
              [class.on]="ascii()"
              [attr.aria-pressed]="ascii()"
              (click)="setAscii(!ascii())"
            >
              ASCII
            </button>
            <button
              type="button"
              class="anc-toggle"
              [class.on]="allBytes()"
              [attr.aria-pressed]="allBytes()"
              (click)="setAllBytes(!allBytes())"
            >
              ALL BYTES
            </button>
          </div>
        }
        @if (!g.elements?.length) {
          <div class="anc-note">no ANC packets in this grain</div>
        }
        <!-- Timecode is in every grain and stays live; any other packet comes and
             goes between polls, so it is kept as seen and fades out once it has
             not come back for a while. -->
        @for (packet of rows(); track packet.key) {
          @let element = packet.element;
          <div
            class="anc-pkt"
            [class.all]="allBytes()"
            [class.past]="packet.seenAt !== null"
            [class.fading]="packet.fading"
          >
            <div class="anc-pkt-head">
              <span class="anc-did">{{ hexOf(element.did) }}/{{ hexOf(element.sdid) }}</span>
              <span class="anc-desc">{{ element.description }}</span>
              @if (packet.seenAt !== null) {
                <span class="anc-seen">{{ ago(packet.seenAt) }}</span>
              }
            </div>
            <div class="anc-pkt-meta">
              <span>Line {{ element.line }}</span>
              <span class="anc-sep">·</span>
              <span>Data Count Header {{ element.dataCount }}</span>
              <span class="anc-sep">·</span>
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
      }
    } @else {
      <div class="anc-note">waiting for a grain…</div>
    }
  `,
})
export class AncGrainView {
  readonly grain = input<AncGrain | null>(null);

  /** Non-timecode packets seen in earlier grains, most recent first. */
  protected readonly past = signal<PastPacket[]>([]);
  private readonly now = signal(Date.now());
  private lastIndex: number | undefined;

  constructor() {
    effect(() => {
      const g = this.grain();
      untracked(() => this.remember(g));
    });
    const tick = setInterval(() => {
      if (!this.past().length) return;
      const now = Date.now();
      this.now.set(now);
      const keep = this.past().filter((p) => now - p.seenAt < PAST_HOLD_MS + PAST_FADE_MS);
      if (keep.length !== this.past().length) this.past.set(keep);
    }, PAST_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  /**
   * Files the grain's non-timecode packets under past. The same packet again
   * refreshes its entry instead of adding one, so a repeating message shows
   * once. A poll that lands on the grain already seen refreshes nothing, or a
   * stalled flow would keep its last packets on screen.
   */
  private remember(g: AncGrain | null): void {
    if (!g?.elements?.length) return;
    if (g.index !== undefined && g.index === this.lastIndex) return;
    this.lastIndex = g.index;
    const now = Date.now();
    const fresh = new Map<string, PastPacket>();
    for (const element of g.elements) {
      if (isAtc(element)) continue;
      const key = `${element.did}/${element.sdid}/${element.udw.join(',')}`;
      fresh.set(key, { key, element, decoded: decodeAnc(element), seenAt: now });
    }
    if (!fresh.size) return;
    const older = this.past().filter((p) => !fresh.has(p.key));
    this.now.set(now);
    this.past.set([...fresh.values(), ...older].slice(0, PAST_MAX));
  }

  /** Show each packet's words as characters under the hex. */
  protected readonly ascii = signal(readFlag(ASCII_KEY));

  /**
   * Wrap the words over as many lines as they need. Off, each packet takes one
   * line and cuts the rest off where the card ends, so the card keeps one
   * height whatever the payload and the window width.
   */
  protected readonly allBytes = signal(readFlag(ALL_BYTES_KEY));

  protected setAscii(on: boolean): void {
    this.ascii.set(on);
    writeFlag(ASCII_KEY, on);
  }

  protected setAllBytes(on: boolean): void {
    this.allBytes.set(on);
    writeFlag(ALL_BYTES_KEY, on);
  }

  /**
   * The grain's timecode packets live, then the past packets, each with its
   * decoded payload where its DID/SDID has a decoder.
   */
  protected readonly rows = computed(() => {
    const now = this.now();
    const live = (this.grain()?.elements ?? [])
      .filter((element) => isAtc(element))
      .map((element, i) => ({
        key: `live-${i}`,
        element,
        decoded: decodeAnc(element),
        seenAt: null as number | null,
        fading: false,
      }));
    const past = this.past().map((p) => ({ ...p, fading: now - p.seenAt >= PAST_HOLD_MS }));
    return [...live, ...past];
  });

  /** The first timecode in the grain; senders repeat it per line rather than vary it. */
  protected readonly timecode = computed(() => {
    for (const element of this.grain()?.elements ?? []) {
      if (!decodable(element)) continue;
      const tc = decodeAtc(element);
      if (tc) return tc;
    }
    return null;
  });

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
    return `${Math.floor((this.now() - seenAt) / 1000)} s ago`;
  }

  protected text(words: number[]): string {
    return asciiOf(words);
  }
}
