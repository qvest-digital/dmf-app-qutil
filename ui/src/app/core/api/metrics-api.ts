import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AncGrain,
  AudioSnapshot,
  Booking,
  BookingsResponse,
  FlowIds,
  FlowsResponse,
  FlowReaderRequest,
  GeneratorBatch,
  MxlGraph,
  GeneratorRequest,
  ReaderBatch,
  ReaderRequest,
  GeneratorsResponse,
  GrainMeta,
  GrainRing,
  NoisyNeighbour,
  NoisyPairRequest,
  NoisyRequest,
  NoisyResponse,
  OperatorFlowsResponse,
  PreviewSession,
  PreviewStatus,
  PrunePage,
  PruneResult,
  RingCapture,
  ServicesResponse,
} from './models';

/**
 * The demo-metrics aggregator (k8s/metrics/aggregator.py), reached through
 * Caddy's `handle /api/*` reverse proxy. It already answers with
 * `Cache-Control: no-store`, so none of these need cache-busting of their own.
 */
@Injectable({ providedIn: 'root' })
export class MetricsApi {
  private readonly http = inject(HttpClient);

  /** Per-flow writer + compositor + gateway metrics for the four demo flows. */
  flows(): Observable<FlowsResponse> {
    return this.http.get<FlowsResponse>('/api/flows');
  }

  /** Booked functions and the addresses they publish. */
  services(): Observable<ServicesResponse> {
    return this.http.get<ServicesResponse>('/api/services');
  }

  /** Every MxlFlow CR the mxl-k8s operator knows about, demo-related or not,
   *  and the redundancy sets over them. */
  operatorFlows(): Observable<OperatorFlowsResponse> {
    return this.http.get<OperatorFlowsResponse>('/api/operator-flows');
  }

  /** Who writes each flow, who reads it, and on which node. */
  mxlGraph(): Observable<MxlGraph> {
    return this.http.get<MxlGraph>('/api/mxl-graph');
  }

  /**
   * Provision a mediamtx path for this flow (pull for video, push for audio).
   *
   * `owner` names who is asking. Two viewers can play the same flow at once and
   * both resolve to the same path, so the aggregator counts holders and only
   * tears the path down when the last one releases it.
   *
   * `channels` is the 1-based source pair an audio preview should publish; a
   * browser gets stereo however wide the flow is. Each distinct `channels`
   * value gets its own path, coexisting with any other pair's path for the
   * same flow, per the aggregator's `preview_add_audio`.
   */
  startPreview(
    uuid: string,
    owner?: string,
    channels?: number[],
    audio?: string,
  ): Observable<PreviewSession> {
    return this.http.post<PreviewSession>(
      `/api/preview/${encodeURIComponent(uuid)}${this.previewQuery(owner, channels, audio)}`,
      null,
    );
  }

  /**
   * The generators booked from the UI, plus what the server will accept: the
   * pattern, frame size, grain rate and expiry lists come from there so the form
   * cannot offer a value the aggregator would refuse.
   */
  /** The claims the Bookings page created, and what the server will accept. */
  bookings(): Observable<BookingsResponse> {
    return this.http.get<BookingsResponse>('/api/bookings');
  }

  /** Book any class. The response is the created claim, so the list does not
   *  have to wait for the next poll to show it. */
  createBooking(request: { className: string; label: string; parameters: unknown }) {
    return this.http.post<Booking>('/api/bookings', request);
  }

  deleteBooking(name: string) {
    return this.http.delete(`/api/bookings/${encodeURIComponent(name)}`);
  }

  /** The noisy neighbours the page booked, and what the server will accept. */
  noisy(): Observable<NoisyResponse> {
    return this.http.get<NoisyResponse>('/api/noisy');
  }

  createNoisy(request: NoisyRequest): Observable<NoisyNeighbour> {
    return this.http.post<NoisyNeighbour>('/api/noisy', request);
  }

  /** A sink and a sender targeting it. Answers once the sender is booked,
   *  which waits for the sink to publish its address. */
  createNoisyPair(request: NoisyPairRequest): Observable<{ noisy: NoisyNeighbour[] }> {
    return this.http.post<{ noisy: NoisyNeighbour[] }>('/api/noisy/pair', request);
  }

  /** Release one; a sink takes its senders with it. */
  deleteNoisy(name: string): Observable<unknown> {
    return this.http.delete(`/api/noisy/${encodeURIComponent(name)}`);
  }

  generators(): Observable<GeneratorsResponse> {
    return this.http.get<GeneratorsResponse>('/api/generators');
  }

  /**
   * Two flow ids nothing holds. Server-side because uniqueness can only be
   * judged against the cluster's index, and because crypto.randomUUID is
   * undefined outside a secure context, which this demo often is not.
   */
  newFlowIds(): Observable<FlowIds> {
    return this.http.get<FlowIds>('/api/generators/flow-ids');
  }

