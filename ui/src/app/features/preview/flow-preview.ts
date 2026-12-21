import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MetricsApi } from '../../core/api/metrics-api';
import { AncCaptions, AncGrain, PreviewSession } from '../../core/api/models';
import { HlsHandle, hlsPlay } from '../../core/player/hls-player';
import { PlayerRegistry } from '../../core/player/player-registry';
import { WhepHandle, WhepStats, whep } from '../../core/player/whep';
import { copyText } from '../../shared/clipboard';
import { readFlag, writeFlag } from '../../shared/stored-flag';
import { VideoShell } from '../../shared/video-shell';
import { AncGrainView } from './anc-grain';
import { AudioMeters, PairStream, pairKey } from './audio-meters';
import { key, PreviewController, PreviewRequest } from './preview-controller';
import { tileFormat } from './tile-format';

/** A preview tolerates more rebuffering than a wall of tiles before it gives up. */
const HLS_RETRY_MS = 4000;
/**
 * How often a data preview asks for the current grain.
 *
 * A flow produces about thirty grains a second and the reader answers with
 * whichever is current, so every request lands on a different one and the rate
 * here is what decides whether a timecode counts or jumps. At half a second it
 * jumped over half the frames; at a tenth it reads as counting.
 *
 * Not the grain rate itself: matching it would be a request per frame per open
 * card, for a display that is already legible several frames apart. The poll is
 * a chain of timeouts rather than an interval, so a slow answer delays the next
 * request instead of stacking one behind it.
 */
const ANC_POLL_MS = 100;
/** Names this card as a holder of the path, so the aggregator can count holders. */
const OWNER = 'preview';
const ANC_ASCII_KEY = 'qutil.anc.ascii';
const ANC_ALL_BYTES_KEY = 'qutil.anc.allBytes';
const ANC_ALL_GRAINS_KEY = 'qutil.anc.allGrains';
const TILE_CC_KEY = 'qutil.tile.cc';
/** How long a copied flow id reads as copied. */
const COPIED_MS = 1500;
/**
 * How often an A/V tile asks for its ANC flow's captions. The reader follows
 * every grain itself and answers with the screen as it stands, so this only
 * decides how soon a new caption row appears, and a quarter second is inside
 * what reads as live for text.
 */
const CAPTION_POLL_MS = 250;
/** Pairs a card connects to at once for a wide flow: one path and one WHEP
 *  connection each, so this also caps how many run in parallel. */
const MAX_PARALLEL_CHANNELS = 12;
/**
 * First wait before a card that fell back to HLS tries WHEP again.
 *
 * HLS is the degraded state, not a destination: it costs the playlist window
 * for as long as the card is open, and whatever made WHEP fail is usually a
 * path still opening or a relay briefly unreachable rather than a network that
 * cannot carry it. Climbing back is a visible interruption though -- one
 * element cannot hold both transports -- so it backs off rather than retrying
 * on a fixed beat.
 */
const WHEP_RETRY_MS = 30000;
/** Ceiling for that backoff. */
const WHEP_RETRY_MAX_MS = 600000;
/**
 * How long a WHEP connection has to last for the backoff to start over. Below
 * this the transport is failing rather than being unlucky, and retrying it at
 * the same rate would interrupt a working HLS player for nothing.
 */
const WHEP_STABLE_MS = 60000;

/**
 * Live preview of one flow in the operator's inventory, as a card in the preview
 * column beside the metrics panel.
 *
 * Video: demo-metrics adds a mediamtx path that PULLS the flow (mxl://).
 * Audio: the media server reads the flow itself and publishes Opus, so an audio
 * preview is the same shape as a video one - a path it pulls from, torn down by
 * DELETE.
 *
 * One connection carries a stereo pair at most, however wide the flow is. A
 * flow no wider than one pair gets exactly that: one path, one connection,
 * the buttons never shown. A wider flow gets one path and one connection per
 * pair, opened together, so every pair is metered from the start and picking
 * a different one only moves which of the already-live streams the element
 * plays, with no reconnect.
 *
 * One card owns one <video> for as long as it is open, and closing destroys
 * both: createMediaElementSource throws if the meters are ever rebuilt against a
 * fresh element, so an element must never be handed to a second preview.
 *
 * Data: ANC has no transport to a browser at all, so the card holds no player
 * and polls decoded grains instead.
 */
