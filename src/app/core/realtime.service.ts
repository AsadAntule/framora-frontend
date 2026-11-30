import { Injectable, NgZone, inject } from '@angular/core';
import { Client, IFrame, IMessage, StompSubscription } from '@stomp/stompjs';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { RealtimeEvent } from './models';

/**
 * FR-12: live updates over WebSocket (STOMP). One connection per project page. The CONNECT frame carries
 * the same identity as the REST calls, and the server only allows the topics of the caller's own project.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private auth = inject(AuthService);
  private zone = inject(NgZone);

  /** Emits every event of the project. Unsubscribing closes the connection. */
  watch(projectId: number, includeEditorTopic: boolean): Observable<RealtimeEvent> {
    return new Observable<RealtimeEvent>(subscriber => {
      const headers: Record<string, string> = {};
      if (this.auth.review) headers['X-Review-Token'] = this.auth.review;
      else if (this.auth.token) headers['Authorization'] = 'Bearer ' + this.auth.token;

      if (!headers['X-Review-Token'] && !headers['Authorization']) {
        return () => {};
      }

      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      const subs: StompSubscription[] = [];
      const client = new Client({
        brokerURL: `${scheme}://${location.host}/ws`,
        connectHeaders: headers,
        reconnectDelay: 4000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        onConnect: () => {
          const topics = [`/topic/projects/${projectId}`];
          if (includeEditorTopic) topics.push(`/topic/projects/${projectId}/editor`);
          for (const topic of topics) {
            subs.push(client.subscribe(topic, (msg: IMessage) => {
              try {
                const event = JSON.parse(msg.body) as RealtimeEvent;
                this.zone.run(() => subscriber.next(event));
              } catch { /* ignore malformed frame */ }
            }));
          }
        },
        onStompError: (frame: IFrame) => {
          const msg = (frame.headers['message'] ?? '') + ' ' + (frame.body ?? '');
          // Stop infinite reconnect loops when the token is expired, revoked, or invalid.
          if (/expired|log in|not valid|disabled|access/i.test(msg)) {
            this.zone.runOutsideAngular(() => { void client.deactivate(); });
            if (!this.auth.review && this.auth.token && /expired|log in|disabled/i.test(msg)) {
              this.zone.run(() => this.auth.sessionExpired());
            }
          }
        },
      });
      // Run the socket outside Angular so heartbeats do not trigger change detection.
      this.zone.runOutsideAngular(() => client.activate());
      return () => {
        subs.forEach(s => { try { s.unsubscribe(); } catch { /* already closed */ } });
        this.zone.runOutsideAngular(() => { void client.deactivate(); });
      };
    });
  }
}