  /** Book one or more writers. The response carries the created generators, so
   *  the list does not have to wait for the next poll. */
  createGenerator(request: GeneratorRequest): Observable<GeneratorBatch> {
    return this.http.post<GeneratorBatch>('/api/generators', request);
  }

  /** Book readers of one generator: claims that hold its flows open on a node. */
  createReaders(generator: string, request: ReaderRequest): Observable<ReaderBatch> {
    return this.http.post<ReaderBatch>(
      `/api/generators/${encodeURIComponent(generator)}/readers`,
      request,
    );
  }

  /** Book readers of flows chosen by id. The aggregator refuses a flow it cannot find. */
  createFlowReaders(request: FlowReaderRequest): Observable<ReaderBatch> {
    return this.http.post<ReaderBatch>('/api/readers', request);
  }

  /** Release one reader. The aggregator refuses any claim that is not one it booked. */
  deleteReader(name: string): Observable<unknown> {
    return this.http.delete(`/api/readers/${encodeURIComponent(name)}`);
  }

  /** Release one. The aggregator refuses any name it did not book. */
  deleteGenerator(name: string): Observable<unknown> {
    return this.http.delete(`/api/generators/${encodeURIComponent(name)}`);
  }

  /**
   * Release every claim the named pages booked whose function has ended. The
   * server decides what is outdated.
   */
  prune(pages: PrunePage[]): Observable<PruneResult> {
    return this.http.post<PruneResult>('/api/prune', { pages });
  }

  /**
   * The latest decoded ANC grain of a data flow. Polled: there is no stream to
   * subscribe to, only whatever the current grain carries. `since` is the last
   * grain index already held, which a reader with the cursor answers with every
   * grain after it.
   */
  ancGrain(uuid: string, since?: number): Observable<AncGrain> {
    const query = since === undefined ? '' : `?since=${since}`;
    return this.http.get<AncGrain>(`/api/anc/${encodeURIComponent(uuid)}${query}`);
  }

  /**
   * What the flow's ring holds: how many entries, and which indices are still
   * in it. Read per open rather than polled -- the head moves every grain, and
   * a row of buttons that renumbered itself thirty times a second would be
   * unusable.
   */
  grainRing(uuid: string): Observable<GrainRing> {
    return this.http.get<GrainRing>(`/api/grains/${encodeURIComponent(uuid)}`);
  }

  /**
   * Copy the whole ring and hold it, returning what was caught.
   *
   * The ring is overwritten continuously -- a few hundred milliseconds of it
   * exist at any moment -- so an index cannot survive being listed, read by a
   * person and then clicked. The copy can.
   */
  captureRing(uuid: string): Observable<RingCapture> {
    return this.http.post<RingCapture>(`/api/grains/${encodeURIComponent(uuid)}`, null);
  }

  /** One addressed grain's metadata, without its payload. */
  grain(uuid: string, index: number): Observable<GrainMeta> {
    return this.http.get<GrainMeta>(`/api/grain/${encodeURIComponent(uuid)}/${index}`);
  }

  /**
   * The grain's bytes. Megabytes of v210 that this app unpacks itself, so it
   * asks for an ArrayBuffer rather than letting Angular parse it.
   */
  grainPayload(uuid: string, index: number): Observable<ArrayBuffer> {
    return this.http.get(`/api/grain/${encodeURIComponent(uuid)}/${index}/raw`, {
      responseType: 'arraybuffer',
    });
  }

  /** One window of an audio ring, summarised per channel. */
  audioSnapshot(uuid: string, index: number, count: number): Observable<AudioSnapshot> {
    return this.http.get<AudioSnapshot>(
      `/api/samples/${encodeURIComponent(uuid)}/${index}/${count}`,
    );
  }

  /**
   * Whether an audio preview is actually producing yet. /start only spawns the
   * reader; opening the flow can take seconds or fail outright.
   */
  previewStatus(uuid: string): Observable<PreviewStatus> {
    return this.http.get<PreviewStatus>(`/api/preview/${encodeURIComponent(uuid)}`);
  }

  /**
   * Release this owner's hold on the path. The path itself only goes when no
   * other owner is still holding it.
   */
  stopPreview(uuid: string, owner?: string): Observable<unknown> {
    return this.http.delete(`/api/preview/${encodeURIComponent(uuid)}${this.ownerQuery(owner)}`);
  }

  private ownerQuery(owner?: string): string {
    return owner ? `?owner=${encodeURIComponent(owner)}` : '';
  }

  private previewQuery(owner?: string, channels?: number[], audio?: string): string {
    const params = new URLSearchParams();
    if (owner) params.set('owner', owner);
    if (channels?.length) params.set('channels', channels.join(','));
    if (audio) params.set('audio', audio);
    const query = params.toString();
    return query ? `?${query}` : '';
  }
}
