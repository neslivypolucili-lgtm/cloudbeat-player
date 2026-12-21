import React, {
  useState,
  useEffect,
  useRef,
} from 'react';

import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  Animated,
  Easing,
  Dimensions,
  AppState,
  PanResponder,
  BackHandler,
} from 'react-native';

import { registerRootComponent } from 'expo';
import { Audio } from 'expo-av';

import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system';

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import CloudBeatView from './CloudBeatView';

let TrackPlayer = null;
let TP_Capability = null;
let TP_Event = null;
let TP_State = null;
try {
  const tp = require('react-native-track-player');
  TrackPlayer = tp.default || tp;
  TP_Capability = tp.Capability;
  TP_Event = tp.Event;
  TP_State = tp.State;
} catch (e) {
  TrackPlayer = null;
}

const remoteController = {
  play: async () => {},
  pause: async () => {},
  next: () => {},
  prev: () => {},
  seek: async (_sec) => {},
};

if (TrackPlayer && typeof TrackPlayer.registerPlaybackService === 'function') {
  TrackPlayer.registerPlaybackService(() => async () => {
    if (!TP_Event) return;
    TrackPlayer.addEventListener(TP_Event.RemotePlay, () => {
      remoteController.play().catch(() => {});
    });
    TrackPlayer.addEventListener(TP_Event.RemotePause, () => {
      remoteController.pause().catch(() => {});
    });
    TrackPlayer.addEventListener(TP_Event.RemoteStop, () => {
      remoteController.pause().catch(() => {});
    });
    TrackPlayer.addEventListener(TP_Event.RemoteNext, () => {
      setTimeout(() => {
        try {
          remoteController.next();
        } catch (e) {}
      }, 0);
    });
    TrackPlayer.addEventListener(TP_Event.RemotePrevious, () => {
      setTimeout(() => {
        try {
          remoteController.prev();
        } catch (e) {}
      }, 0);
    });
    TrackPlayer.addEventListener(TP_Event.RemoteSeek, (ev) => {
      if (typeof ev?.position === 'number') {
        remoteController.seek(ev.position).catch(() => {});
      }
    });
  });
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('CloudBeat UI error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={errorStyles.container}>
          <Text style={errorStyles.title}>
            Ошибка запуска CloudBeat Player
          </Text>

          <Text style={errorStyles.message}>
            {String(
              this.state.error?.message ||
              this.state.error ||
              'Неизвестная ошибка'
            )}
          </Text>

          <TouchableOpacity
            style={errorStyles.btn}
            onPress={() => this.setState({ error: null })}
          >
            <Text style={errorStyles.btnText}>
              Повторить
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090C0A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    color: '#EDF5EF',
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  message: {
    color: '#9FB3A6',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 20,
    textAlign: 'center',
  },
  btn: {
    backgroundColor: '#6ED385',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  btnText: {
    color: '#07140A',
    fontWeight: '700',
    fontSize: 14,
  },
});

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const STORAGE_KEY = '@cloudbeat_state_v5';
const STATE_FILENAME = 'cloudbeat_state_v5.json';
const ARTWORK_CACHE_KEY = '@cloudbeat_artwork_index_v1';
const COVERS_DIR = (FileSystem?.documentDirectory || FileSystem?.cacheDirectory || '') + 'covers/';

const PALETTES = [
  {
    key: 'lime',
    name: 'Лайм и неон',
    swatch: '#6ED385',
    bg: '#060A08',
    surface: '#0E1612',
    surfaceAlt: '#13241B',
    surfaceCard: '#0B120E',
    border: '#1C2E24',
    accent: '#6ED385',
    accentBright: '#7CE494',
    accentSoft: 'rgba(110, 211, 133, 0.15)',
    accentGlow: 'rgba(110, 211, 133, 0.36)',
    accentText: '#07140A',
    text: '#EDF5EF',
    textMuted: '#8FA396',
    textDim: '#5A6E61',
    tabBg: '#0B120E',
  },
  {
    key: 'forest',
    name: 'Тёмный лес',
    swatch: '#2D6A44',
    bg: '#050907',
    surface: '#0C1410',
    surfaceAlt: '#111E17',
    surfaceCard: '#09100C',
    border: '#17261E',
    accent: '#46A86B',
    accentBright: '#5BC282',
    accentSoft: 'rgba(70, 168, 107, 0.16)',
    accentGlow: 'rgba(70, 168, 107, 0.34)',
    accentText: '#06120A',
    text: '#E6F0EA',
    textMuted: '#809688',
    textDim: '#516659',
    tabBg: '#09100C',
  },
  {
    key: 'graphite',
    name: 'Графит',
    swatch: '#3B423E',
    bg: '#080909',
    surface: '#111312',
    surfaceAlt: '#171A19',
    surfaceCard: '#0D0F0E',
    border: '#222624',
    accent: '#98A89E',
    accentBright: '#B2C2B8',
    accentSoft: 'rgba(152, 168, 158, 0.15)',
    accentGlow: 'rgba(152, 168, 158, 0.32)',
    accentText: '#090B0A',
    text: '#EEF1EF',
    textMuted: '#8D9691',
    textDim: '#5C6460',
    tabBg: '#0D0F0E',
  },
  {
    key: 'silver',
    name: 'Серебро',
    swatch: '#B9C0BC',
    bg: '#090B0A',
    surface: '#131615',
    surfaceAlt: '#1A1E1C',
    surfaceCard: '#0F1211',
    border: '#262B28',
    accent: '#D2DBD6',
    accentBright: '#E8EFEA',
    accentSoft: 'rgba(210, 219, 214, 0.16)',
    accentGlow: 'rgba(210, 219, 214, 0.35)',
    accentText: '#0A0C0B',
    text: '#F3F6F4',
    textMuted: '#9BA39E',
    textDim: '#67706B',
    tabBg: '#0F1211',
  },
];

const MODES = [
  { key: 'normal', label: '1x', rate: 1.0, hint: 'Обычный темп и тон' },
  { key: 'slowed', label: 'Slowed', rate: 0.82, hint: 'Замедление + ниже тон' },
  { key: 'speedup', label: 'Speed Up', rate: 1.22, hint: 'Ускорение + выше тон' },
];

const SLEEP_OPTIONS = [
  { minutes: 0, label: 'Выкл' },
  { minutes: 15, label: '15 мин' },
  { minutes: 30, label: '30 мин' },
  { minutes: 45, label: '45 мин' },
  { minutes: 60, label: '60 мин' },
];

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(b64) {
  const clean = (b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = B64_CHARS.indexOf(clean[i]);
    const c2 = B64_CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 3]);
    if (c1 < 0 || c2 < 0) break;
    out.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) out.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) out.push(((c3 & 3) << 6) | c4);
  }
  return out;
}

function bytesToBase64(bytes) {
  let res = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const t = (b1 << 16) | (b2 << 8) | b3;
    res += B64_CHARS[(t >> 18) & 63];
    res += B64_CHARS[(t >> 12) & 63];
    res += i + 1 < bytes.length ? B64_CHARS[(t >> 6) & 63] : '=';
    res += i + 2 < bytes.length ? B64_CHARS[t & 63] : '=';
  }
  return res;
}

function isJpeg(bytes, idx) {
  return idx + 2 < bytes.length && bytes[idx] === 0xff && bytes[idx + 1] === 0xd8 && bytes[idx + 2] === 0xff;
}

function isPng(bytes, idx) {
  return (
    idx + 7 < bytes.length &&
    bytes[idx] === 0x89 &&
    bytes[idx + 1] === 0x50 &&
    bytes[idx + 2] === 0x4e &&
    bytes[idx + 3] === 0x47
  );
}