@Component({
  selector: 'mv-flow-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VideoShell, AudioMeters, AncGrainView, NgTemplateOutlet],
  host: { '(document:keydown.escape)': 'leaveFull()' },
  template: `
    <div class="pv-card" [class.full]="full()">
      <div class="pv-head">
        <span>{{ title() }}</span>
        <span class="pv-actions">
          @if (isData()) {
            <!-- Always there, so the card does not move when packets come and go. -->
            <button
              class="btn pv-toggle pv-play"
              type="button"
              [class.on]="ancPaused()"
              [attr.aria-pressed]="ancPaused()"
              [attr.aria-label]="ancPaused() ? 'Play' : 'Pause'"
              [title]="ancPaused() ? 'Play' : 'Pause'"
              (click)="toggleAncPause()"
            >
              @if (ancPaused()) {
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z" /></svg>
              } @else {
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2.5 1.5h2.8v9H2.5zM6.7 1.5h2.8v9H6.7z" />
                </svg>
              }
            </button>
            <button
              class="btn pv-toggle"
              type="button"
              [class.on]="ancAllGrains()"
              [attr.aria-pressed]="ancAllGrains()"
              (click)="setAncAllGrains(!ancAllGrains())"
            >
              ALL GRAINS
            </button>
            <button
              class="btn pv-toggle"
              type="button"
              [class.on]="ancAscii()"
              [attr.aria-pressed]="ancAscii()"
              (click)="setAncAscii(!ancAscii())"
            >
              ASCII
            </button>
            <button
              class="btn pv-toggle"
              type="button"
              [class.on]="ancAllBytes()"
              [attr.aria-pressed]="ancAllBytes()"
              (click)="setAncAllBytes(!ancAllBytes())"
            >
              ALL BYTES
            </button>
          }
          @if (!isAudio() && !isData() && !tile()) {
            <button class="btn pv-full" type="button" (click)="full.set(!full())">
              {{ full() ? 'Exit full window' : 'Full window' }}
            </button>
          }
          <button class="btn pv-close" type="button" (click)="close()">✕</button>
        </span>
      </div>
      @if (isData()) {
        <mv-anc-grain
          [grain]="anc()"
          [ascii]="ancAscii()"
          [allBytes]="ancAllBytes()"
          [allGrains]="ancAllGrains()"
          [paused]="ancPaused()"
        />
      } @else if (tile(); as fmt) {
        <!-- Picture, sound and ANC of one group, laid out like a monitoring
             wall's tile: format header, picture beside its meters, tools. -->
        @if (request().group || request().domain) {
          <div class="tl-group">
            @if (request().group) {
              <span title="NMOS group name">{{ request().group }}</span>
            }
            @if (request().domain) {
              <span class="tl-badge" title="MXL domain">{{ request().domain }}</span>
            }
          </div>
        }
        <div class="tl-head">
          <div class="tl-sec">
            <span class="tl-k">Video</span>
            <span class="tl-v">
              <i class="tl-dot" [class.on]="hasVideo()"></i>
              <span>{{ fmt.video ?? 'video' }}</span>
              @if (fmt.transfer) {
                <span class="tl-badge" title="Transfer characteristic">{{ fmt.transfer }}</span>
              }
              @if (fmt.colorspace) {
                <span class="tl-badge" title="Colourspace">{{ fmt.colorspace }}</span>
              }
            </span>
            <ng-container
              *ngTemplateOutlet="flowId; context: { $implicit: request().id }"
            ></ng-container>
          </div>
          <div class="tl-sec">
            <span class="tl-k">Audio</span>
            <span class="tl-v">
              <i class="tl-dot" [class.on]="hasAudio()"></i>
              <span>{{ fmt.audio ?? 'audio' }}</span>
            </span>
            <ng-container
              *ngTemplateOutlet="flowId; context: { $implicit: request().audioId }"
            ></ng-container>
          </div>
          <div class="tl-sec">
            <span class="tl-k">ANC</span>
            <span class="tl-v" [title]="ancTitle()">
              <i class="tl-dot" [class.on]="ancOk() === true" [class.bad]="ancOk() === false"></i>
              <span>{{ request().dataId ? (captionSource() ?? 'no captions') : 'none' }}</span>
            </span>
            @if (request().dataId) {
              <ng-container
                *ngTemplateOutlet="flowId; context: { $implicit: request().dataId }"
              ></ng-container>
            }
          </div>
        </div>
        <!-- The id is what every API and log names a flow by, so it copies. -->
        <ng-template #flowId let-id>
          <button class="tl-id" type="button" title="Copy flow id" (click)="copyId(id)">
            {{ copied() === id ? 'copied' : id }}
          </button>
        </ng-template>
        <div class="pv-media tl-body">
          <div class="tl-pic">
            <mv-video-shell videoClass="pv-video" [controls]="true" [muted]="false" />
            @if (cc() && captionRows().length) {
              <div class="tl-cc" aria-live="polite">
                @for (row of captionRows(); track $index) {
                  <span>{{ row }}</span>
                }
              </div>
            }
          </div>
          <mv-audio-meters layout="column" [show]="true" [selected]="selected()" />
        </div>
        <div class="tl-tools">
          @if (request().dataId) {
            <button
              class="tl-tool"
              type="button"
              [class.on]="cc()"
              [attr.aria-pressed]="cc()"
              title="Closed captions decoded from the group's ANC flow"
              (click)="setCc(!cc())"
            >
              <span class="tl-tool-k">CC</span>
              <span class="tl-tool-v">{{ captionSource() ?? 'none' }}</span>
            </button>
          }
          <button
            class="tl-tool"
            type="button"
            [attr.aria-label]="full() ? 'Exit full window' : 'Full window'"
            [title]="full() ? 'Exit full window' : 'Full window'"
            (click)="full.set(!full())"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              @if (full()) {
                <path d="M6 1v5H1M10 15v-5h5M15 6h-5V1M1 10h5v5" />
              } @else {
                <path d="M1 6V1h5M15 10v5h-5M10 1h5v5M6 15H1v-5" />
              }
            </svg>
          </button>
        </div>
      } @else {
        <!-- Audio flows have nothing to show, so the meters take the video's place
             and the element collapses to just its transport controls (volume and
             mute still matter). -->
        <div class="pv-media">
          <mv-audio-meters [show]="isAudio()" [sourcePeaks]="levels()" [selected]="selected()" />
          @if (pairs().length > 1) {
            <div class="pv-chans">
              <span class="pv-chans-label">listen to</span>
              @for (pair of pairs(); track pair[0]) {
                <button
                  class="btn pv-chan"
                  type="button"
                  [class.on]="isPlaying(pair)"
                  (click)="pick(pair)"
                >
                  {{ pairLabel(pair) }}
                </button>
              }
            </div>
          }
          <mv-video-shell
            [videoClass]="isAudio() ? 'pv-video audio-only' : 'pv-video'"
            [controls]="true"
            [muted]="false"
          />
        </div>
      }
      <!-- A picture reserves the line so a message does not move it; a data card
           has nothing under the packets to protect. -->
      @if (state() || !isData()) {
        <div class="pv-state">{{ state() }}</div>
      }
      @if (measure()) {
        <div class="pv-meas">{{ measure() }}</div>
      }
    </div>
  `,
})
export class FlowPreview {
  readonly request = input.required<PreviewRequest>();

