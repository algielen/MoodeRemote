import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { coverArtUrl } from '../api/moode';
import type { PlaybackState } from '../api/schemas';
import { useMoodeClient, useNowPlaying, useSeek, useTransport } from '../hooks/useMoode';
import { NoopBridge } from './NoopBridge';

import { computePositionSeconds } from './position';
import { TrackPlayerBridge } from './TrackPlayerBridge';
import type { MediaBridge, MediaCommandHandler, NowPlayingMeta } from './types';

/**
 * How long moOde may sit in `pause` before the media notification is torn
 * down. A paused media session keeps the foreground service (and its
 * non-dismissable notification) alive, so after this idle period we stop the
 * bridge entirely and only re-attach when the user opens the app again.
 */
const PAUSE_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Owns the platform media bridge: starts it, forwards notification button
 * presses to the moOde transport commands, and keeps the notification's track
 * metadata and play state in sync with the polled moOde status.
 */
export function MediaBridgeProvider({ children }: { children: ReactNode }) {
  const [bridge] = useState<MediaBridge>(() =>
    Platform.OS === 'android' ? new TrackPlayerBridge() : new NoopBridge(),
  );

  const [ready, setReady] = useState(false);
  // True after a long pause tore the notification down; cleared when the app
  // returns to the foreground, which re-attaches the bridge.
  const [detached, setDetached] = useState(false);
  const client = useMoodeClient();
  const nowPlaying = useNowPlaying();
  const transport = useTransport();
  const seek = useSeek();

  useEffect(() => {
    let cancelled = false;
    bridge
      .setup()
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch(() => {
        // setupPlayer must run while the app is foregrounded; retried on remount.
      });
    return () => {
      cancelled = true;
    };
  }, [bridge]);

  const song = nowPlaying.song;
  const status = nowPlaying.status;
  const state: PlaybackState = status?.state ?? 'stop';
  const songId = status?.songId ?? song?.id;
  const coverUrl = client && song?.file ? coverArtUrl(client, song.file, songId) : undefined;

  const songIdRef = useRef<number | undefined>(undefined);
  const handlerRef = useRef<MediaCommandHandler>(() => {});
  useEffect(() => {
    songIdRef.current = songId;
    handlerRef.current = (command, positionSeconds) => {
      switch (command) {
        case 'play':
          transport.play();
          break;
        case 'pause':
          transport.pause();
          break;
        case 'toggle':
          transport.toggle();
          break;
        case 'next':
          transport.next();
          break;
        case 'previous':
          transport.previous();
          break;
        case 'stop':
          transport.stop();
          break;
        case 'seek': {
          const id = songIdRef.current;
          if (id !== undefined && positionSeconds !== undefined) {
            seek.seek(id, positionSeconds);
          }
          break;
        }
      }
    };
  });

  useEffect(() => {
    bridge.setHandler((command, positionSeconds) => handlerRef.current(command, positionSeconds));
    return () => bridge.setHandler(null);
  }, [bridge]);


  const meta: NowPlayingMeta = useMemo(
    () => ({
      id: songId != null ? `id:${songId}` : song?.file,
      title: song?.title ?? 'moOde Remote',
      artist: song?.artist ?? client?.baseUrl ?? 'moOde Remote',
      album: song?.album,
      artworkUrl: coverUrl,
      duration: status?.duration ?? song?.duration,
    }),
    [songId, song?.file, song?.title, song?.artist, song?.album, coverUrl, status?.duration, song?.duration, client?.baseUrl],
  );

  // Pause-idle teardown: after PAUSE_IDLE_TIMEOUT_MS of continuous pause,
  // stop the bridge so the notification and foreground service go away. The
  // timer restarts whenever the state leaves 'pause' or the app is reopened.
  useEffect(() => {
    if (detached) return;
    if (state !== 'pause') return;
    const timer = setTimeout(() => {
      bridge.stop().catch(() => {});
      setDetached(true);
    }, PAUSE_IDLE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [bridge, state, detached]);

  // Re-attach only when the user opens the app again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') setDetached(false);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    // While moOde is stopped or the bridge is detached there is nothing to
    // show: skip updateTrack so a stop() isn't immediately undone by
    // re-adding the placeholder track.
    if (!ready || detached || state === 'stop') return;
    bridge.updateTrack(meta).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, detached, bridge, state, meta.id, meta.title, meta.artist, meta.album, meta.artworkUrl, meta.duration]);

  useEffect(() => {
    if (!ready || detached) return;
    if (state === 'stop') {
      // pause() alone leaves a non-dismissable notification behind; only a
      // full stop removes it.
      bridge.stop().catch(() => {});
    } else {
      bridge.setPlaying(state === 'play').catch(() => {});
    }
  }, [ready, detached, bridge, state]);

  // Feed moOde's elapsed position into the media session so the notification's
  // seek knob tracks the song. While playing, Android advances the knob at 1x
  // by itself (speed=1 interpolation), so we only seek when the knob has
  // drifted — seeking on every tick makes ExoPlayer rebuffer and the
  // play/pause button flash.
  const latest = useRef({ status, state, song, statusUpdatedAt: nowPlaying.statusUpdatedAt });
  useEffect(() => {
    latest.current = { status, state, song, statusUpdatedAt: nowPlaying.statusUpdatedAt };
  });

  useEffect(() => {
    if (!ready || detached) return;
    const push = () => {
      const { status: st, state: playbackState, song: currentSong, statusUpdatedAt } = latest.current;
      const position = computePositionSeconds({
        elapsed: st?.elapsed,
        duration: st?.duration ?? currentSong?.duration,
        dataUpdatedAt: statusUpdatedAt,
        now: Date.now(),
        playing: playbackState === 'play',
      });
      if (position == null) return;
      void bridge
        .getPosition()
        .then((current) => {
          const threshold = playbackState === 'play' ? 1.5 : 0.5;
          if (current == null || Math.abs(current - position) > threshold) {
            return bridge.setPosition(position);
          }
          return null;
        })
        .catch(() => {});
    };
    push();
    const timer = setInterval(push, 500);
    return () => clearInterval(timer);
  }, [ready, detached, bridge]);

  return <>{children}</>;
}