function extractEmbeddedCoverPayload(bytes) {
  if (!bytes || bytes.length < 16) return null;

  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const ver = bytes[3];
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const limit = Math.min(bytes.length, tagSize + 10);
    let pos = 10;
    if (bytes[5] & 0x40 && pos + 4 < limit) {
      const extSize =
        ver === 4
          ? ((bytes[pos] & 0x7f) << 21) |
            ((bytes[pos + 1] & 0x7f) << 14) |
            ((bytes[pos + 2] & 0x7f) << 7) |
            (bytes[pos + 3] & 0x7f)
          : ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0;
      pos += Math.max(4, extSize);
    }

    while (pos + 10 < limit) {
      const frameId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      const frameSize =
        ver === 4
          ? ((bytes[pos + 4] & 0x7f) << 21) |
            ((bytes[pos + 5] & 0x7f) << 14) |
            ((bytes[pos + 6] & 0x7f) << 7) |
            (bytes[pos + 7] & 0x7f)
          : ((bytes[pos + 4] << 24) |
              (bytes[pos + 5] << 16) |
              (bytes[pos + 6] << 8) |
              bytes[pos + 7]) >>> 0;

      if (!/^[A-Z0-9]{3,4}$/.test(frameId) || frameSize <= 0 || pos + 10 + frameSize > limit) {
        break;
      }

      if (frameId === 'APIC') {
        const frameStart = pos + 10;
        const frameEnd = frameStart + frameSize;
        const encoding = bytes[frameStart];
        let p = frameStart + 1;
        let mime = '';
        while (p < frameEnd && bytes[p] !== 0) {
          mime += String.fromCharCode(bytes[p]);
          p++;
        }
        if (p < frameEnd) p++;
        if (p < frameEnd) p++;

        if (encoding === 0 || encoding === 3) {
          while (p < frameEnd && bytes[p] !== 0) p++;
          if (p < frameEnd) p++;
        } else {
          while (p + 1 < frameEnd && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2;
          if (p + 1 < frameEnd) p += 2;
        }

        if (p < frameEnd) {
          const imgBytes = bytes.slice(p, frameEnd);
          if (imgBytes.length > 100) {
            const lowerMime = mime.toLowerCase();
            const ext = lowerMime.includes('png') || isPng(imgBytes, 0) ? 'png' : 'jpg';
            return { ext, base64: bytesToBase64(imgBytes) };
          }
        }
      }

      pos += 10 + frameSize;
    }
  }

  const scanLimit = Math.min(bytes.length - 8, 250000);
  for (let i = 0; i < scanLimit; i++) {
    if (isJpeg(bytes, i)) {
      const slice = bytes.slice(i, Math.min(bytes.length, i + 180000));
      if (slice.length > 200) {
        return { ext: 'jpg', base64: bytesToBase64(slice) };
      }
    }
    if (isPng(bytes, i)) {
      const slice = bytes.slice(i, Math.min(bytes.length, i + 180000));
      if (slice.length > 200) {
        return { ext: 'png', base64: bytesToBase64(slice) };
      }
    }
  }

  return null;
}

function formatTime(millis) {
  if (!millis || millis < 0) return '0:00';
  const totalSec = Math.floor(millis / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

async function readPersistedState() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}

  try {
    const dir = FileSystem?.documentDirectory || FileSystem?.cacheDirectory;
    if (dir && typeof FileSystem.getInfoAsync === 'function') {
      const path = dir + STATE_FILENAME;
      const info = await FileSystem.getInfoAsync(path);
      if (info && info.exists && typeof FileSystem.readAsStringAsync === 'function') {
        const raw = await FileSystem.readAsStringAsync(path);
        if (raw) return JSON.parse(raw);
      }
    }
  } catch (e) {}

  return null;
}

let stateWriteQueue = Promise.resolve();

function writePersistedState(payload) {
  stateWriteQueue = stateWriteQueue
    .catch(() => {})
    .then(() => writePersistedStateNow(payload));

  return stateWriteQueue;
}

async function writePersistedStateNow(payload) {
  try {
    const serialized = JSON.stringify(payload);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, serialized);
    } catch (e) {}

    try {
      const dir = FileSystem?.documentDirectory || FileSystem?.cacheDirectory;
      if (dir && typeof FileSystem.writeAsStringAsync === 'function') {
        await FileSystem.writeAsStringAsync(dir + STATE_FILENAME, serialized);
      }
    } catch (e) {}
  } catch (e) {}
}