  private readonly api = inject(MetricsApi);
  private readonly registry = inject(PlayerRegistry);
  private readonly controller = inject(PreviewController);

  // Optional: a data card renders neither, because ANC has nothing to play.
  private readonly shell = viewChild(VideoShell);
  private readonly meters = viewChild(AudioMeters);

  /** How a data card prints its packets; kept for the next card. */
  protected readonly ancAscii = signal(readFlag(ANC_ASCII_KEY));
  protected readonly ancAllBytes = signal(readFlag(ANC_ALL_BYTES_KEY));
  /** Every grain held instead of the newest one; kept for the next card. */
  protected readonly ancAllGrains = signal(readFlag(ANC_ALL_GRAINS_KEY));

  protected setAncAllGrains(on: boolean): void {
    this.ancAllGrains.set(on);
    writeFlag(ANC_ALL_GRAINS_KEY, on);
  }

  protected setAncAscii(on: boolean): void {
    this.ancAscii.set(on);
    writeFlag(ANC_ASCII_KEY, on);
  }

  /** Stops asking for grains, so the ones on screen can be read at leisure. */
  protected readonly ancPaused = signal(false);

  protected toggleAncPause(): void {
    const paused = !this.ancPaused();
    this.ancPaused.set(paused);
    // A request already on its way belongs to the run that is ending, so its
    // answer must neither land nor start another round of polling.
    this.ancRun++;
    if (paused) {
      if (this.ancTimer !== undefined) clearTimeout(this.ancTimer);
      this.ancTimer = undefined;
    } else if (this.sessionId) {
      this.pollAnc(this.sessionId);
    }
  }

