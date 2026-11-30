import TrackPlayer, { Event } from 'react-native-track-player';

import { dispatchMediaCommand } from './registry';

/**
 * Runs in the headless JS context started by the media notification / media
 * buttons. Forwards every remote event to the handler registered by the UI.
 */
export async function playbackService(): Promise<void> {
  TrackPlayer.addEventListener(Event.RemotePlay, () => dispatchMediaCommand('play'));
  TrackPlayer.addEventListener(Event.RemotePause, () => dispatchMediaCommand('pause'));
  TrackPlayer.addEventListener(Event.RemoteNext, () => dispatchMediaCommand('next'));
  TrackPlayer.addEventListener(Event.RemotePrevious, () => dispatchMediaCommand('previous'));
  TrackPlayer.addEventListener(Event.RemoteStop, () => dispatchMediaCommand('stop'));
  TrackPlayer.addEventListener(Event.RemoteSeek, (event) =>
    dispatchMediaCommand('seek', event.position),
  );
}
