import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createMoodeClient, type MoodeClient } from '../api/client';
import * as moode from '../api/moode';
import { useSettings } from '../store/settings';

export function useMoodeClient(): MoodeClient {
  const baseUrl = useSettings((s) => s.baseUrl);
  return useMemo(() => createMoodeClient(baseUrl), [baseUrl]);
}

const queryKeys = {
  status: (baseUrl: string) => ['moode', baseUrl, 'status'] as const,
  song: (baseUrl: string) => ['moode', baseUrl, 'currentsong'] as const,
  volume: (baseUrl: string) => ['moode', baseUrl, 'volume'] as const,
};

export function useMoodeStatus() {
  const client = useMoodeClient();
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  return useQuery({
    queryKey: queryKeys.status(client.baseUrl),
    queryFn: () => moode.getStatus(client),
    refetchInterval: pollIntervalMs,
    networkMode: 'always',
  });
}

export function useCurrentSong() {
  const client = useMoodeClient();
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  return useQuery({
    queryKey: queryKeys.song(client.baseUrl),
    queryFn: () => moode.getCurrentSong(client),
    refetchInterval: pollIntervalMs,
    networkMode: 'always',
  });
}

export function useVolumeState() {
  const client = useMoodeClient();
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  return useQuery({
    queryKey: queryKeys.volume(client.baseUrl),
    queryFn: () => moode.getVolumeState(client),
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
  return () => queryClient.invalidateQueries({ queryKey: ['moode', baseUrl] });
}

export function useTransport() {
  const client = useMoodeClient();
  const invalidate = useInvalidateMoode();
  const mutation = useMutation({
    mutationFn: (action: moode.TransportAction) => moode.transport(client, action),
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
    mutationFn: (volume: number) => moode.setVolume(client, volume),
    onSettled: invalidate,
  });
  const muteMutation = useMutation({
    mutationFn: () => moode.toggleMute(client),
    onSettled: invalidate,
  });
  const stepMutation = useMutation({
    mutationFn: (delta: number) => moode.stepVolume(client, delta),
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
      moode.seekTo(client, songId, seconds),
    onSettled: invalidate,
  });
  return {
    isPending: mutation.isPending,
    seek: (songId: number, seconds: number) => mutation.mutate({ songId, seconds }),
  };
}