  protected setAncAllBytes(on: boolean): void {
    this.ancAllBytes.set(on);
    writeFlag(ANC_ALL_BYTES_KEY, on);
  }

  /**
   * The format header when the card plays a group's picture with its sound,
   * which is what lays it out as a tile; null for a single flow.
   */
  protected readonly tile = computed(() => {
    const r = this.request();
    return r.audioId ? (r.header ?? tileFormat(null, null)) : null;
  });
  /** Which tracks the connection actually delivered, for the header's dots. */
  protected readonly hasVideo = signal(false);
  protected readonly hasAudio = signal(false);
  /** Captions shown over the picture; kept for the next tile. */
  protected readonly cc = signal(readFlag(TILE_CC_KEY, true));
  /** The ANC flow's last answer: true read, false failed, null not asked yet. */
  protected readonly ancOk = signal<boolean | null>(null);
  private readonly ancError = signal('');
  private readonly captions = signal<AncCaptions | null>(null);

  /**
   * The caption screen to show: the first 708 service, else the first 608
   * channel, preferring one with text on it. 708 first because a flow that
   * carries both carries 608 as its compatibility bytes.
   */
  private readonly captionScreen = computed(() => {
    const c = this.captions();
    if (!c) return null;
    const screens = [
      ...(c.cea708 ?? []).map((s) => ({ source: `708 S${s.service}`, rows: s.rows })),
      ...(c.cea608 ?? []).map((s) => ({ source: `608 ${s.channel}`, rows: s.rows })),
    ];
    return screens.find((s) => s.rows.some((r) => r.trim())) ?? screens[0] ?? null;
  });
  protected readonly captionSource = computed(() => this.captionScreen()?.source ?? null);
  protected readonly captionRows = computed(() =>
    (this.captionScreen()?.rows ?? []).filter((r) => r.trim()),
  );
  protected readonly ancTitle = computed(() => {
    if (!this.request().dataId) return 'The group has no ANC flow';
    if (this.ancOk() === false) return `ANC read failed: ${this.ancError()}`;
    return "Captions decoded from the group's ANC flow";
  });

  /** The flow id last copied, shown as such for a moment. */
  protected readonly copied = signal<string | null>(null);

  protected async copyId(id: string): Promise<void> {
    if (!(await copyText(id))) return;
    this.copied.set(id);
    setTimeout(() => {
      if (this.copied() === id) this.copied.set(null);
    }, COPIED_MS);
  }

  protected setCc(on: boolean): void {
    this.cc.set(on);
    writeFlag(TILE_CC_KEY, on);
  }

  protected readonly title = signal('Preview');
  protected readonly state = signal('');
  /**
   * What the transport is costing, measured rather than assumed.
   *
   * The delay a preview shows is either the browser's, which a reconnect
   * clears, or upstream of it, which nothing here can touch. Reading the
   * jitter buffer says which, so a card that is seconds late stops being a
   * question about the player.
   */
  protected readonly measure = signal('');
  protected readonly isAudio = signal(false);
  protected readonly isData = signal(false);
  /**
   * The card covers the browser window, unlike the element's own fullscreen,
   * which takes the whole screen. Only CSS moves: the <video> stays where it
   * is, because re-parenting it would drop the player and its meters with it.
   */
  protected readonly full = signal(false);
  /** The grain the last poll returned, or null before the first one lands. */
  protected readonly anc = signal<AncGrain | null>(null);
  /** Selectable channel pairs, empty for video and for a flow no wider than one pair. */
  protected readonly pairs = signal<number[][]>([]);
  /** The 1-based pair the publisher was last asked for. */
  protected readonly selected = signal<number[]>([]);
  /**
   * Per-channel levels, when something reports them. Nothing does since the
   * media server took over reading the flow: it publishes the pair being
   * listened to and measures nothing else, so the meters fall back to the
   * decoded stream and show that pair. A wide flow therefore meters what is
   * audible rather than claiming its other channels are silent.
   */
  protected readonly levels = signal<number[]>([]);

