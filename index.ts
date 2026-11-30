import 'expo-router/entry';

import TrackPlayer from 'react-native-track-player';

import { playbackService } from './src/media/playbackService';

// Must run in the entry file so the service is also registered when the app is
// started from the media notification (headless JS context).
TrackPlayer.registerPlaybackService(() => playbackService);
