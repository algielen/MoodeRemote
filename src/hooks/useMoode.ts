import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createMoodeClient, type MoodeClient } from '../api/client';
import * as moode from '../api/moode';
import { useSettings } from '../store/settings';

export function useMoodeClient(): MoodeClient | null {
  const baseUrl = useSettings((s) => s.baseUrl);
  return useMemo(() => (baseUrl ? createMoodeClient(baseUrl) : null), [baseUrl]);
}

const queryKeys = {
  status: (baseUrl: string | null) => ['moode', baseUrl ?? '', 'status'] as const,
  song: (baseUrl: string | null) => ['moode', baseUrl ?? '', 'currentsong'] as const,
  volume: (baseUrl: string | null) => ['moode', baseUrl ?? '', 'volume'] as const,
};

export function useMoodeStatus() {
  const client = useMoodeClient();
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  return useQuery({
    queryKey: queryKeys.status(client?.baseUrl ?? null),
    queryFn: () => moode.getStatus(client as MoodeClient),
    enabled: client != null,
    refetchInterval: pollIntervalMs,
    networkMode: 'always',
  });
}

export function useCurrentSong() {
  const client = useMoodeClient();
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  return useQuery({
    queryKey: queryKeys.song(client?.baseUrl ?? null),
    queryFn: () => moode.getCurrentSong(client as MoodeClient),
    enabled: client != null,
    refetchInterval: pollIntervalMs,
    networkMode: 'always',
  });
}

export function useVolumeState() {
  const client = useMoodeClient();
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  return useQuery({
    queryKey: queryKeys.volume(client?.baseUrl ?? null),
    queryFn: () => moode.getVolumeState(client as MoodeClient),
    enabled: client != null,
    refetchInterval: pollIntervalMs,
    networkMode: 'always',
  });
}

export type ConnectionState = 'loading' | 'online' | 'offline';

/**
 * Combined read-only view of the player, polled while the app is open.
 *
 * `connectionState` is derived from the last settled outcome (timestamps), not
 * from `isError`/`isLoading`: on every poll cycle a failing query briefly flips
 * back to pending, which would make a status icon blink once per second.
 */
export function useNowPlaying() {
  const status = useMoodeStatus();
  const song = useCurrentSong();
  const volume = useVolumeState();
  const lastSuccess = Math.max(status.dataUpdatedAt, song.dataUpdatedAt, volume.dataUpdatedAt);
  const lastError = Math.max(status.errorUpdatedAt, song.errorUpdatedAt, volume.errorUpdatedAt);
  const connectionState: ConnectionState =
    lastSuccess === 0 && lastError === 0 ? 'loading' : lastError >= lastSuccess ? 'offline' : 'online';
  return {
    status: status.data,
    song: song.data,
    volume: volume.data,
    /** Timestamp (ms) of the last successful status poll — for position interpolation. */
    statusUpdatedAt: status.dataUpdatedAt,
    isLoading: status.isLoading && song.isLoading && volume.isLoading,
    isError: status.isError || song.isError || volume.isError,
    connectionState,
    error: status.error ?? song.error ?? volume.error,
    refetch: () => {
      void status.refetch();
      void song.refetch();
      void volume.refetch();
    },
  };
}

function useInvalidateMoode() {
  const queryClient = useQueryClient();
  const baseUrl = useSettings((s) => s.baseUrl);
  return () => queryClient.invalidateQueries({ queryKey: ['moode', baseUrl ?? ''] });
}

export function useTransport() {
  const client = useMoodeClient();
  const invalidate = useInvalidateMoode();
  const mutation = useMutation({
    mutationFn: (action: moode.TransportAction) =>
      client ? moode.transport(client, action) : Promise.resolve(null),
    onSettled: invalidate,
  });
  return {
    isPending: mutation.isPending,
    error: mutation.error,
    toggle: () => mutation.mutate('toggle'),
    play: () => mutation.mutate('play'),
    pause: () => mutation.mutate('pause'),
    stop: () => mutation.mutate('stop'),
    next: () => mutation.mutate('next'),
    previous: () => mutation.mutate('previous'),
  };
}

export function useVolumeControl() {
  const client = useMoodeClient();
  const invalidate = useInvalidateMoode();
  const setVolumeMutation = useMutation({
    mutationFn: (volume: number) => (client ? moode.setVolume(client, volume) : Promise.resolve(null)),
    onSettled: invalidate,
  });
  const muteMutation = useMutation({
    mutationFn: () => (client ? moode.toggleMute(client) : Promise.resolve(null)),
    onSettled: invalidate,
  });
  const stepMutation = useMutation({
    mutationFn: (delta: number) => (client ? moode.stepVolume(client, delta) : Promise.resolve(null)),
    onSettled: invalidate,
  });
  return {
    isPending: setVolumeMutation.isPending || muteMutation.isPending || stepMutation.isPending,
    error: setVolumeMutation.error ?? muteMutation.error ?? stepMutation.error,
    setVolume: (volume: number) => setVolumeMutation.mutate(volume),
    toggleMute: () => muteMutation.mutate(),
    step: (delta: number) => stepMutation.mutate(delta),
  };
}

export function useSeek() {
  const client = useMoodeClient();
  const invalidate = useInvalidateMoode();
  const mutation = useMutation({
    mutationFn: ({ songId, seconds }: { songId: number; seconds: number }) =>
      client ? moode.seekTo(client, songId, seconds) : Promise.resolve(null),
    onSettled: invalidate,
  });
  return {
    isPending: mutation.isPending,
    seek: (songId: number, seconds: number) => mutation.mutate({ songId, seconds }),
  };
}
