import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { coverArtUrl } from '../../api/moode';
import { ConnectionStatusIcon } from '../../components/ConnectionStatusIcon';
import { CoverArt } from '../../components/CoverArt';
import { Slider } from '../../components/Slider';
import { TransportControls } from '../../components/TransportControls';
import { VolumeControl } from '../../components/VolumeControl';
import { useMoodeClient, useNowPlaying, useSeek, useTransport, useVolumeControl } from '../../hooks/useMoode';
import { colors, spacing } from '../../theme';

export default function NowPlayingScreen() {
  const insets = useSafeAreaInsets();
  const client = useMoodeClient();
  const nowPlaying = useNowPlaying();
  const transport = useTransport();
  const volume = useVolumeControl();
  const seek = useSeek();

  const { status, song } = nowPlaying;
  const state = status?.state ?? 'stop';
  const elapsed = status?.elapsed ?? 0;
  const duration = status?.duration ?? song?.duration ?? 0;
  const songId = status?.songId ?? song?.id;
  const coverUrl = client && song?.file ? coverArtUrl(client, song.file, songId) : undefined;
  const subtitle = [song?.artist, song?.album].filter(Boolean).join(' — ');
  const queuePos = (song?.pos ?? status?.song ?? 0) + 1;
  const connectionState = nowPlaying.connectionState;

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.headerRow}>
        <Text style={styles.header}>moOde Remote</Text>
        <ConnectionStatusIcon
          state={connectionState}
          baseUrl={client?.baseUrl ?? ''}
          error={nowPlaying.error}
        />
      </View>

      <CoverArt url={coverUrl} title={song?.title} />

      <Text style={styles.title} numberOfLines={2}>
        {song?.title ?? 'Nothing playing'}
      </Text>
      <Text style={styles.subtitle} numberOfLines={1}>
        {subtitle === '' ? '—' : subtitle}
      </Text>

      <Slider
        value={elapsed}
        max={duration}
        disabled={duration <= 0 || songId === undefined}
        showTimes
        onCommit={(seconds) => {
          if (songId !== undefined) seek.seek(songId, seconds);
        }}
        accessibilityLabel="Seek"
      />

      <TransportControls
        state={state}
        pending={transport.isPending}
        onToggle={transport.toggle}
        onPrevious={transport.previous}
        onNext={transport.next}
        onStop={transport.stop}
      />

      <VolumeControl
        volume={status?.volume}
        muted={nowPlaying.volume?.muted === 'yes'}
        onCommit={(v) => volume.setVolume(v)}
        onToggleMute={volume.toggleMute}
      />

      <View style={styles.metaRow}>
        <Text style={styles.metaText}>
          {status ? `Queue ${queuePos} / ${status.playlistLength}` : ''}
        </Text>
        {status?.audio ? <Text style={styles.metaText}>{status.audio}</Text> : null}
        {status?.bitrate !== undefined ? (
          <Text style={styles.metaText}>{status.bitrate} kbps</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  header: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    textAlign: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  metaText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