  /**
   * The flow this card provisioned a path for. Every async continuation checks it
   * before touching the player, so a card closed mid-handshake cannot start
   * playing a moment later.
   */
  private sessionId: string | null = null;
  /**
   * What the aggregator last provisioned, kept so a climb back to WHEP can
   * restart the player without asking for the path again. A card coming back
   * from a hidden tab does ask again: see resume().
   */
  private session: PreviewSession | null = null;
  private channels = 0;
  private hls: HlsHandle | null = null;
  private pc: WhepHandle | null = null;
  private multiPair = false;
  private readonly pcs = new Map<string, WhepHandle>();
  private readonly streamsByPair = new Map<string, MediaStream>();
  private readonly pairSessions = new Map<string, { pair: number[]; session: PreviewSession }>();
  private ancTimer: ReturnType<typeof setTimeout> | undefined;
  /** The newest grain index the card has, sent so a reader can list what came since. */
  private ancSince: number | undefined;
  private ancRun = 0;
  private captionTimer: ReturnType<typeof setTimeout> | undefined;
  private captionRun = 0;
  private whepTimer: ReturnType<typeof setTimeout> | undefined;
  private whepBackoffMs = WHEP_RETRY_MS;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.teardown();
      this.releasePath();
    });

    // Runs once per card: the request is fixed for as long as the card is open.
    // untracked keeps the signals start() writes out of the dependency set.
    effect(() => {
      const request = this.request();
      untracked(() => this.start(request));
    });

    // A hidden tab has every player torn down under it, which is the whole
    // reason the registry exists. Nothing brought them back, so a tab left in
    // the background came forward showing a dead card; this is the other half.
    effect(() => {
      const visible = this.registry.visible();
      untracked(() => (visible ? this.resume() : this.hide()));
    });
  }

  protected leaveFull(): void {
    this.full.set(false);
  }

  protected close(): void {
    // Routed through the controller so the column and the cards it renders cannot
    // disagree about what is open; the card's own teardown follows from being
    // destroyed.
    this.controller.close(key(this.request()));
  }

  protected pairLabel(pair: number[]): string {
    return pair.join('/');
  }

  protected isPlaying(pair: number[]): boolean {
    const on = this.selected();
    return pair.every((c) => on.includes(c));
  }

  /**
   * Move the publisher onto another pair.
   *
   * A wide flow has every pair connected already, so nothing here
   * reconnects: picking a different pair only changes which of the
   * already-live streams reaches the speakers. Only reachable from the
   * picker buttons, which only render for a wide flow.
   */
  protected pick(pair: number[]): void {
    this.selected.set(pair);
    const stream = this.streamsByPair.get(pairKey(pair));
    if (stream) this.attach(stream);
  }

  private start(request: PreviewRequest): void {
    const id = request.id;
    this.sessionId = id;
    this.channels = request.channels;
    this.title.set(request.label || id);
    this.state.set('starting preview…');
    this.isAudio.set(request.format === 'audio');
    this.isData.set(request.format === 'data');
    const pairs = request.format === 'audio' ? FlowPreview.pairsOf(request.channels) : [];
    this.pairs.set(pairs);
    this.multiPair = pairs.length > 1;

    if (this.multiPair) {
      this.selected.set(pairs[0]);
      for (const pair of pairs) this.openPair(id, pair);
      return;
    }
    this.openPath(id, request.audioId);
  }

  /**
   * Ask the aggregator for this flow's path, and play what it hands back.
   *
   * Also what a card coming back from a hidden tab runs, rather than replaying
   * the session it already holds. The request is idempotent -- a path that is
   * still configured is handed back as it stands -- so asking again costs one
   * call and rebuilds the path where it has gone.
   */
  private openPath(id: string, audioId?: string): void {
    this.api.startPreview(id, OWNER, undefined, audioId).subscribe({
      next: (session) => {
        if (this.sessionId !== id) return;
        this.session = session;
        this.play();
      },
      error: (err: { error?: { error?: string } }) => {
        if (this.sessionId !== id) return;
        this.state.set(`preview failed: ${err.error?.error ?? ''}`);
      },
    });
  }

  /**
   * One mediamtx path and one WHEP connection for one pair.
   *
   * A stereo pair is all one connection can carry, so hearing every pair at
   * once and switching between them without a gap both need a pair's own
   * path to stay up rather than being reconfigured. A card opens every pair
   * together, and `selected` names the first before any of them answer, so
   * the card has something to mark as heard from the first frame.
   */
  private openPair(id: string, pair: number[]): void {
    this.api.startPreview(id, OWNER, pair).subscribe({
      next: (session) => {
        if (this.sessionId !== id) return;
        this.state.set('');
        this.pairSessions.set(pairKey(pair), { pair, session });
        this.connectPair(pair, session);
      },
      error: (err: { error?: { error?: string } }) => {
        if (this.sessionId !== id) return;
        this.state.set(`preview failed: ${err.error?.error ?? ''}`);
      },
    });
  }

  /**
   * Open this pair's connection. Metering only: passing no video element
   * means the connection never takes over playback on its own, which is what
   * lets several of these run for one card with only one of them heard.
   */
  private connectPair(pair: number[], session: PreviewSession): void {
    const key = pairKey(pair);
    const handle = whep(this.registry, session.path, null, {
      onStream: (stream) => {
        if (this.streamsByPair.get(key) === stream) return;
        this.streamsByPair.set(key, stream);
        if (FlowPreview.sameSelection(this.selected(), pair)) this.attach(stream);
        this.rebuildMeters();
      },
      // Only the selected pair's readout is shown, but any pair's connection
      // may be the one carrying it at a given moment.
      onStats: (stats) => {
        if (FlowPreview.sameSelection(this.selected(), pair)) {
          this.measure.set(FlowPreview.describe(stats));
        }
      },
      // Attempts spent: this pair is not coming back on its own. Drop it from
      // both maps so the meters go back to showing it unmeasured instead of
      // measured silence.
      onFail: () => {
        this.pcs.delete(key);
        this.streamsByPair.delete(key);
        this.rebuildMeters();
        this.state.set(`pair ${this.pairLabel(pair)} failed to connect`);
      },
    });
    this.pcs.set(key, handle);
  }

  /** Route this pair's stream to the speakers, replacing whichever pair was heard before. */
  private attach(stream: MediaStream): void {
    const video = this.shell()?.video;
    if (!video) return;
    video.srcObject = stream;
    video.play().catch(() => {
      // Autoplay refused; the element still shows the first frame.
    });
  }

  private static sameSelection(a: number[], b: number[]): boolean {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }

  /** Feed every connected pair's stream to the meters, so a bar started once
   *  a connection completes stays live through the ones still connecting. */
  private rebuildMeters(): void {
    const sources: PairStream[] = [];
    for (const { pair } of this.pairSessions.values()) {
      const stream = this.streamsByPair.get(pairKey(pair));
      if (stream) sources.push({ pair, stream });
    }
    this.meters()?.startMulti(sources, this.channels);
  }

  /** [1,2], [3,4], ... with a lone trailing channel kept on its own, capped
   *  at the six pairs a card connects to at once for a wide flow. */
  private static pairsOf(channels: number): number[][] {
    const out: number[][] = [];
    const width = Math.min(channels, MAX_PARALLEL_CHANNELS);
    for (let c = 1; c <= width; c += 2) {
      out.push(c + 1 <= width ? [c, c + 1] : [c]);
    }
    return out;
  }

  /**
   * Put the card on its best transport.
   *
   * Repeatable: this is also what a tab coming back to the foreground runs, and
   * it starts from WHEP every time rather than inheriting whatever the card
   * had degraded to before it was hidden.
   */
  private play(): void {
    const session = this.session;
    const id = this.sessionId;
    if (!session || !id) return;
    if (session.format === 'data') {
      this.state.set('');
      // A card the user paused stays paused through a tab going to the
      // background and coming back.
      if (this.ancPaused()) return;
      this.ancSince = undefined;
      this.pollAnc(id);
      return;
    }
    this.whepBackoffMs = WHEP_RETRY_MS;
    this.playWhep(session);
    const dataId = this.request().dataId;
    if (dataId) this.pollCaptions(dataId);
  }

  /**
   * Keep the caption screen of the group's ANC flow current. A failed read
   * keeps the last screen and marks the ANC dot, rather than blanking text
   * that was on the picture a moment ago.
   */
  private pollCaptions(dataId: string): void {
    if (this.captionTimer !== undefined) clearTimeout(this.captionTimer);
    this.captionTimer = undefined;
    const run = ++this.captionRun;
    const next = () => {
      if (this.captionRun === run) {
        this.captionTimer = setTimeout(() => this.pollCaptions(dataId), CAPTION_POLL_MS);
      }
    };
    this.api.ancGrain(dataId).subscribe({
      next: (grain) => {
        if (this.captionRun !== run) return;
        this.ancOk.set(!grain.error);
        this.ancError.set(grain.error ?? '');
        this.captions.set(grain.captions ?? null);
        next();
      },
      error: (err: { error?: { error?: string } }) => {
        if (this.captionRun !== run) return;
        this.ancOk.set(false);
        this.ancError.set(err.error?.error ?? 'unreachable');
        next();
      },
    });
  }

  /**
   * Meter whatever audio a stream carries. A picture-and-sound stream that
   * names its audio track after the picture has started gets its meters when
   * that track arrives.
   */
  private meterStream(stream: MediaStream, video: HTMLVideoElement): void {
    this.hasVideo.set(stream.getVideoTracks().length > 0);
    this.hasAudio.set(stream.getAudioTracks().length > 0);
    if (stream.getAudioTracks().length) {
      this.meters()?.start(stream, this.channels, video);
      return;
    }
    stream.addEventListener(
      'addtrack',
      () => {
        if (this.shell()?.video.srcObject === stream) this.meterStream(stream, video);
      },
      { once: true },
    );
  }

  /**
   * Keep asking for the current grain. A failed poll keeps the last grain on
   * screen and says why: an ANC flow that stops being readable here is worth
   * seeing as an error beside the last packets rather than as a blank card.
   */
  private pollAnc(id: string): void {
    // One chain at a time: a new one supersedes the one before it, whose answer
    // is then dropped and whose timer is cleared, and none starts while paused.
    if (this.ancPaused()) return;
    if (this.ancTimer !== undefined) clearTimeout(this.ancTimer);
    this.ancTimer = undefined;
    const run = ++this.ancRun;
    this.api.ancGrain(id, this.ancSince).subscribe({
      next: (grain) => {
        if (this.sessionId !== id || this.ancRun !== run) return;
        this.state.set('');
        this.anc.set(grain);
        if (grain.index !== undefined) this.ancSince = grain.index;
        this.ancTimer = setTimeout(() => this.pollAnc(id), ANC_POLL_MS);
      },
      error: (err: { error?: { error?: string } }) => {
        if (this.sessionId !== id || this.ancRun !== run) return;
        this.state.set(`grain read failed: ${err.error?.error ?? ''}`);
        this.ancTimer = setTimeout(() => this.pollAnc(id), ANC_POLL_MS);
      },
    });
  }

  /**
   * WHEP first, HLS once its attempts are spent.
   *
   * HLS costs the playlist window: seven segments of a second, of which hls.js
   * sits three behind the live edge, so several seconds before the picture is
   * even reached. WHEP has no playlist and is the transport this is for.
   *
   * No warmup delay. The path is created on demand, so a reader arriving
   * before the first frame is held until the source is ready rather than
   * refused, and whep() carries its own budgets and rebuilds.
   */
  private playWhep(session: PreviewSession): void {
    const video = this.shell()?.video;
    if (!video) return;
    const isAudio = session.format === 'audio';
    const startedAt = Date.now();
    // whep() builds /webrtc/<path>/whep itself, so it takes the path and not
    // the address the session carries.
    this.pc = whep(this.registry, session.path, video, {
      onFail: () => {
        this.pc = null;
        // A connection that held for a while and then went is worth retrying
        // as eagerly as the first one was; one that never held is not.
        if (Date.now() - startedAt > WHEP_STABLE_MS) this.whepBackoffMs = WHEP_RETRY_MS;
        this.playHls(session);
      },
      onStream: (stream) => {
        this.state.set('');
        if (isAudio) this.meters()?.start(stream, this.channels, video);
        else if (this.tile()) this.meterStream(stream, video);
      },
      onRetry: (attempt) => this.state.set(`reconnecting (${attempt})…`),
      onStats: (stats) => this.measure.set(FlowPreview.describe(stats)),
    });
  }

  /** The transport, what the browser is holding, the round trip, the rebuilds. */
  private static describe(stats: WhepStats): string {
    const parts = ['WebRTC'];
    if (stats.jitterDelayS != null)
      parts.push(`buffer ${Math.round(stats.jitterDelayS * 1000)} ms`);
    if (stats.rttS != null) parts.push(`rtt ${Math.round(stats.rttS * 1000)} ms`);
    if (stats.attempts) parts.push(`${stats.attempts} reconnects`);
    return parts.join(' · ');
  }

  private playHls(session: PreviewSession): void {
    const video = this.shell()?.video;
    if (!video) return;
    const isAudio = session.format === 'audio';
    this.hls = hlsPlay(session.hls, video, {
      // Without this the card's fallback player is the one decoder the
      // registry does not know about, so a hidden tab tears down every other
      // player and leaves this one running.
      registry: this.registry,
      retryMs: HLS_RETRY_MS,
      onManifest: () => {
        this.state.set('');
        if (isAudio || this.tile()) this.meters()?.start(null, this.channels, video);
        // A playlist says nothing about its tracks before they play; the
        // joined path publishes both.
        this.hasVideo.set(true);
        this.hasAudio.set(true);
      },
      onFatal: () => this.state.set('buffering…'),
      onLatency: (seconds) => this.measure.set(`HLS · ${seconds.toFixed(1)} s behind live`),
    });
    this.scheduleWhepRetry(session);
  }

  /**
   * Try WHEP again later.
   *
   * The HLS player has to go first: one element cannot carry both, and a WHEP
   * srcObject takes precedence over the MSE source, so leaving it up would
   * freeze the picture on whichever transport lost.
   */
  private scheduleWhepRetry(session: PreviewSession): void {
    if (this.whepTimer !== undefined) clearTimeout(this.whepTimer);
    // The first fall waits the base interval; every climb back that fails
    // doubles what the next one waits, so a transport that cannot work here
    // stops interrupting a working HLS player.
    const wait = this.whepBackoffMs;
    this.whepBackoffMs = Math.min(this.whepBackoffMs * 2, WHEP_RETRY_MAX_MS);
    this.whepTimer = setTimeout(() => {
      this.whepTimer = undefined;
      if (this.session !== session) return;
      this.hls?.stop();
      this.hls = null;
      this.meters()?.stop();
      this.state.set('trying WebRTC again…');
      this.playWhep(session);
    }, wait);
  }

  /**
   * Come back to the foreground on the transport a fresh card would use, and
   * on a path the media server still has.
   *
   * The path is asked for again rather than reconnected to. Nothing reads it
   * while the tab is hidden, so the aggregator's reaper drops it once it has
   * been idle for its grace period, and a couple of minutes in the background
   * is well past that. Reconnecting to the name held here then spends the WHEP
   * budget on a path the media server no longer has configured and settles on
   * an HLS playlist that is equally gone, which is a card that never plays
   * again for as long as it is open.
   */
  private resume(): void {
    const id = this.sessionId;
    if (!id) return;
    if (this.multiPair) {
      if (!this.pairSessions.size || this.pcs.size) return;
      this.state.set('starting preview…');
      // Snapshot: reopening a pair writes its new session back into this map.
      for (const { pair } of [...this.pairSessions.values()]) this.openPair(id, pair);
      return;
    }
    if (!this.session || this.pc || this.hls || this.ancTimer !== undefined) return;
    this.state.set('starting preview…');
    this.openPath(id, this.request().audioId);
  }

  /**
   * Go quiet while the tab is hidden.
   *
   * The path is left alone: whether one is still wanted is answered by whether
   * anything is reading it, which the aggregator's reaper watches and this card
   * cannot. A tab that comes back inside the grace period finds a warm source;
   * one that comes back later asks for the path again.
   */
  private hide(): void {
    if (!this.session && !this.pairSessions.size) return;
    this.teardown();
    this.state.set('paused while hidden');
  }

  /** Stop playing, without touching the mediamtx path. */
  private teardown(): void {
    for (const timer of [this.ancTimer, this.whepTimer, this.captionTimer]) {
      if (timer !== undefined) clearTimeout(timer);
    }
    this.ancTimer = undefined;
    this.whepTimer = undefined;
    this.captionTimer = undefined;
    this.captionRun++;
    this.hasVideo.set(false);
    this.hasAudio.set(false);
    this.meters()?.stop();
    this.hls?.stop();
    this.hls = null;
    this.pc?.stop();
    this.pc = null;
    for (const handle of this.pcs.values()) handle.stop();
    this.pcs.clear();
    this.streamsByPair.clear();
    this.measure.set('');
    const video = this.shell()?.video;
    if (!video) return;
    try {
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    } catch {
      // The element is mid-teardown; nothing further to reset.
    }
  }

  /** Drop the mediamtx path (and any audio publisher) this card provisioned. */
  private releasePath(): void {
    const id = this.sessionId;
    this.sessionId = null;
    this.session = null;
    if (!id) return;
    this.api.stopPreview(id, OWNER).subscribe({
      error: () => {
        // The path may already be gone; nothing to report to the audience.
      },
    });
  }
}
