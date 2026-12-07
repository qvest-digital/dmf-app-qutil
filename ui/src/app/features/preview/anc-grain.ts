import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { AncGrain } from '../../core/api/models';
import { decodeAnc } from '../../shared/anc-decode';
import { decodeAtc } from '../../shared/atc-timecode';
import { readFlag, writeFlag } from '../../shared/stored-flag';

const ASCII_KEY = 'qutil.anc.ascii';
const ALL_BYTES_KEY = 'qutil.anc.allBytes';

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
 * appear, not a capture.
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
        @if (g.elements?.length) {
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
        @for (packet of packets(); track $index) {
          @let element = packet.element;
          <div class="anc-pkt" [class.all]="allBytes()">
            <div class="anc-pkt-head">
              <span class="anc-did">{{ hexOf(element.did) }}/{{ hexOf(element.sdid) }}</span>
              <span class="anc-desc">{{ element.description }}</span>
            </div>
            <div class="anc-pkt-meta">
              line {{ element.line }} · DC {{ element.dataCount }}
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
        } @empty {
          <div class="anc-note">no ANC packets in this grain</div>
        }
      }
    } @else {
      <div class="anc-note">waiting for a grain…</div>
    }
  `,
})
export class AncGrainView {
  readonly grain = input<AncGrain | null>(null);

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

  /** Each packet with its decoded payload, where its DID/SDID has a decoder. */
  protected readonly packets = computed(() =>
    (this.grain()?.elements ?? []).map((element) => ({ element, decoded: decodeAnc(element) })),
  );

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

  protected text(words: number[]): string {
    return asciiOf(words);
  }
}