function CloudBeatApp() {
  const [tab, setTab] = useState('home');
  const [selectionActive, setSelectionActive] = useState(false);
  const [libraryReady, setLibraryReady] = useState(false);
  const selectionActiveRef = useRef(false);

  const changeSelectionMode = (enabled) => {
    selectionActiveRef.current = enabled;
    setSelectionActive(enabled);
  };

  const [paletteKey, setPaletteKey] = useState('lime');
  const paletteKeyRef = useRef('lime');
  const [paletteModalVisible, setPaletteModalVisible] = useState(false);

  const [fullPlayerVisible, setFullPlayerVisible] = useState(false);
  const fullPlayerVisibleRef = useRef(false);
  const [sheetTab, setSheetTab] = useState('controls');
  const sheetAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  const [tracks, setTracks] = useState([]);
  const tracksRef = useRef([]);
  const [recentTrackIds, setRecentTrackIds] = useState([]);
  const recentTrackIdsRef = useRef([]);
  const [artworkMap, setArtworkMap] = useState({});
  const artworkMapRef = useRef({});
  const artworkIndexRef = useRef({});
  const artworkInFlightRef = useRef(new Set());
  const artworkSaveTimerRef = useRef(null);
  const coversDirReadyRef = useRef(false);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState('');

  const [playlists, setPlaylists] = useState([
    { id: 'pl_default', name: 'Избранное', trackIds: [] },
  ]);
  const playlistsRef = useRef([{ id: 'pl_default', name: 'Избранное', trackIds: [] }]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [activePlaylistId, setActivePlaylistId] = useState(null);
  const [pickerTrack, setPickerTrack] = useState(null);

  const [queue, setQueue] = useState([]);
  const queueRef = useRef([]);
  const [queueMoveIndex, setQueueMoveIndex] = useState(null);
  const [queueSourceLabel, setQueueSourceLabel] = useState('Все треки');
  const queueSourceRef = useRef('Все треки');
  const [currentIndex, setCurrentIndex] = useState(-1);
  const currentIndexRef = useRef(-1);

  const [sound, setSound] = useState(null);
  const soundRef = useRef(null);
  const playbackSessionSeqRef = useRef(0);
  // Prevent overlapping starts and duplicate taps from creating multiple native sounds.
  const playbackQueueRef = useRef(Promise.resolve());
  const toggleInFlightRef = useRef(false);
  const pauseInFlightRef = useRef(false);
  const resumeInFlightRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(false);
  const [modeKey, setModeKey] = useState('normal');
  const modeKeyRef = useRef('normal');

  const [isRepeat, setIsRepeat] = useState(false);
  const isRepeatRef = useRef(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const isShuffleRef = useRef(false);

  const [sleepEndTime, setSleepEndTime] = useState(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [sleepModalVisible, setSleepModalVisible] = useState(false);

  const notifReadyRef = useRef(false);
  const lastLoadedNotifTrackIdRef = useRef(null);
  const lastNotifProgressSyncRef = useRef(0);
  const lastNotifStateRef = useRef(null);
  // Serialize native media-session updates so delayed play/pause calls cannot
  // arrive out of order and make Android briefly flip the notification icon.
  const notificationSyncQueueRef = useRef(Promise.resolve());
  const notificationSyncSeqRef = useRef(0);
  const currentTrackRef = useRef(null);
  const savedRestoreRef = useRef(null);
  const hydratedRef = useRef(false);
  const lastSavedTickRef = useRef(0);

  const [position, setPosition] = useState(0);
  const positionRef = useRef(0);

  const [duration, setDuration] = useState(0);
  const durationRef = useRef(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const isSeekingRef = useRef(false);

  const miniPlayerAnim = useRef(new Animated.Value(0)).current;
  const [miniPlayerMounted, setMiniPlayerMounted] = useState(false);

  const COLORS = PALETTES.find((p) => p.key === paletteKey) || PALETTES[0];
  const currentMode = MODES.find((m) => m.key === modeKey) || MODES[0];
  const currentTrack = currentIndex >= 0 && queue[currentIndex] ? queue[currentIndex] : null;
  const shouldShowMiniPlayer = Boolean(
    currentTrack &&
    tab !== 'home' &&
    !selectionActive
  );

  useEffect(() => {
    isSeekingRef.current = isSeeking;
  }, [isSeeking]);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  useEffect(() => {
    fullPlayerVisibleRef.current = fullPlayerVisible;
  }, [fullPlayerVisible]);

  useEffect(() => {
    recentTrackIdsRef.current = recentTrackIds;
  }, [recentTrackIds]);

  const recordRecentTrack = (trackId) => {
    if (!trackId) return [];
    const idStr = String(trackId);
    const next = [idStr, ...recentTrackIdsRef.current.filter((id) => id !== idStr)].slice(0, 15);
    setRecentTrackIds(next);
    recentTrackIdsRef.current = next;
    return next;
  };

  useEffect(() => {
    if (shouldShowMiniPlayer) {
      setMiniPlayerMounted(true);
      Animated.spring(miniPlayerAnim, {
        toValue: 1,
        damping: 24,
        stiffness: 260,
        mass: 0.85,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(miniPlayerAnim, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setMiniPlayerMounted(false);
        }
      });
    }
  }, [shouldShowMiniPlayer, miniPlayerAnim]);

  const openFullPlayer = (initialSubTab = 'controls') => {
    setSheetTab(initialSubTab);
    setFullPlayerVisible(true);
    fullPlayerVisibleRef.current = true;
    sheetAnim.setValue(SCREEN_HEIGHT);
    Animated.spring(sheetAnim, {
      toValue: 0,
      damping: 28,
      stiffness: 260,
      mass: 0.9,
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  };

  const closeFullPlayer = () => {
    Animated.timing(sheetAnim, {
      toValue: SCREEN_HEIGHT,
      duration: 260,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        sheetAnim.setValue(SCREEN_HEIGHT);
        setFullPlayerVisible(false);
        fullPlayerVisibleRef.current = false;
      }
    });
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (fullPlayerVisibleRef.current) {
        closeFullPlayer();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const miniPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return gestureState.dy < -8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy < -20 || gestureState.vy < -0.35) {
          openFullPlayer('controls');
        }
      },
    })
  ).current;

  const sheetDragPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return gestureState.dy > 8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      },
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) {
          sheetAnim.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 90 || gestureState.vy > 0.45) {
          closeFullPlayer();
        } else {
          Animated.spring(sheetAnim, {
            toValue: 0,
            damping: 26,
            stiffness: 280,
            mass: 0.85,
            overshootClamping: true,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetAnim, {
          toValue: 0,
          damping: 26,
          stiffness: 280,
          mass: 0.85,
          overshootClamping: true,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  useEffect(() => {
    paletteKeyRef.current = paletteKey;
  }, [paletteKey]);

  useEffect(() => {
    artworkMapRef.current = artworkMap;
  }, [artworkMap]);

  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);

  useEffect(() => {
    modeKeyRef.current = modeKey;
  }, [modeKey]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    isRepeatRef.current = isRepeat;
  }, [isRepeat]);

  useEffect(() => {
    isShuffleRef.current = isShuffle;
  }, [isShuffle]);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    queueSourceRef.current = queueSourceLabel;
  }, [queueSourceLabel]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  const schedulePersistArtworkIndex = () => {
    if (artworkSaveTimerRef.current) clearTimeout(artworkSaveTimerRef.current);
    artworkSaveTimerRef.current = setTimeout(() => {
      AsyncStorage.setItem(ARTWORK_CACHE_KEY, JSON.stringify(artworkIndexRef.current)).catch(() => {});
    }, 900);
  };

  const ensureCoversDir = async () => {
    if (coversDirReadyRef.current || !COVERS_DIR) return;
    try {
      const info = await FileSystem.getInfoAsync(COVERS_DIR);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(COVERS_DIR, { intermediates: true });
      }
      coversDirReadyRef.current = true;
    } catch (e) {}
  };

  const persistCurrentSnapshot = (override = {}) => {
    if (!hydratedRef.current) return;
    const activeTrack = override.track !== undefined ? override.track : currentTrackRef.current;
    const activeQueue = override.queue ?? queueRef.current;
    writePersistedState({
      paletteKey: override.paletteKey ?? paletteKeyRef.current,
      modeKey: override.modeKey ?? modeKeyRef.current,
      playlists: override.playlists ?? playlistsRef.current,
      recentTrackIds: override.recentTrackIds ?? recentTrackIdsRef.current,
      lastTrackId: activeTrack ? activeTrack.id : null,
      lastTrackTitle: activeTrack ? activeTrack.title : null,
      lastTrackUri: activeTrack ? activeTrack.uri : null,
      lastPositionMs: override.positionMs ?? positionRef.current,
      lastSourceLabel: override.sourceLabel ?? queueSourceRef.current,
      lastQueueIds: Array.isArray(activeQueue) ? activeQueue.map((t) => t.id) : [],
      isRepeat: override.isRepeat ?? isRepeatRef.current,
      isShuffle: override.isShuffle ?? isShuffleRef.current,
    });
  };

  useEffect(() => {
    persistCurrentSnapshot();
  }, [paletteKey, modeKey, playlists, recentTrackIds, isRepeat, isShuffle, currentIndex, queueSourceLabel]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        persistCurrentSnapshot({ positionMs: positionRef.current });
        AsyncStorage.setItem(ARTWORK_CACHE_KEY, JSON.stringify(artworkIndexRef.current)).catch(() => {});
      } else if (nextState === 'active') {
        // Native-driver animations resume without resetting their current value.
      }
    });
    return () => {
      sub && sub.remove && sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!sleepEndTime) {
      setSleepRemainingSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((sleepEndTime - Date.now()) / 1000));
      setSleepRemainingSec(diff);
      if (diff <= 0) {
        setSleepEndTime(null);
        pausePlayback();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sleepEndTime]);

  const selectSleepTimer = (minutes) => {
    if (!minutes || minutes <= 0) {
      setSleepEndTime(null);
      setSleepRemainingSec(0);
    } else {
      setSleepEndTime(Date.now() + minutes * 60 * 1000);
    }
    setSleepModalVisible(false);
  };

  const fetchTrackArtwork = async (track) => {
    if (!track || !track.id) return;
    const id = String(track.id);

    if (artworkMapRef.current[id]) return;

    const cachedEntry = artworkIndexRef.current[id];
    if (cachedEntry === 'none') return;
    if (typeof cachedEntry === 'string' && cachedEntry.length > 0) {
      try {
        const info = await FileSystem.getInfoAsync(cachedEntry);
        if (info && info.exists) {
          setArtworkMap((prev) => {
            if (prev[id] === cachedEntry) return prev;
            const next = { ...prev, [id]: cachedEntry };
            artworkMapRef.current = next;
            return next;
          });
          return;
        }
      } catch (e) {}
    }

    if (artworkInFlightRef.current.has(id)) return;
    artworkInFlightRef.current.add(id);

    const commitArtworkUri = (uri) => {
      if (!uri) return;
      artworkIndexRef.current[id] = uri;
      schedulePersistArtworkIndex();
      setArtworkMap((prev) => {
        if (prev[id] === uri) return prev;
        const next = { ...prev, [id]: uri };
        artworkMapRef.current = next;
        return next;
      });
    };

    try {
      const info = await MediaLibrary.getAssetInfoAsync(id);
      const nativeArt =
        info?.artworkUri ||
        info?.thumbnailUri ||
        info?.albumArt ||
        (info?.localUri && /\.(jpg|jpeg|png|webp)$/i.test(info.localUri) ? info.localUri : null);

      if (nativeArt) {
        commitArtworkUri(nativeArt);
        return;
      }

      const sourceUri = info?.localUri || track.uri;
      if (sourceUri && typeof FileSystem.readAsStringAsync === 'function') {
        const b64Chunk = await FileSystem.readAsStringAsync(sourceUri, {
          encoding: FileSystem.EncodingType?.Base64 || 'base64',
          length: 262144,
          position: 0,
        }).catch(() => null);

        if (b64Chunk) {
          const bytes = base64ToBytes(b64Chunk);
          const payload = extractEmbeddedCoverPayload(bytes);
          if (payload && payload.base64) {
            await ensureCoversDir();
            if (COVERS_DIR && typeof FileSystem.writeAsStringAsync === 'function') {
              const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
              const destPath = `${COVERS_DIR}cover_${safeId}.${payload.ext}`;
              await FileSystem.writeAsStringAsync(destPath, payload.base64, {
                encoding: FileSystem.EncodingType?.Base64 || 'base64',
              });
              commitArtworkUri(destPath);
              return;
            }
          }
        }
      }

      artworkIndexRef.current[id] = 'none';
      schedulePersistArtworkIndex();
    } catch (e) {
    } finally {
      artworkInFlightRef.current.delete(id);
    }
  };

  const ensureNotificationSetup = async () => {
    if (!TrackPlayer) return false;
    if (notifReadyRef.current) return true;
    try {
      await TrackPlayer.setupPlayer({
        autoHandleInterruptions: false,
      });
      // TrackPlayer is used only as Android's media-session/notification
      // controller. expo-av remains the only audible player.
      if (typeof TrackPlayer.setVolume === 'function') {
        await TrackPlayer.setVolume(0).catch(() => {});
      }
      if (typeof TrackPlayer.pause === 'function') {
        await TrackPlayer.pause().catch(() => {});
      }
      lastNotifStateRef.current = 'paused';
      if (TP_Capability) {
        await TrackPlayer.updateOptions({
          capabilities: [
            TP_Capability.Play,
            TP_Capability.Pause,
            TP_Capability.SkipToNext,
            TP_Capability.SkipToPrevious,
            TP_Capability.SeekTo,
          ],
          compactCapabilities: [
            TP_Capability.Play,
            TP_Capability.Pause,
            TP_Capability.SkipToNext,
          ],
          notificationCapabilities: [
            TP_Capability.Play,
            TP_Capability.Pause,
            TP_Capability.SkipToNext,
            TP_Capability.SkipToPrevious,
            TP_Capability.SeekTo,
          ],
          // A lower update rate avoids unnecessary Android media-session refreshes.
          progressUpdateEventInterval: 5,
        });
      }
      notifReadyRef.current = true;
      return true;
    } catch (e) {
      if (String(e?.message || '').includes('already been initialized')) {
        notifReadyRef.current = true;
        return true;
      }
      return false;
    }
  };

  const syncNotificationProgress = async (posMs, durMs) => {
    if (!TrackPlayer || !notifReadyRef.current) return;
    const now = Date.now();
    if (now - lastNotifProgressSyncRef.current < 1200) return;
    lastNotifProgressSyncRef.current = now;
    try {
      if (typeof TrackPlayer.seekTo === 'function' && typeof posMs === 'number') {
        await TrackPlayer.seekTo(Math.max(0, posMs / 1000)).catch(() => {});
      }
    } catch (e) {}
  };

  const syncNotificationSession = (
    track,
    playing,
    forceReloadTrack = false,
    posMs = null,
    durMs = null
  ) => {
    if (!TrackPlayer) return Promise.resolve();

    const syncSeq = ++notificationSyncSeqRef.current;

    const runSync = async () => {
      // Ignore obsolete updates that were waiting behind a slower native call.
      if (syncSeq !== notificationSyncSeqRef.current) return;

      try {
        const ok = await ensureNotificationSetup();
        if (!ok || syncSeq !== notificationSyncSeqRef.current) return;

        const activeTrack = track || currentTrackRef.current;
        const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
        const resolvedDurMs = durMs ?? durationRef.current ?? activeTrack?.durationMs ?? 0;
        const resolvedPosMs = posMs ?? positionRef.current ?? 0;

        if (activeTrack) {
          const art = artworkMapRef.current[activeTrack.id];
          const safeArtwork = typeof art === 'string' && art.length > 0 ? art : undefined;
          const sessionTrackId = `${activeTrack.id}_${activeMode.key}`;

          if (
            (forceReloadTrack || lastLoadedNotifTrackIdRef.current !== sessionTrackId) &&
            typeof TrackPlayer.load === 'function'
          ) {
            await TrackPlayer.load({
              id: sessionTrackId,
              url: activeTrack.uri,
              title: activeTrack.title,
              artist: `CloudBeat • ${activeMode.label}`,
              artwork: safeArtwork,
              duration: resolvedDurMs > 0 ? resolvedDurMs / 1000 : 1,
            }).catch(() => {});
            lastLoadedNotifTrackIdRef.current = sessionTrackId;
            lastNotifStateRef.current = null;
          } else if (
            forceReloadTrack &&
            typeof TrackPlayer.updateNowPlayingMetadata === 'function'
          ) {
            await TrackPlayer.updateNowPlayingMetadata({
              title: activeTrack.title,
              artist: `CloudBeat • ${activeMode.label}`,
              artwork: safeArtwork,
              duration: resolvedDurMs > 0 ? resolvedDurMs / 1000 : 1,
            }).catch(() => {});
          }
        }

        // A newer event may have arrived while native metadata was updating.
        if (syncSeq !== notificationSyncSeqRef.current) return;

        if (typeof TrackPlayer.seekTo === 'function' && typeof resolvedPosMs === 'number') {
          await TrackPlayer.seekTo(Math.max(0, resolvedPosMs / 1000)).catch(() => {});
        }

        if (syncSeq !== notificationSyncSeqRef.current) return;

        // TrackPlayer is a muted media-session controller; expo-av is the
        // only audible player. Do not poll getPlaybackState here: Android can
        // briefly report transient Ready/Buffering states while refreshing a
        // media session, which can cause redundant play/pause commands and
        // visible icon flicker in the notification shade.
        const desiredState = playing ? 'playing' : 'paused';

        if (lastNotifStateRef.current !== desiredState) {
          if (playing && typeof TrackPlayer.play === 'function') {
            await TrackPlayer.play();
          } else if (!playing && typeof TrackPlayer.pause === 'function') {
            await TrackPlayer.pause();
          }

          // Record the command that actually completed. If a newer request
          // arrived meanwhile, it is queued next and will reconcile from here.
          lastNotifStateRef.current = desiredState;
        }
      } catch (e) {
        // Notification controls must never interrupt audio playback.
      }
    };

    const queuedSync = notificationSyncQueueRef.current
      .catch(() => {})
      .then(runSync);

    notificationSyncQueueRef.current = queuedSync.catch(() => {});
    return queuedSync;
  };

  const unloadActiveSound = async () => {
    const prevSound = soundRef.current;
    soundRef.current = null;
    setSound(null);
    if (prevSound) {
      try {
        prevSound.setOnPlaybackStatusUpdate(null);
      } catch (e) {}
      try {
        await prevSound.stopAsync();
      } catch (e) {}
      try {
        await prevSound.unloadAsync();
      } catch (e) {}
    }
  };

  const pausePlayback = async () => {
    if (pauseInFlightRef.current) return;
    pauseInFlightRef.current = true;
    // Cancel a track load that has not attached its Sound object yet.
    playbackSessionSeqRef.current += 1;
    try {
      const currentSnd = soundRef.current;
      if (currentSnd) {
        const status = await currentSnd.getStatusAsync().catch(() => null);
        if (status && status.isLoaded) {
          if (typeof status.positionMillis === 'number') {
            positionRef.current = status.positionMillis;
            setPosition(status.positionMillis);
          }
          if (status.isPlaying) {
            await currentSnd.pauseAsync();
          }
        }
      }

      setIsPlaying(false);
      isPlayingRef.current = false;
      persistCurrentSnapshot({ positionMs: positionRef.current });
      await syncNotificationSession(
        currentTrackRef.current,
        false,
        false,
        positionRef.current,
        durationRef.current
      );
    } catch (e) {
      Alert.alert('Ошибка паузы', e?.message || String(e));
    } finally {
      pauseInFlightRef.current = false;
    }
  };

  const resumePlayback = async () => {
    if (resumeInFlightRef.current) return;
    resumeInFlightRef.current = true;
    try {
      const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
      const currentSnd = soundRef.current;

      if (!currentSnd) {
        if (queueRef.current.length > 0) {
          const idx = currentIndexRef.current >= 0 ? currentIndexRef.current : 0;
          await playFromQueue(idx, queueRef.current, queueSourceRef.current, positionRef.current);
        } else if (tracksRef.current.length > 0) {
          await playFromQueue(0, tracksRef.current, 'Все треки', 0);
        }
        return;
      }

      const status = await currentSnd.getStatusAsync().catch(() => null);
      if (!status || !status.isLoaded) {
        // A sound object can become unloaded during a track switch.
        if (queueRef.current.length > 0) {
          const idx = currentIndexRef.current >= 0 ? currentIndexRef.current : 0;
          await playFromQueue(idx, queueRef.current, queueSourceRef.current, positionRef.current);
        }
        return;
      }

      if (!status.isPlaying) {
        await currentSnd.setRateAsync(activeMode.rate, false).catch(() => {});
        await currentSnd.playAsync();
      }

      setIsPlaying(true);
      isPlayingRef.current = true;
      await syncNotificationSession(
        currentTrackRef.current,
        true,
        false,
        status.positionMillis || positionRef.current,
        status.durationMillis || durationRef.current
      );
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e?.message || String(e));
    } finally {
      resumeInFlightRef.current = false;
    }
  };

  const togglePlay = async () => {
    if (toggleInFlightRef.current) return;
    toggleInFlightRef.current = true;
    try {
      const currentSnd = soundRef.current;
      if (!currentSnd) {
        if (queueRef.current.length > 0) {
          const idx = currentIndexRef.current >= 0 ? currentIndexRef.current : 0;
          await playFromQueue(idx, queueRef.current, queueSourceRef.current, positionRef.current);
        } else if (tracksRef.current.length > 0) {
          await playFromQueue(0, tracksRef.current, 'Все треки', 0);
        } else {
          setTab('library');
        }
        return;
      }

      const status = await currentSnd.getStatusAsync().catch(() => null);
      const currentlyPlaying =
        status && status.isLoaded ? Boolean(status.isPlaying) : isPlayingRef.current;

      if (currentlyPlaying) {
        await pausePlayback();
      } else {
        await resumePlayback();
      }
    } finally {
      toggleInFlightRef.current = false;
    }
  };

  const getNextIndex = (q, curr) => {
    if (!q || q.length === 0) return -1;
    if (isShuffleRef.current && q.length > 1) {
      let rnd = curr;
      while (rnd === curr) {
        rnd = Math.floor(Math.random() * q.length);
      }
      return rnd;
    }
    return curr + 1 < q.length ? curr + 1 : 0;
  };

  const playNextTrack = () => {
    const q = queueRef.current;
    if (!q || q.length === 0) return;
    const nextIdx = getNextIndex(q, currentIndexRef.current);
    if (nextIdx >= 0) {
      playFromQueue(nextIdx, q, queueSourceRef.current, 0);
    }
  };

  const playPrevTrack = () => {
    const q = queueRef.current;
    if (!q || q.length === 0) return;
    const prevIdx = currentIndexRef.current - 1 >= 0 ? currentIndexRef.current - 1 : q.length - 1;
    playFromQueue(prevIdx, q, queueSourceRef.current, 0);
  };

  const seekFromRemoteSeconds = async (sec) => {
    const ms = Math.max(0, Math.floor(sec * 1000));
    setPosition(ms);
    positionRef.current = ms;
    if (soundRef.current) {
      await soundRef.current.setPositionAsync(ms).catch(() => {});
    }
    persistCurrentSnapshot({ positionMs: ms });
    await syncNotificationSession(
      currentTrackRef.current,
      isPlayingRef.current,
      false,
      ms,
      durationRef.current
    );
  };

  useEffect(() => {
    // The registered TrackPlayer playback service owns remote media-button
    // events. Registering the same events here as well caused duplicate
    // play/pause/skip commands when Android delivered one media-button press.
    remoteController.play = () => resumePlayback();
    remoteController.pause = () => pausePlayback();
    remoteController.next = () => playNextTrack();
    remoteController.prev = () => playPrevTrack();
    remoteController.seek = (sec) => seekFromRemoteSeconds(sec);

    return () => {
      remoteController.play = async () => {};
      remoteController.pause = async () => {};
      remoteController.next = () => {};
      remoteController.prev = () => {};
      remoteController.seek = async (_sec) => {};
    };
  }, []);

  const addTrackToQueueEnd = (track) => {
    if (!track) return;
    const currentQ = queueRef.current || [];
    const nextQ = [...currentQ, track];
    setQueue(nextQ);
    queueRef.current = nextQ;
    persistCurrentSnapshot({ queue: nextQ });
    Alert.alert('Добавлено в очередь', `«${track.title}» добавлен в конец очереди.`);
  };

  const playTrackNextInQueue = (track) => {
    if (!track) return;
    const currentQ = queueRef.current || [];
    const currIdx = currentIndexRef.current;

    if (currentQ.length === 0 || currIdx < 0) {
      playFromQueue(0, [track], 'Очередь', 0);
      return;
    }

    const insertAt = Math.min(currIdx + 1, currentQ.length);
    const nextQ = [
      ...currentQ.slice(0, insertAt),
      track,
      ...currentQ.slice(insertAt),
    ];
    setQueue(nextQ);
    queueRef.current = nextQ;
    persistCurrentSnapshot({ queue: nextQ });
    Alert.alert('Будет следующим', `«${track.title}» поставлен следующим в очереди.`);
  };

  const removeTrackFromQueue = (indexToRemove) => {
    const currentQ = queueRef.current || [];
    if (indexToRemove < 0 || indexToRemove >= currentQ.length) return;
    const currIdx = currentIndexRef.current;
    if (indexToRemove === currIdx) {
      Alert.alert('Нельзя удалить', 'Нельзя удалить трек, который сейчас играет.');
      return;
    }
    const nextQ = currentQ.filter((_, idx) => idx !== indexToRemove);
    const nextIdx = indexToRemove < currIdx ? currIdx - 1 : currIdx;
    setQueue(nextQ);
    queueRef.current = nextQ;
    setQueueMoveIndex(null);
    setCurrentIndex(nextIdx);
    currentIndexRef.current = nextIdx;
    persistCurrentSnapshot({ queue: nextQ });
  };

  const moveQueueTrack = (fromIndex, direction) => {
    const currentQ = [...(queueRef.current || [])];
    const currentIdx = currentIndexRef.current;
    const toIndex = fromIndex + direction;

    if (
      fromIndex < 0 ||
      fromIndex >= currentQ.length ||
      toIndex < 0 ||
      toIndex >= currentQ.length ||
      fromIndex === currentIdx ||
      toIndex === currentIdx
    ) {
      return;
    }

    const [movedTrack] = currentQ.splice(fromIndex, 1);
    currentQ.splice(toIndex, 0, movedTrack);

    let nextCurrentIndex = currentIdx;
    if (fromIndex < currentIdx && toIndex > currentIdx) nextCurrentIndex -= 1;
    else if (fromIndex > currentIdx && toIndex < currentIdx) nextCurrentIndex += 1;

    setQueue(currentQ);
    queueRef.current = currentQ;
    setCurrentIndex(nextCurrentIndex);
    currentIndexRef.current = nextCurrentIndex;
    setQueueMoveIndex(toIndex);
    persistCurrentSnapshot({ queue: currentQ });
  };

  useEffect(() => {
    return () => {
      playbackSessionSeqRef.current += 1;
      persistCurrentSnapshot({ positionMs: positionRef.current });
      unloadActiveSound().catch(() => {});
    };
  }, []);

  const loadLocalTracks = async (savedSnapshot = null) => {
    setLoadingTracks(true);
    setPermissionDenied(false);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(false);
      if (!perm || !perm.granted) {
        setPermissionDenied(true);
        setLoadingTracks(false);
        return;
      }

      let after;
      let hasMore = true;

      const assets = [];
      const seenAssets = new Set();

      while (hasMore) {
        const page = await MediaLibrary.getAssetsAsync({
          mediaType: MediaLibrary.MediaType.audio,
          first: 500,
          sortBy: [MediaLibrary.SortBy.default],
          ...(after ? { after } : {}),
        });

        for (const asset of page.assets || []) {
          const id = String(asset.id);

          if (!seenAssets.has(id)) {
            seenAssets.add(id);
            assets.push(asset);
          }
        }

        hasMore = Boolean(
          page.hasNextPage &&
          page.endCursor &&
          page.endCursor !== after
        );

        after = page.endCursor;
      }

      const media = { assets };

      const list = (media?.assets || []).map((asset) => ({
        id: String(asset.id),
        title: (asset.filename || 'Без названия').replace(/\.[^/.]+$/, ''),
        uri: asset.uri,
        durationMs: (asset.duration || 0) * 1000,
      }));

      setTracks(list);
      tracksRef.current = list;

      const snap = savedSnapshot || savedRestoreRef.current;
      if (snap && (snap.lastTrackId || snap.lastTrackTitle) && list.length > 0) {
        const mapById = new Map(list.map((t) => [t.id, t]));
        const restoredQueue = (snap.lastQueueIds || [])
          .map((id) => mapById.get(String(id)))
          .filter(Boolean);
        const finalQueue = restoredQueue.length > 0 ? restoredQueue : list;

        let foundIdx = snap.lastTrackId
          ? finalQueue.findIndex((t) => t.id === String(snap.lastTrackId))
          : -1;
        if (foundIdx < 0 && snap.lastTrackTitle) {
          foundIdx = finalQueue.findIndex((t) => t.title === snap.lastTrackTitle);
        }

        if (foundIdx >= 0) {
          const restoredTrack = finalQueue[foundIdx];
          const savedPos =
            typeof snap.lastPositionMs === 'number' && snap.lastPositionMs > 0
              ? snap.lastPositionMs
              : 0;
          currentTrackRef.current = restoredTrack;
          setQueue(finalQueue);
          queueRef.current = finalQueue;
          setCurrentIndex(foundIdx);
          currentIndexRef.current = foundIdx;
          const label = snap.lastSourceLabel || 'Все треки';
          setQueueSourceLabel(label);
          queueSourceRef.current = label;
          setPosition(savedPos);
          positionRef.current = savedPos;
          const dur = restoredTrack.durationMs || 0;
          setDuration(dur);
          durationRef.current = dur;
          await fetchTrackArtwork(restoredTrack);
          await syncNotificationSession(restoredTrack, false, true, savedPos, dur);
          savedRestoreRef.current = null;
          setLoadingTracks(false);
          return;
        }
      }

      if (queueRef.current.length === 0 && list.length > 0) {
        setQueue(list);
        queueRef.current = list;
        setQueueSourceLabel('Все треки');
        queueSourceRef.current = 'Все треки';
      }
    } catch (e) {}
    setLoadingTracks(false);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (Audio && typeof Audio.setAudioModeAsync === 'function') {
          await Audio.setAudioModeAsync({
            allowsRecordingIOS: false,
            staysActiveInBackground: true,
            playsInSilentModeIOS: true,
            shouldDuckAndroid: true,
          }).catch(() => {});
        }
        await ensureNotificationSetup().catch(() => {});

        try {
          const rawArtIndex = await AsyncStorage.getItem(ARTWORK_CACHE_KEY);
          if (rawArtIndex) {
            const parsedIndex = JSON.parse(rawArtIndex);
            if (parsedIndex && typeof parsedIndex === 'object') {
              artworkIndexRef.current = parsedIndex;
              const initialReadyMap = {};
              Object.keys(parsedIndex).forEach((k) => {
                const val = parsedIndex[k];
                if (typeof val === 'string' && val !== 'none' && val.startsWith('file://')) {
                  initialReadyMap[k] = val;
                }
              });
              if (mounted && Object.keys(initialReadyMap).length > 0) {
                setArtworkMap(initialReadyMap);
                artworkMapRef.current = initialReadyMap;
              }
            }
          }
        } catch (e) {}

        const saved = await readPersistedState();
        if (!mounted) return;
        if (saved && typeof saved === 'object') {
          savedRestoreRef.current = saved;
          if (saved.paletteKey) {
            setPaletteKey(saved.paletteKey);
            paletteKeyRef.current = saved.paletteKey;
          }
          if (saved.modeKey) {
            setModeKey(saved.modeKey);
            modeKeyRef.current = saved.modeKey;
          }
          if (Array.isArray(saved.playlists) && saved.playlists.length > 0) {
            setPlaylists(saved.playlists);
            playlistsRef.current = saved.playlists;
          }
          if (Array.isArray(saved.recentTrackIds)) {
            const cleanIds = saved.recentTrackIds.map(String).slice(0, 15);
            setRecentTrackIds(cleanIds);
            recentTrackIdsRef.current = cleanIds;
          } else if (saved.lastTrackId) {
            const seedRecent = [String(saved.lastTrackId)];
            setRecentTrackIds(seedRecent);
            recentTrackIdsRef.current = seedRecent;
          }
          if (typeof saved.isRepeat === 'boolean') {
            setIsRepeat(saved.isRepeat);
            isRepeatRef.current = saved.isRepeat;
          }
          if (typeof saved.isShuffle === 'boolean') {
            setIsShuffle(saved.isShuffle);
            isShuffleRef.current = saved.isShuffle;
          }
        }
        await loadLocalTracks(saved);

        if (mounted) {
          hydratedRef.current = true;
          setLibraryReady(true);
        }
      } catch (e) {
        hydratedRef.current = true;
        setLibraryReady(true);
        setLoadingTracks(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const onPlaybackStatusUpdate = (status) => {
    if (!status || !status.isLoaded) return;
    if (status.isPlaying !== isPlayingRef.current) {
      setIsPlaying(status.isPlaying);
      isPlayingRef.current = status.isPlaying;
      // Only mirror state here. Reloading the notification item on every
      // play/pause transition can race with remote-control events.
      syncNotificationSession(
        currentTrackRef.current,
        status.isPlaying,
        false,
        status.positionMillis || 0,
        status.durationMillis || durationRef.current || 0
      ).catch(() => {});
    }
    const dur = status.durationMillis || 0;
    if (dur > 0 && dur !== durationRef.current) {
      setDuration(dur);
      durationRef.current = dur;
    }

    if (!isSeekingRef.current) {
      const pos = status.positionMillis || 0;
      positionRef.current = pos;
      setPosition(pos);

      if (status.isPlaying) {
        syncNotificationProgress(pos, dur);
      }

      const now = Date.now();
      if (now - lastSavedTickRef.current >= 3000) {
        lastSavedTickRef.current = now;
        persistCurrentSnapshot({ positionMs: pos });
      }
    }
    if (status.didJustFinish) {
      if (isRepeatRef.current) {
        const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
        const finishedSound = soundRef.current;
        if (finishedSound) {
          finishedSound
            .setPositionAsync(0)
            .then(() => finishedSound.setRateAsync(activeMode.rate, false))
            .then(() => finishedSound.playAsync())
            .catch(() => {});
        }
      } else {
        setTimeout(() => {
          try {
            playNextTrack();
          } catch (e) {}
        }, 0);
      }
    }
  };

  const playFromQueue = (
    index,
    customQueue = null,
    sourceLabel = null,
    startPositionMs = 0
  ) => {
    const targetQueue = customQueue || queueRef.current;
    if (!targetQueue || index < 0 || index >= targetQueue.length) {
      return Promise.resolve();
    }

    const sessionId = ++playbackSessionSeqRef.current;

    const run = async () => {
      let newSound = null;
      try {
        // A queued operation always unloads the previous sound before creating
        // another one. This prevents short overlaps when users tap quickly.
        await unloadActiveSound();
        if (sessionId !== playbackSessionSeqRef.current) return;

        const track = targetQueue[index];
        const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
        const resolvedSource = sourceLabel || queueSourceRef.current || 'Все треки';
        const initialPos = Math.max(0, Number(startPositionMs) || 0);
        const nextRecent = recordRecentTrack(track.id);

        currentTrackRef.current = track;
        setQueue(targetQueue);
        queueRef.current = targetQueue;
        setQueueSourceLabel(resolvedSource);
        queueSourceRef.current = resolvedSource;
        setCurrentIndex(index);
        currentIndexRef.current = index;
        setPosition(initialPos);
        positionRef.current = initialPos;

        const initialDur = track.durationMs || 0;
        setDuration(initialDur);
        durationRef.current = initialDur;

        await fetchTrackArtwork(track);
        if (sessionId !== playbackSessionSeqRef.current) return;

        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          staysActiveInBackground: true,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
        });

        if (sessionId !== playbackSessionSeqRef.current) return;

        // Create paused, attach the reference immediately, configure it, then
        // start exactly once. `shouldPlay: true` used to start audio before
        // soundRef was assigned, leaving a race where another command could
        // create a second active sound.
        const created = await Audio.Sound.createAsync(
          { uri: track.uri },
          {
            shouldPlay: false,
            positionMillis: initialPos,
            rate: activeMode.rate,
            shouldCorrectPitch: false,
            progressUpdateIntervalMillis: 500,
          },
          onPlaybackStatusUpdate
        );
        newSound = created.sound;

        if (sessionId !== playbackSessionSeqRef.current) {
          await newSound.unloadAsync().catch(() => {});
          return;
        }

        soundRef.current = newSound;
        setSound(newSound);

        if (initialPos > 0) {
          await newSound.setPositionAsync(initialPos);
        }
        await newSound.setRateAsync(activeMode.rate, false);

        if (sessionId !== playbackSessionSeqRef.current) {
          if (soundRef.current === newSound) {
            soundRef.current = null;
            setSound(null);
          }
          await newSound.unloadAsync().catch(() => {});
          return;
        }

        await newSound.playAsync();

        if (sessionId !== playbackSessionSeqRef.current) {
          if (soundRef.current === newSound) {
            soundRef.current = null;
            setSound(null);
          }
          await newSound.stopAsync().catch(() => {});
          await newSound.unloadAsync().catch(() => {});
          return;
        }

        setIsPlaying(true);
        isPlayingRef.current = true;
        lastSavedTickRef.current = Date.now();

        persistCurrentSnapshot({
          track,
          queue: targetQueue,
          sourceLabel: resolvedSource,
          positionMs: initialPos,
          recentTrackIds: nextRecent,
        });

        await syncNotificationSession(track, true, true, initialPos, initialDur);
      } catch (e) {
        if (newSound && soundRef.current === newSound) {
          soundRef.current = null;
          setSound(null);
          await newSound.stopAsync().catch(() => {});
          await newSound.unloadAsync().catch(() => {});
        }
        if (sessionId === playbackSessionSeqRef.current) {
          setIsPlaying(false);
          isPlayingRef.current = false;
          Alert.alert('Ошибка воспроизведения', e?.message || String(e));
        }
      }
    };

    const queued = playbackQueueRef.current
      .catch(() => {})
      .then(run);
    playbackQueueRef.current = queued.catch(() => {});
    return queued;
  };

  const seekBySeconds = async (deltaSec) => {
    if (!soundRef.current) return;
    try {
      const status = await soundRef.current.getStatusAsync();
      if (!status.isLoaded) return;
      const maxPos = status.durationMillis || durationRef.current || 0;
      const target = Math.max(0, Math.min(maxPos, (status.positionMillis || 0) + deltaSec * 1000));
      await soundRef.current.setPositionAsync(target);
      setPosition(target);
      positionRef.current = target;
      persistCurrentSnapshot({ positionMs: target });
      await syncNotificationSession(
        currentTrackRef.current,
        isPlayingRef.current,
        false,
        target,
        maxPos
      );
    } catch (e) {
      Alert.alert('Ошибка перемотки', e?.message || String(e));
    }
  };

  const handleSeekComplete = async (valueMs) => {
    const target = Math.max(0, Math.min(durationRef.current || valueMs, Number(valueMs) || 0));
    setPosition(target);
    positionRef.current = target;

    if (soundRef.current) {
      try {
        // Keep playback-status callbacks from writing an old position over the
        // thumb while the native seek is still in progress.
        isSeekingRef.current = true;
        setIsSeeking(true);
        await soundRef.current.setPositionAsync(target);
        const settled = await soundRef.current.getStatusAsync().catch(() => null);
        const finalPosition =
          settled && settled.isLoaded && typeof settled.positionMillis === 'number'
            ? settled.positionMillis
            : target;

        positionRef.current = finalPosition;
        setPosition(finalPosition);
        persistCurrentSnapshot({ positionMs: finalPosition });
        await syncNotificationSession(
          currentTrackRef.current,
          isPlayingRef.current,
          false,
          finalPosition,
          durationRef.current
        );
      } catch (e) {
        Alert.alert('Ошибка перемотки', e?.message || String(e));
      } finally {
        // Let the just-completed native status update settle before unlocking.
        isSeekingRef.current = false;
        setIsSeeking(false);
      }
    } else {
      persistCurrentSnapshot({ positionMs: target });
      isSeekingRef.current = false;
      setIsSeeking(false);
    }
  };

  const handleSelectMode = async (nextMode) => {
    setModeKey(nextMode.key);
    modeKeyRef.current = nextMode.key;
    persistCurrentSnapshot({ modeKey: nextMode.key, positionMs: 0 });

    const activeTrack = currentTrackRef.current;
    if (activeTrack) {
      lastLoadedNotifTrackIdRef.current = null;
      await playFromQueue(
        currentIndexRef.current >= 0 ? currentIndexRef.current : 0,
        queueRef.current.length > 0 ? queueRef.current : [activeTrack],
        queueSourceRef.current,
        0
      );
    } else if (soundRef.current) {
      try {
        await soundRef.current.setRateAsync(nextMode.rate, false);
      } catch (e) {}
    }
  };

  const toggleRepeat = () => {
    setIsRepeat((prev) => {
      const next = !prev;
      isRepeatRef.current = next;
      return next;
    });
  };

  const toggleShuffle = () => {
    setIsShuffle((prev) => {
      const next = !prev;
      isShuffleRef.current = next;
      return next;
    });
  };

  const createPlaylist = () => {
    const trimmed = newPlaylistName.trim();
    if (!trimmed) {
      Alert.alert('Введите название', 'Придумайте название для нового плейлиста.');
      return;
    }
    const created = {
      id: 'pl_' + Date.now(),
      name: trimmed,
      trackIds: [],
    };
    setPlaylists((prev) => {
      const next = [...prev, created];
      playlistsRef.current = next;
      return next;
    });
    setNewPlaylistName('');
    setActivePlaylistId(created.id);
  };

  const toggleTrackInPlaylist = (playlistId, trackId) => {
    setPlaylists((prev) => {
      const next = prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.trackIds.includes(trackId);
        return {
          ...pl,
          trackIds: exists ? pl.trackIds.filter((id) => id !== trackId) : [...pl.trackIds, trackId],
        };
      });
      playlistsRef.current = next;
      return next;
    });
  };

  const playPlaylist = (playlist, shuffled = false) => {
    const mapById = new Map(tracks.map((t) => [t.id, t]));
    const list = (playlist.trackIds || []).map((id) => mapById.get(id)).filter(Boolean);
    if (list.length === 0) {
      Alert.alert('Плейлист пуст', 'Добавьте в него треки из вкладки «Треки».');
      return;
    }
    const label = `Плейлист: ${playlist.name}`;
    if (shuffled) {
      setIsShuffle(true);
      isShuffleRef.current = true;
      const rndIdx = Math.floor(Math.random() * list.length);
      playFromQueue(rndIdx, list, label, 0);
    } else {
      playFromQueue(0, list, label, 0);
    }
  };

  const invalidateArtwork = React.useCallback((id, failedUri) => {
    if (!id || !failedUri) return;

    const key = String(id);

    if (
      artworkMapRef.current[key] !== failedUri &&
      artworkIndexRef.current[key] !== failedUri
    ) {
      return;
    }

    const nextMap = { ...artworkMapRef.current };

    if (nextMap[key] === failedUri) {
      delete nextMap[key];
    }

    artworkMapRef.current = nextMap;
    setArtworkMap(nextMap);

    if (artworkIndexRef.current[key] === failedUri) {
      delete artworkIndexRef.current[key];
      schedulePersistArtworkIndex();
    }
  }, []);

  const addTracksToPlaylist = React.useCallback(
    (playlistId, selectedIds, newName = '') => {
      if (!hydratedRef.current) {
        return {
          ok: false,
          message: 'Дождитесь загрузки медиатеки.',
        };
      }

      const ids = Array.from(
        new Set(Array.from(selectedIds || [], String))
      );

      if (!ids.length) {
        return {
          ok: false,
          message: 'Выберите хотя бы один трек.',
        };
      }

      const previous = playlistsRef.current;

      let target;
      let next;

      const trimmedName = newName.trim();

      if (trimmedName) {
        target = {
          id:
            'pl_' +
            Date.now() +
            '_' +
            Math.random().toString(36).slice(2, 8),
          name: trimmedName,
          trackIds: [],
        };
      } else {
        target = previous.find((p) => p.id === playlistId);
      }

      if (!target) {
        return {
          ok: false,
          message: 'Плейлист не найден.',
        };
      }

      const existing = new Set(
        (target.trackIds || []).map(String)
      );

      const addedIds = ids.filter((id) => !existing.has(id));

      const updated = {
        ...target,
        trackIds: [
          ...(target.trackIds || []),
          ...addedIds,
        ],
      };

      if (trimmedName) {
        next = [...previous, updated];
      } else {
        next = previous.map((p) =>
          p.id === target.id ? updated : p
        );
      }

      if (addedIds.length || trimmedName) {
        playlistsRef.current = next;
        setPlaylists(next);
      }

      // The existing playlists-dependent persistence effect writes
      // one complete snapshot, not one write per selected track.

      return {
        ok: true,
        playlistId: target.id,
        playlistName: target.name,
        added: addedIds.length,
        duplicates: ids.length - addedIds.length,
      };
    },
    []
  );

  const changeTab = (nextTab) => {
    if (nextTab !== 'library') {
      changeSelectionMode(false);
    }

    setTab(nextTab);
  };

  const changePalette = (key) => {
    paletteKeyRef.current = key;
    setPaletteKey(key);
    setPaletteModalVisible(false);
  };

  const startSeeking = () => {
    isSeekingRef.current = true;
    setIsSeeking(true);
  };

  const updateSeekValue = (value) => {
    const maximum = durationRef.current || value;

    const nextPosition = Math.max(
      0,
      Math.min(maximum, Number(value) || 0)
    );

    positionRef.current = nextPosition;
    setPosition(nextPosition);
  };

  const stableFetchArtwork = React.useCallback((track) => {
    return fetchTrackArtwork(track);
  }, []);

  const stablePlayFromQueue = React.useCallback(
    (...args) => playFromQueue(...args),
    []
  );

  return (
    <CloudBeatView
      app={{
        COLORS,
        PALETTES,
        MODES,
        SLEEP_OPTIONS,
        SCREEN_HEIGHT,
        formatTime,

        tab,
        changeTab,

        paletteKey,
        paletteModalVisible,
        setPaletteModalVisible,
        changePalette,

        libraryReady,
        loadingTracks,
        permissionDenied,
        tracks,
        recentTrackIds,

        searchQuery,
        setSearchQuery,

        playlists,
        activePlaylistId,
        setActivePlaylistId,
        playlistSearchQuery,
        setPlaylistSearchQuery,
        newPlaylistName,
        setNewPlaylistName,

        artworkMap,
        invalidateArtwork,
        fetchTrackArtwork: stableFetchArtwork,

        currentTrack,
        currentIndex,
        currentMode,
        modeKey,
        isPlaying,
        position,
        duration,

        queue,
        queueMoveIndex,
        queueSourceLabel,
        setQueueMoveIndex,

        isRepeat,
        isShuffle,

        sleepEndTime,
        sleepRemainingSec,
        sleepModalVisible,
        setSleepModalVisible,
        selectSleepTimer,

        pickerTrack,
        setPickerTrack,

        fullPlayerVisible,
        sheetTab,
        setSheetTab,
        sheetAnim,

        miniPlayerAnim,
        miniPlayerMounted,
        shouldShowMiniPlayer,

        miniPanResponder,
        sheetDragPanResponder,

        selectionActive,
        changeSelectionMode,

        openFullPlayer,
        closeFullPlayer,

        loadLocalTracks,

        playFromQueue: stablePlayFromQueue,
        playNextTrack,
        playPrevTrack,
        togglePlay,
        toggleRepeat,
        toggleShuffle,

        seekBySeconds,
        startSeeking,
        updateSeekValue,
        handleSeekComplete,
        handleSelectMode,

        createPlaylist,
        playPlaylist,
        toggleTrackInPlaylist,
        addTracksToPlaylist,

        addTrackToQueueEnd,
        playTrackNextInQueue,
        removeTrackFromQueue,
        moveQueueTrack,
      }}
    />
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <CloudBeatApp />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

registerRootComponent(App);

export default App;
