import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  Animated,
  Easing,
  Image,
  Dimensions,
  ScrollView,
  AppState,
  PanResponder,
  BackHandler,
} from 'react-native';
import { registerRootComponent } from 'expo';
import { Audio } from 'expo-av';
import * as MediaLibrary from 'expo-media-library';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';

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

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={errorStyles.container}>
          <Text style={errorStyles.title}>Ошибка запуска CloudBeat Player</Text>
          <Text style={errorStyles.message}>
            {String(this.state.error?.message || this.state.error || 'Неизвестная ошибка')}
          </Text>
          <TouchableOpacity
            style={errorStyles.btn}
            onPress={() => this.setState({ error: null })}
          >
            <Text style={errorStyles.btnText}>Повторить</Text>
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

function MarqueeTitle({ text, style, active = true }) {
  const [containerWidth, setContainerWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;

  const overflow = Math.max(0, textWidth - containerWidth);

  useEffect(() => {
    scrollX.stopAnimation();
    scrollX.setValue(0);

    if (!active || overflow <= 6) {
      return undefined;
    }

    const duration = Math.min(9000, Math.max(2200, overflow * 28));
    let cancelled = false;

    const runCycle = () => {
      if (cancelled) return;
      Animated.sequence([
        Animated.delay(900),
        Animated.timing(scrollX, {
          toValue: -overflow,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(900),
        Animated.timing(scrollX, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished && !cancelled) {
          runCycle();
        }
      });
    };

    runCycle();

    return () => {
      cancelled = true;
      scrollX.stopAnimation();
    };
  }, [text, overflow, active, scrollX]);

  return (
    <View
      style={{ overflow: 'hidden', width: '100%' }}
      onLayout={(e) => {
        const w = e?.nativeEvent?.layout?.width || 0;
        if (w > 0 && w !== containerWidth) setContainerWidth(w);
      }}
    >
      <Animated.Text
        numberOfLines={1}
        onTextLayout={(e) => {
          const lines = e?.nativeEvent?.lines;
          const measured = lines && lines[0] ? lines[0].width : 0;
          if (measured > 0 && measured !== textWidth) setTextWidth(measured);
        }}
        style={[
          style,
          {
            transform: [{ translateX: overflow > 6 ? scrollX : 0 }],
          },
        ]}
      >
        {text}
      </Animated.Text>
    </View>
  );
}

function EdgeFade({ color, position = 'top', height = 18 }) {
  const isTop = position === 'top';
  const steps = isTop ? [0.92, 0.65, 0.35, 0.12] : [0.12, 0.35, 0.65, 0.92];

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: isTop ? 0 : undefined,
        bottom: isTop ? undefined : 0,
        height,
        zIndex: 12,
      }}
    >
      {steps.map((alpha, i) => {
        const r = parseInt(color.slice(1, 3), 16) || 6;
        const g = parseInt(color.slice(3, 5), 16) || 10;
        const b = parseInt(color.slice(5, 7), 16) || 8;
        return (
          <View
            key={i}
            style={{
              flex: 1,
              backgroundColor: `rgba(${r}, ${g}, ${b}, ${alpha})`,
            }}
          />
        );
      })}
    </View>
  );
}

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

async function writePersistedState(payload) {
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
  const [paletteKey, setPaletteKey] = useState('lime');
  const paletteKeyRef = useRef('lime');
  const [paletteModalVisible, setPaletteModalVisible] = useState(false);

  const [fullPlayerVisible, setFullPlayerVisible] = useState(false);
  const fullPlayerVisibleRef = useRef(false);
  const [sheetTab, setSheetTab] = useState('controls');
  const sheetAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const queueListRef = useRef(null);
  const [reorderTargetIndex, setReorderTargetIndex] = useState(null);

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
  const [queueSourceLabel, setQueueSourceLabel] = useState('Все треки');
  const queueSourceRef = useRef('Все треки');
  const [currentIndex, setCurrentIndex] = useState(-1);
  const currentIndexRef = useRef(-1);

  const [sound, setSound] = useState(null);
  const soundRef = useRef(null);
  const playbackSessionSeqRef = useRef(0);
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
  const notificationSyncQueueRef = useRef(Promise.resolve());
  const notificationSyncSeqRef = useRef(0);
  const currentTrackRef = useRef(null);
  const savedRestoreRef = useRef(null);
  const hydratedRef = useRef(false);
  const lastSavedTickRef = useRef(0);

  const [position, setPosition] = useState(0);
  const positionRef = useRef(0);
  const [dragPosition, setDragPosition] = useState(null);
  const seekLockUntilRef = useRef(0);

  const [duration, setDuration] = useState(0);
  const durationRef = useRef(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const isSeekingRef = useRef(false);

  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const orbAnim = useRef(new Animated.Value(0)).current;
  const miniPlayerAnim = useRef(new Animated.Value(0)).current;
  const [miniPlayerMounted, setMiniPlayerMounted] = useState(false);

  const COLORS = PALETTES.find((p) => p.key === paletteKey) || PALETTES[0];
  const currentMode = MODES.find((m) => m.key === modeKey) || MODES[0];
  const currentTrack = currentIndex >= 0 && queue[currentIndex] ? queue[currentIndex] : null;
  const shouldShowMiniPlayer = Boolean(currentTrack && tab !== 'home');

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

  const scrollQueueToUpcoming = () => {
    const targetIdx = currentIndexRef.current >= 0 ? currentIndexRef.current : 0;
    if (targetIdx > 0 && queueListRef.current) {
      setTimeout(() => {
        try {
          queueListRef.current?.scrollToIndex({
            index: targetIdx,
            animated: false,
            viewPosition: 0.12,
          });
        } catch (e) {}
      }, 60);
    }
  };

  useEffect(() => {
    if (fullPlayerVisible && sheetTab === 'queue') {
      scrollQueueToUpcoming();
    } else {
      setReorderTargetIndex(null);
    }
  }, [fullPlayerVisible, sheetTab]);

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

  const startPulseAnimations = () => {
    shimmerAnim.stopAnimation();
    orbAnim.stopAnimation();
    shimmerAnim.setValue(0);
    orbAnim.setValue(0);

    const loop1 = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
      { resetBeforeIteration: true }
    );

    const loop2 = Animated.loop(
      Animated.sequence([
        Animated.timing(orbAnim, {
          toValue: 1,
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(orbAnim, {
          toValue: 0,
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
      { resetBeforeIteration: true }
    );

    loop1.start();
    loop2.start();
    return () => {
      loop1.stop();
      loop2.stop();
    };
  };

  const openFullPlayer = (initialSubTab = 'controls') => {
    setSheetTab(initialSubTab);
    setFullPlayerVisible(true);
    fullPlayerVisibleRef.current = true;
    startPulseAnimations();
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
    setReorderTargetIndex(null);
    Animated.timing(sheetAnim, {
      toValue: SCREEN_HEIGHT,
      duration: 420,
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
    const stopLoops = startPulseAnimations();
    return () => {
      stopLoops && stopLoops();
    };
  }, [paletteKey, fullPlayerVisible]);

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
        startPulseAnimations();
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

        if (syncSeq !== notificationSyncSeqRef.current) return;

        if (typeof TrackPlayer.seekTo === 'function' && typeof resolvedPosMs === 'number') {
          await TrackPlayer.seekTo(Math.max(0, resolvedPosMs / 1000)).catch(() => {});
        }

        if (syncSeq !== notificationSyncSeqRef.current) return;

        const desiredState = playing ? 'playing' : 'paused';

        if (lastNotifStateRef.current !== desiredState) {
          if (playing && typeof TrackPlayer.play === 'function') {
            await TrackPlayer.play();
          } else if (!playing && typeof TrackPlayer.pause === 'function') {
            await TrackPlayer.pause();
          }

          lastNotifStateRef.current = desiredState;
        }
      } catch (e) {}
    };

    const queuedSync = notificationSyncQueueRef.current.catch(() => {}).then(runSync);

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
    seekLockUntilRef.current = Date.now() + 900;
    setDragPosition(null);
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

  const moveTrackInQueue = (fromIndex, direction) => {
    const currentQ = queueRef.current || [];
    const toIndex = fromIndex + direction;
    if (fromIndex < 0 || fromIndex >= currentQ.length || toIndex < 0 || toIndex >= currentQ.length) {
      return;
    }

    const nextQ = [...currentQ];
    const [moved] = nextQ.splice(fromIndex, 1);
    nextQ.splice(toIndex, 0, moved);

    let nextCurrIdx = currentIndexRef.current;
    if (currentIndexRef.current === fromIndex) {
      nextCurrIdx = toIndex;
    } else if (fromIndex < currentIndexRef.current && toIndex >= currentIndexRef.current) {
      nextCurrIdx -= 1;
    } else if (fromIndex > currentIndexRef.current && toIndex <= currentIndexRef.current) {
      nextCurrIdx += 1;
    }

    setQueue(nextQ);
    queueRef.current = nextQ;
    setCurrentIndex(nextCurrIdx);
    currentIndexRef.current = nextCurrIdx;
    setReorderTargetIndex(toIndex);
    persistCurrentSnapshot({ queue: nextQ });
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
    setCurrentIndex(nextIdx);
    currentIndexRef.current = nextIdx;
    setReorderTargetIndex(null);
    persistCurrentSnapshot({ queue: nextQ });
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

      const media = await MediaLibrary.getAssetsAsync({
        mediaType: MediaLibrary.MediaType.audio,
        first: 500,
        sortBy: [MediaLibrary.SortBy.default],
      });

      const list = (media?.assets || []).map((asset) => ({
        id: String(asset.id),
        title: (asset.filename || 'Без названия').replace(/\.[^/.]+$/, ''),
        uri: asset.uri,
        durationMs: (asset.duration || 0) * 1000,
      }));

      setTracks(list);
      tracksRef.current = list;

      const uncachedInitial = list
        .filter((t) => !artworkIndexRef.current[t.id])
        .slice(0, 15);
      uncachedInitial.forEach((t) => fetchTrackArtwork(t));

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
        hydratedRef.current = true;
        await loadLocalTracks(saved);
      } catch (e) {
        hydratedRef.current = true;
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

    const seekLocked = Date.now() < seekLockUntilRef.current;

    if (!isSeekingRef.current && !seekLocked) {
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
        seekLockUntilRef.current = 0;
        setDragPosition(null);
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

    const queued = playbackQueueRef.current.catch(() => {}).then(run);
    playbackQueueRef.current = queued.catch(() => {});
    return queued;
  };

  const seekBySeconds = async (deltaSec) => {
    if (!soundRef.current) return;
    try {
      const status = await soundRef.current.getStatusAsync();
      if (!status.isLoaded) return;
      const maxPos = status.durationMillis || durationRef.current || 0;
      const basePos = isSeekingRef.current && dragPosition !== null
        ? dragPosition
        : (status.positionMillis || positionRef.current || 0);
      const target = Math.max(0, Math.min(maxPos, basePos + deltaSec * 1000));
      seekLockUntilRef.current = Date.now() + 900;
      setDragPosition(null);
      setPosition(target);
      positionRef.current = target;
      await soundRef.current.setPositionAsync(target);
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
    const clamped = Math.max(0, Math.min(durationRef.current || valueMs, Math.round(valueMs)));
    seekLockUntilRef.current = Date.now() + 900;
    setIsSeeking(false);
    isSeekingRef.current = false;
    setDragPosition(null);
    setPosition(clamped);
    positionRef.current = clamped;
    if (soundRef.current) {
      try {
        await soundRef.current.setPositionAsync(clamped);
        persistCurrentSnapshot({ positionMs: clamped });
        await syncNotificationSession(
          currentTrackRef.current,
          isPlayingRef.current,
          false,
          clamped,
          durationRef.current
        );
      } catch (e) {
        Alert.alert('Ошибка перемотки', e?.message || String(e));
      }
    } else {
      persistCurrentSnapshot({ positionMs: clamped });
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

  const currentArtwork = currentTrack ? artworkMap[currentTrack.id] : null;
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const displayedPosition = isSeeking && dragPosition !== null ? dragPosition : position;

  const recentTracks = recentTrackIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter(Boolean)
    .slice(0, 6);

  const filteredTracks = searchQuery.trim()
    ? tracks.filter((t) => t.title.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : tracks;

  const rawPlaylistTracks = activePlaylist
    ? activePlaylist.trackIds.map((id) => tracks.find((t) => t.id === id)).filter(Boolean)
    : [];

  const filteredPlaylistTracks = playlistSearchQuery.trim()
    ? rawPlaylistTracks.filter((t) =>
        t.title.toLowerCase().includes(playlistSearchQuery.trim().toLowerCase())
      )
    : rawPlaylistTracks;

  const coverAuraScale = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1.06],
  });

  const coverAuraOpacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 0.55],
  });

  const orbTranslateX = orbAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-30, 36],
  });

  const orbTranslateY = orbAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 24],
  });

  const orbScale = orbAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.16],
  });

  const playGlowScale = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.24],
  });

  const playGlowOpacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 0.82],
  });

  const miniTranslateY = miniPlayerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [76, 0],
  });

  const miniScale = miniPlayerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1],
  });

  const sheetBackdropOpacity = sheetAnim.interpolate({
    inputRange: [0, SCREEN_HEIGHT * 0.65, SCREEN_HEIGHT],
    outputRange: [0.65, 0.2, 0],
    extrapolate: 'clamp',
  });

  const sheetOrbOpacity = sheetAnim.interpolate({
    inputRange: [0, SCREEN_HEIGHT * 0.5, SCREEN_HEIGHT],
    outputRange: [1, 0.35, 0],
    extrapolate: 'clamp',
  });

  const sheetScale = sheetAnim.interpolate({
    inputRange: [0, SCREEN_HEIGHT],
    outputRange: [1, 0.96],
    extrapolate: 'clamp',
  });

  const renderTrackArtwork = (track, size = 42, radius = 11, iconSize = 20) => {
    const uri = track ? artworkMap[track.id] : null;
    if (uri) {
      return (
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
        />
      );
    }
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: COLORS.accentSoft,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Ionicons name="musical-note" size={iconSize} color={COLORS.accent} />
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: COLORS.bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.ambientOrb,
          {
            backgroundColor: COLORS.accentGlow,
            transform: [
              { translateX: orbTranslateX },
              { translateY: orbTranslateY },
              { scale: orbScale },
            ],
          },
        ]}
      />

      {tab === 'home' && (
        <ScrollView
          style={styles.screen}
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topRow}>
            <Text style={[styles.header, { color: COLORS.text }]}>
              CloudBeat <Text style={{ color: COLORS.accent }}>Player</Text>
            </Text>

            <View style={styles.topActions}>
              <TouchableOpacity
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
                onPress={() => setPaletteModalVisible(true)}
              >
                <View style={[styles.paletteDotBtn, { backgroundColor: COLORS.accent }]} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
                onPress={() => setTab('library')}
              >
                <Ionicons name="search" size={18} color={COLORS.accent} />
              </TouchableOpacity>
            </View>
          </View>

          <View
            style={[
              styles.heroCard,
              { backgroundColor: COLORS.surfaceCard, borderColor: COLORS.border },
            ]}
          >
            <View style={styles.heroHeaderRow}>
              <View style={[styles.sourcePill, { backgroundColor: COLORS.accentSoft }]}>
                <Ionicons name="radio" size={13} color={COLORS.accent} />
                <Text style={[styles.sourcePillText, { color: COLORS.accent }]} numberOfLines={1}>
                  {queueSourceLabel}
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.sleepBadgeBtn,
                  {
                    backgroundColor: sleepEndTime ? COLORS.accentSoft : COLORS.surface,
                    borderColor: sleepEndTime ? COLORS.accent : COLORS.border,
                  },
                ]}
                onPress={() => setSleepModalVisible(true)}
              >
                <Ionicons
                  name="moon"
                  size={13}
                  color={sleepEndTime ? COLORS.accent : COLORS.textMuted}
                />
                <Text
                  style={[
                    styles.sleepBadgeText,
                    { color: sleepEndTime ? COLORS.accent : COLORS.textMuted },
                  ]}
                >
                  {sleepEndTime ? formatTime(sleepRemainingSec * 1000) : 'Сон'}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.heroTrackRow}
              activeOpacity={0.85}
              onPress={() => openFullPlayer('controls')}
            >
              {renderTrackArtwork(currentTrack, 64, 16, 28)}

              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={[styles.heroLabel, { color: COLORS.textMuted }]}>
                  {isPlaying
                    ? 'Сейчас играет'
                    : currentTrack
                    ? `Продолжить с ${formatTime(displayedPosition)}`
                    : 'Готов к запуску'}
                </Text>
                <MarqueeTitle
                  text={currentTrack ? currentTrack.title : 'Нажмите Play или выберите трек'}
                  style={[styles.heroTitle, { color: COLORS.text }]}
                  active={tab === 'home' && !fullPlayerVisible && Boolean(currentTrack)}
                />
                <Text style={[styles.heroSub, { color: COLORS.accent }]}>
                  {currentTrack
                    ? `${currentMode.label} (${currentMode.rate}x) • ${formatTime(displayedPosition)} / ${formatTime(duration)}`
                    : `Найдено треков: ${tracks.length}`}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.heroPlayBtn, { backgroundColor: COLORS.accent }]}
                onPress={togglePlay}
              >
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={24}
                  color={COLORS.accentText}
                />
              </TouchableOpacity>
            </TouchableOpacity>

            <View style={styles.quickModeRow}>
              {MODES.map((m) => {
                const active = modeKey === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    style={[
                      styles.quickModeBtn,
                      {
                        backgroundColor: active ? COLORS.accent : COLORS.surface,
                        borderColor: active ? COLORS.accent : COLORS.border,
                      },
                    ]}
                    onPress={() => handleSelectMode(m)}
                  >
                    <Text
                      style={[
                        styles.quickModeText,
                        { color: active ? COLORS.accentText : COLORS.textMuted },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                style={[
                  styles.quickQueueBtn,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
                onPress={() => openFullPlayer('queue')}
              >
                <Ionicons name="list-outline" size={16} color={COLORS.text} />
                <Text style={[styles.quickQueueText, { color: COLORS.text }]}>
                  Очередь ({queue.length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: COLORS.text }]}>
              Быстрый запуск плейлистов
            </Text>
            <TouchableOpacity onPress={() => setTab('playlists')}>
              <Text style={[styles.sectionLink, { color: COLORS.accent }]}>Все</Text>
            </TouchableOpacity>
          </View>

          {playlists.map((pl) => (
            <View
              key={pl.id}
              style={[
                styles.rowCard,
                { backgroundColor: COLORS.surface, borderColor: COLORS.border },
              ]}
            >
              <TouchableOpacity
                style={styles.rowMain}
                onPress={() => {
                  setActivePlaylistId(pl.id);
                  setTab('playlists');
                }}
              >
                <View style={[styles.plIconBox, { backgroundColor: COLORS.accentSoft }]}>
                  <Ionicons name="folder-open" size={18} color={COLORS.accent} />
                </View>
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: COLORS.text }]}>{pl.name}</Text>
                  <Text style={[styles.rowSub, { color: COLORS.textMuted }]}>
                    Треков: {pl.trackIds.length}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.shuffleSmallBtn,
                  { backgroundColor: COLORS.surfaceCard, borderColor: COLORS.border },
                ]}
                onPress={() => playPlaylist(pl, true)}
              >
                <Ionicons name="shuffle" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.playSmallBtn, { backgroundColor: COLORS.accent }]}
                onPress={() => playPlaylist(pl, false)}
              >
                <Ionicons name="play" size={16} color={COLORS.accentText} />
              </TouchableOpacity>
            </View>
          ))}

          {tracks.length > 0 && (
            <>
              <View style={[styles.sectionHeaderRow, { marginTop: 10 }]}>
                <Text style={[styles.sectionTitle, { color: COLORS.text }]}>Недавние треки</Text>
                <TouchableOpacity onPress={() => setTab('library')}>
                  <Text style={[styles.sectionLink, { color: COLORS.accent }]}>
                    Все ({tracks.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {recentTracks.length === 0 ? (
                <Text style={[styles.recentEmptyHint, { color: COLORS.textDim }]}>
                  Здесь появятся треки, которые вы недавно запускали.
                </Text>
              ) : (
                recentTracks.map((item, idx) => {
                  const isCurrent = currentTrack?.id === item.id;
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.rowCard,
                        {
                          backgroundColor: isCurrent ? COLORS.surfaceAlt : COLORS.surface,
                          borderColor: isCurrent ? COLORS.accent : COLORS.border,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.rowMain}
                        onPress={() => playFromQueue(idx, recentTracks, 'Недавние треки', 0)}
                      >
                        {renderTrackArtwork(item, 40, 10, 18)}
                        <View style={{ marginLeft: 12, flex: 1 }}>
                          <Text style={[styles.rowTitle, { color: COLORS.text }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={[styles.rowSub, { color: COLORS.textMuted }]}>
                            {formatTime(item.durationMs)}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.moreBtn} onPress={() => setPickerTrack(item)}>
                        <Ionicons name="ellipsis-vertical" size={18} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </>
          )}
        </ScrollView>
      )}

      {tab === 'library' && (
        <View style={styles.screen}>
          <View style={styles.topRow}>
            <Text style={[styles.header, { color: COLORS.text }]}>
              {searchQuery.trim()
                ? `Треки (${filteredTracks.length}/${tracks.length})`
                : `Треки (${tracks.length})`}
            </Text>

            <View style={styles.topActions}>
              <TouchableOpacity
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
                onPress={() => setPaletteModalVisible(true)}
              >
                <View style={[styles.paletteDotBtn, { backgroundColor: COLORS.accent }]} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.chipBtn,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
                onPress={() => loadLocalTracks(null)}
              >
                <Ionicons name="refresh" size={16} color={COLORS.textMuted} />
                <Text style={[styles.chipText, { color: COLORS.text }]}>Обновить</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View
            style={[
              styles.searchBox,
              { backgroundColor: COLORS.surface, borderColor: COLORS.border },
            ]}
          >
            <Ionicons name="search" size={17} color={COLORS.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: COLORS.text, backgroundColor: COLORS.surface }]}
              placeholder="Поиск по трекам..."
              placeholderTextColor={COLORS.textDim}
              selectionColor={COLORS.accentSoft}
              underlineColorAndroid="transparent"
              autoCorrect={false}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {loadingTracks && (
            <ActivityIndicator size="large" color={COLORS.accent} style={{ marginVertical: 20 }} />
          )}

          {!loadingTracks && (
            <View style={{ flex: 1, position: 'relative' }}>
              <EdgeFade color={COLORS.bg} position="top" height={16} />
              <FlatList
                data={filteredTracks}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={14}
                maxToRenderPerBatch={10}
                windowSize={7}
                removeClippedSubviews
                contentContainerStyle={{
                  paddingTop: 6,
                  paddingBottom: shouldShowMiniPlayer ? 92 : 18,
                }}
                onViewableItemsChanged={({ viewableItems }) => {
                  viewableItems.forEach((v) => {
                    if (v?.item) fetchTrackArtwork(v.item);
                  });
                }}
                viewabilityConfig={{ itemVisiblePercentThreshold: 20 }}
                ListEmptyComponent={
                  <Text style={[styles.empty, { color: COLORS.textDim }]}>
                    {permissionDenied
                      ? 'Нет доступа к аудио. Нажмите «Обновить» или выдайте разрешение в настройках.'
                      : searchQuery.trim()
                      ? 'По вашему запросу ничего не найдено'
                      : 'Аудиофайлы на устройстве не найдены'}
                  </Text>
                }
                renderItem={({ item }) => {
                  const isCurrent = currentTrack?.id === item.id;
                  const realIndex = tracks.findIndex((t) => t.id === item.id);
                  return (
                    <View
                      style={[
                        styles.rowCard,
                        {
                          backgroundColor: isCurrent ? COLORS.surfaceAlt : COLORS.surface,
                          borderColor: isCurrent ? COLORS.accent : COLORS.border,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.rowMain}
                        onPress={() =>
                          playFromQueue(realIndex >= 0 ? realIndex : 0, tracks, 'Все треки', 0)
                        }
                      >
                        {renderTrackArtwork(item, 42, 11, 20)}
                        <View style={{ marginLeft: 12, flex: 1 }}>
                          <Text style={[styles.rowTitle, { color: COLORS.text }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={[styles.rowSub, { color: COLORS.textMuted }]}>
                            {item.durationMs > 0 ? formatTime(item.durationMs) : 'Аудио'}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.moreBtn} onPress={() => setPickerTrack(item)}>
                        <Ionicons name="ellipsis-vertical" size={18} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    </View>
                  );
                }}
              />
              <EdgeFade color={COLORS.bg} position="bottom" height={20} />
            </View>
          )}
        </View>
      )}

      {tab === 'playlists' && (
        <View style={styles.screen}>
          <View style={styles.topRow}>
            <Text style={[styles.header, { color: COLORS.text }]}>Плейлисты</Text>

            <TouchableOpacity
              style={[
                styles.iconCircleBtn,
                { backgroundColor: COLORS.surface, borderColor: COLORS.border },
              ]}
              onPress={() => setPaletteModalVisible(true)}
            >
              <View style={[styles.paletteDotBtn, { backgroundColor: COLORS.accent }]} />
            </TouchableOpacity>
          </View>

          <View style={styles.createBox}>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: COLORS.surface, borderColor: COLORS.border, color: COLORS.text },
              ]}
              placeholder="Название плейлиста..."
              placeholderTextColor={COLORS.textDim}
              selectionColor={COLORS.accentSoft}
              underlineColorAndroid="transparent"
              autoCorrect={false}
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
            />
            <TouchableOpacity
              style={[styles.createBtn, { backgroundColor: COLORS.accent }]}
              onPress={createPlaylist}
            >
              <Text style={[styles.createBtnText, { color: COLORS.accentText }]}>Создать</Text>
            </TouchableOpacity>
          </View>

          {!activePlaylist ? (
            <View style={{ flex: 1, position: 'relative' }}>
              <EdgeFade color={COLORS.bg} position="top" height={14} />
              <FlatList
                data={playlists}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingTop: 4,
                  paddingBottom: shouldShowMiniPlayer ? 92 : 18,
                }}
                renderItem={({ item }) => (
                  <View
                    style={[
                      styles.rowCard,
                      { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.rowMain}
                      onPress={() => {
                        setPlaylistSearchQuery('');
                        setActivePlaylistId(item.id);
                      }}
                    >
                      <View style={[styles.plIconBox, { backgroundColor: COLORS.accentSoft }]}>
                        <Ionicons name="folder-open" size={18} color={COLORS.accent} />
                      </View>
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: COLORS.text }]}>{item.name}</Text>
                        <Text style={[styles.rowSub, { color: COLORS.textMuted }]}>
                          Треков: {item.trackIds.length}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.shuffleSmallBtn,
                        { backgroundColor: COLORS.surfaceCard, borderColor: COLORS.border },
                      ]}
                      onPress={() => playPlaylist(item, true)}
                    >
                      <Ionicons name="shuffle" size={16} color={COLORS.textMuted} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.playSmallBtn, { backgroundColor: COLORS.accent }]}
                      onPress={() => playPlaylist(item, false)}
                    >
                      <Ionicons name="play" size={16} color={COLORS.accentText} />
                    </TouchableOpacity>
                  </View>
                )}
              />
              <EdgeFade color={COLORS.bg} position="bottom" height={20} />
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <View style={styles.subHeaderRow}>
                <TouchableOpacity
                  style={[
                    styles.chipBtn,
                    { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                  ]}
                  onPress={() => {
                    setPlaylistSearchQuery('');
                    setActivePlaylistId(null);
                  }}
                >
                  <Ionicons name="arrow-back" size={16} color={COLORS.text} />
                  <Text style={[styles.chipText, { color: COLORS.text }]}>Все плейлисты</Text>
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[
                      styles.shuffleSmallBtn,
                      { backgroundColor: COLORS.surfaceCard, borderColor: COLORS.border },
                    ]}
                    onPress={() => playPlaylist(activePlaylist, true)}
                  >
                    <Ionicons name="shuffle" size={16} color={COLORS.textMuted} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.playSmallBtn, { backgroundColor: COLORS.accent }]}
                    onPress={() => playPlaylist(activePlaylist, false)}
                  >
                    <Ionicons name="play" size={16} color={COLORS.accentText} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={[styles.playlistTitle, { color: COLORS.text }]}>
                {activePlaylist.name}
              </Text>

              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
              >
                <Ionicons name="search" size={17} color={COLORS.textMuted} />
                <TextInput
                  style={[styles.searchInput, { color: COLORS.text, backgroundColor: COLORS.surface }]}
                  placeholder="Поиск в плейлисте..."
                  placeholderTextColor={COLORS.textDim}
                  selectionColor={COLORS.accentSoft}
                  underlineColorAndroid="transparent"
                  autoCorrect={false}
                  value={playlistSearchQuery}
                  onChangeText={setPlaylistSearchQuery}
                />
                {playlistSearchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setPlaylistSearchQuery('')}>
                    <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              <View style={{ flex: 1, position: 'relative' }}>
                <EdgeFade color={COLORS.bg} position="top" height={14} />
                <FlatList
                  data={filteredPlaylistTracks}
                  keyExtractor={(item) => item.id}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{
                    paddingTop: 4,
                    paddingBottom: shouldShowMiniPlayer ? 92 : 18,
                  }}
                  ListEmptyComponent={
                    <Text style={[styles.empty, { color: COLORS.textDim }]}>
                      {playlistSearchQuery.trim()
                        ? 'В этом плейлисте ничего не найдено'
                        : 'В этом плейлисте пока пусто. Откройте меню трека во вкладке «Треки», чтобы добавить.'}
                    </Text>
                  }
                  renderItem={({ item }) => {
                    const realPlIndex = rawPlaylistTracks.findIndex((t) => t.id === item.id);
                    const isCurrent = currentTrack?.id === item.id;
                    return (
                      <View
                        style={[
                          styles.rowCard,
                          {
                            backgroundColor: isCurrent ? COLORS.surfaceAlt : COLORS.surface,
                            borderColor: isCurrent ? COLORS.accent : COLORS.border,
                          },
                        ]}
                      >
                        <TouchableOpacity
                          style={styles.rowMain}
                          onPress={() =>
                            playFromQueue(
                              realPlIndex >= 0 ? realPlIndex : 0,
                              rawPlaylistTracks,
                              `Плейлист: ${activePlaylist.name}`,
                              0
                            )
                          }
                        >
                          {renderTrackArtwork(item, 40, 10, 18)}
                          <View style={{ marginLeft: 12, flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: COLORS.text }]} numberOfLines={1}>
                              {item.title}
                            </Text>
                            <Text style={[styles.rowSub, { color: COLORS.textMuted }]}>
                              {formatTime(item.durationMs)}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.removeBtn}
                          onPress={() => toggleTrackInPlaylist(activePlaylist.id, item.id)}
                        >
                          <Ionicons name="trash-outline" size={18} color={COLORS.textMuted} />
                        </TouchableOpacity>
                      </View>
                    );
                  }}
                />
                <EdgeFade color={COLORS.bg} position="bottom" height={20} />
              </View>
            </View>
          )}
        </View>
      )}

      {miniPlayerMounted && currentTrack && (
        <Animated.View
          pointerEvents={shouldShowMiniPlayer ? 'auto' : 'none'}
          {...miniPanResponder.panHandlers}
          style={[
            styles.miniPlayerWrap,
            {
              opacity: miniPlayerAnim,
              transform: [{ translateY: miniTranslateY }, { scale: miniScale }],
            },
          ]}
        >
          <View
            style={[
              styles.miniPlayer,
              { backgroundColor: COLORS.surfaceAlt, borderColor: COLORS.border },
            ]}
          >
            <TouchableOpacity style={styles.miniChevronBtn} onPress={() => openFullPlayer('controls')}>
              <Ionicons name="chevron-up" size={19} color={COLORS.accent} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.miniMain}
              activeOpacity={0.85}
              onPress={() => openFullPlayer('controls')}
            >
              {renderTrackArtwork(currentTrack, 38, 10, 17)}
              <View style={{ flex: 1 }}>
                <MarqueeTitle
                  text={currentTrack.title}
                  style={[styles.miniTitle, { color: COLORS.text }]}
                  active={shouldShowMiniPlayer && !fullPlayerVisible}
                />
                <Text style={[styles.miniSub, { color: COLORS.textMuted }]}>
                  {currentMode.label} • {formatTime(displayedPosition)}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.miniPlayBtn, { backgroundColor: COLORS.accent }]}
              onPress={togglePlay}
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={18}
                color={COLORS.accentText}
              />
            </TouchableOpacity>

            <TouchableOpacity style={styles.miniNextBtn} onPress={playNextTrack}>
              <Ionicons name="play-skip-forward" size={18} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      {fullPlayerVisible && (
        <View style={styles.fullSheetRoot} pointerEvents="box-none">
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sheetScrim,
              { opacity: sheetBackdropOpacity },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sheetAmbientOrb,
              {
                backgroundColor: COLORS.accentGlow,
                opacity: sheetOrbOpacity,
                transform: [
                  { translateX: orbTranslateX },
                  { translateY: orbTranslateY },
                  { scale: orbScale },
                ],
              },
            ]}
          />
          <Animated.View
            {...sheetDragPanResponder.panHandlers}
            style={[
              styles.fullSheetOverlay,
              {
                backgroundColor: COLORS.bg,
                transform: [{ translateY: sheetAnim }, { scale: sheetScale }],
              },
            ]}
          >
            <View style={styles.sheetTopBar}>
              <TouchableOpacity
                style={[
                  styles.iconCircleBtn,
                  { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                ]}
                onPress={closeFullPlayer}
              >
                <Ionicons name="chevron-down" size={22} color={COLORS.text} />
              </TouchableOpacity>

              <View style={styles.sheetCenterHeader}>
                <Text style={[styles.sheetOverline, { color: COLORS.textMuted }]}>
                  ИСТОЧНИК ОЧЕРЕДИ
                </Text>
                <Text style={[styles.sheetSourceTitle, { color: COLORS.text }]} numberOfLines={1}>
                  {queueSourceLabel}
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.iconCircleBtn,
                  {
                    backgroundColor: sleepEndTime ? COLORS.accentSoft : COLORS.surface,
                    borderColor: sleepEndTime ? COLORS.accent : COLORS.border,
                  },
                ]}
                onPress={() => setSleepModalVisible(true)}
              >
                <Ionicons
                  name="moon"
                  size={18}
                  color={sleepEndTime ? COLORS.accent : COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.sheetSwitchBar,
                { backgroundColor: COLORS.surface, borderColor: COLORS.border },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.sheetSwitchBtn,
                  sheetTab === 'controls' && { backgroundColor: COLORS.accent },
                ]}
                onPress={() => setSheetTab('controls')}
              >
                <Text
                  style={[
                    styles.sheetSwitchText,
                    { color: sheetTab === 'controls' ? COLORS.accentText : COLORS.textMuted },
                  ]}
                >
                  Плеер
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.sheetSwitchBtn,
                  sheetTab === 'queue' && { backgroundColor: COLORS.accent },
                ]}
                onPress={() => setSheetTab('queue')}
              >
                <Text
                  style={[
                    styles.sheetSwitchText,
                    { color: sheetTab === 'queue' ? COLORS.accentText : COLORS.textMuted },
                  ]}
                >
                  Очередь ({queue.length})
                </Text>
              </TouchableOpacity>
            </View>

            {sheetTab === 'controls' ? (
              <View style={styles.sheetControlsBody}>
                <View style={styles.coverStage}>
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.coverAura,
                      {
                        backgroundColor: COLORS.accentGlow,
                        opacity: coverAuraOpacity,
                        transform: [{ scale: coverAuraScale }],
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.coverGlowWrap,
                      { backgroundColor: COLORS.accentSoft, borderColor: COLORS.accentGlow },
                    ]}
                  >
                    <View
                      style={[
                        styles.coverBox,
                        { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                      ]}
                    >
                      {currentArtwork ? (
                        <Image
                          source={{ uri: currentArtwork }}
                          style={styles.coverImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <Ionicons name="musical-notes" size={84} color={COLORS.accent} />
                      )}
                    </View>
                  </View>
                </View>

                <View style={styles.sheetTitleRow}>
                  <View style={{ flex: 1 }}>
                    <MarqueeTitle
                      text={currentTrack ? currentTrack.title : 'Трек не выбран'}
                      style={[styles.trackTitle, { color: COLORS.text }]}
                      active={fullPlayerVisible && sheetTab === 'controls' && Boolean(currentTrack)}
                    />
                    <Text style={[styles.trackSub, { color: COLORS.textMuted }]} numberOfLines={1}>
                      {currentTrack
                        ? `${currentMode.label} (${currentMode.rate}x) • ${currentMode.hint}`
                        : 'Выберите трек из списка'}
                    </Text>
                  </View>

                  {currentTrack && (
                    <TouchableOpacity
                      style={[
                        styles.iconCircleBtn,
                        { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                      ]}
                      onPress={() => setPickerTrack(currentTrack)}
                    >
                      <Ionicons name="add" size={20} color={COLORS.accent} />
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.modeRow}>
                  {MODES.map((m) => {
                    const active = modeKey === m.key;
                    return (
                      <TouchableOpacity
                        key={m.key}
                        style={[
                          styles.modeBtn,
                          {
                            backgroundColor: active ? COLORS.accent : COLORS.surface,
                            borderColor: active ? COLORS.accent : COLORS.border,
                          },
                        ]}
                        onPress={() => handleSelectMode(m)}
                      >
                        <Text
                          style={[
                            styles.modeText,
                            { color: active ? COLORS.accentText : COLORS.textMuted },
                            active && { fontWeight: '700' },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.sliderBox}>
                  <Slider
                    style={styles.slider}
                    minimumValue={0}
                    maximumValue={duration > 0 ? duration : 1}
                    value={Math.min(displayedPosition, duration > 0 ? duration : 1)}
                    minimumTrackTintColor={COLORS.accent}
                    maximumTrackTintColor={COLORS.border}
                    thumbTintColor={COLORS.accentBright}
                    onSlidingStart={(val) => {
                      seekLockUntilRef.current = Date.now() + 1200;
                      setIsSeeking(true);
                      isSeekingRef.current = true;
                      setDragPosition(val);
                    }}
                    onValueChange={(val) => {
                      if (isSeekingRef.current) {
                        setDragPosition(val);
                      }
                    }}
                    onSlidingComplete={handleSeekComplete}
                  />
                  <View style={styles.timeRow}>
                    <Text style={[styles.timeText, { color: COLORS.textMuted }]}>
                      {formatTime(displayedPosition)}
                    </Text>
                    <Text style={[styles.timeText, { color: COLORS.textMuted }]}>
                      {formatTime(duration)}
                    </Text>
                  </View>
                </View>

                <View style={styles.seekRow}>
                  <TouchableOpacity
                    style={[
                      styles.miniToggleBtn,
                      {
                        backgroundColor: isShuffle ? COLORS.accent : COLORS.surface,
                        borderColor: isShuffle ? COLORS.accent : COLORS.border,
                      },
                    ]}
                    onPress={toggleShuffle}
                  >
                    <Ionicons
                      name="shuffle"
                      size={17}
                      color={isShuffle ? COLORS.accentText : COLORS.textMuted}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.seekBtn,
                      { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                    ]}
                    onPress={() => seekBySeconds(-10)}
                  >
                    <Ionicons name="play-back" size={14} color={COLORS.textMuted} />
                    <Text style={[styles.seekText, { color: COLORS.text }]}>-10с</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.seekBtn,
                      { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                    ]}
                    onPress={() => seekBySeconds(10)}
                  >
                    <Text style={[styles.seekText, { color: COLORS.text }]}>+10с</Text>
                    <Ionicons name="play-forward" size={14} color={COLORS.textMuted} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.miniToggleBtn,
                      {
                        backgroundColor: isRepeat ? COLORS.accent : COLORS.surface,
                        borderColor: isRepeat ? COLORS.accent : COLORS.border,
                      },
                    ]}
                    onPress={toggleRepeat}
                  >
                    <Ionicons
                      name="repeat"
                      size={17}
                      color={isRepeat ? COLORS.accentText : COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.controls}>
                  <TouchableOpacity
                    style={[
                      styles.navBtn,
                      { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                    ]}
                    onPress={playPrevTrack}
                  >
                    <Ionicons name="play-skip-back" size={24} color={COLORS.text} />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.playBtnWrapper} onPress={togglePlay}>
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.playBtnPulseRing,
                        {
                          backgroundColor: COLORS.accentGlow,
                          opacity: playGlowOpacity,
                          transform: [{ scale: playGlowScale }],
                        },
                      ]}
                    />
                    <View style={[styles.playBtn, { backgroundColor: COLORS.accent }]}>
                      <Ionicons
                        name={isPlaying ? 'pause' : 'play'}
                        size={30}
                        color={COLORS.accentText}
                      />
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.navBtn,
                      { backgroundColor: COLORS.surface, borderColor: COLORS.border },
                    ]}
                    onPress={playNextTrack}
                  >
                    <Ionicons name="play-skip-forward" size={24} color={COLORS.text} />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ flex: 1, position: 'relative' }}>
                <EdgeFade color={COLORS.bg} position="top" height={14} />
                <FlatList
                  ref={queueListRef}
                  data={queue}
                  keyExtractor={(item, idx) => `${item.id}_${idx}`}
                  contentContainerStyle={{ paddingTop: 4, paddingBottom: 24 }}
                  getItemLayout={(_, idx) => ({
                    length: 74,
                    offset: 74 * idx,
                    index: idx,
                  })}
                  onScrollToIndexFailed={() => {}}
                  renderItem={({ item, index }) => {
                    const isCurrent = index === currentIndex;
                    const isReordering = reorderTargetIndex === index;
                    const isNextUp =
                      currentIndex >= 0 &&
                      ((isShuffle && false) ||
                        index === (currentIndex + 1 < queue.length ? currentIndex + 1 : 0));

                    return (
                      <View
                        style={[
                          styles.rowCard,
                          {
                            backgroundColor: isCurrent
                              ? COLORS.surfaceAlt
                              : isReordering
                              ? COLORS.surfaceAlt
                              : COLORS.surface,
                            borderColor: isCurrent
                              ? COLORS.accent
                              : isReordering
                              ? COLORS.accentBright
                              : COLORS.border,
                          },
                        ]}
                      >
                        <TouchableOpacity
                          style={styles.rowMain}
                          delayLongPress={240}
                          onLongPress={() =>
                            setReorderTargetIndex((prev) => (prev === index ? null : index))
                          }
                          onPress={() => {
                            if (reorderTargetIndex !== null && reorderTargetIndex !== index) {
                              setReorderTargetIndex(null);
                              return;
                            }
                            playFromQueue(index, queue, queueSourceLabel, 0);
                          }}
                        >
                          {renderTrackArtwork(item, 40, 10, 18)}
                          <View style={{ marginLeft: 12, flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: COLORS.text }]} numberOfLines={1}>
                              {item.title}
                            </Text>
                            <Text
                              style={[
                                styles.rowSub,
                                {
                                  color: isCurrent
                                    ? COLORS.accent
                                    : isNextUp
                                    ? COLORS.accentBright
                                    : COLORS.textMuted,
                                },
                              ]}
                            >
                              {isCurrent
                                ? 'Сейчас играет'
                                : isNextUp
                                ? 'Следующий • удерживайте для перемещения'
                                : `${formatTime(item.durationMs)} • удерживайте для перемещения`}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        {isReordering ? (
                          <View style={styles.reorderActions}>
                            <TouchableOpacity
                              disabled={index <= 0}
                              style={[
                                styles.reorderMiniBtn,
                                {
                                  backgroundColor: COLORS.surfaceCard,
                                  borderColor: COLORS.border,
                                  opacity: index <= 0 ? 0.35 : 1,
                                },
                              ]}
                              onPress={() => moveTrackInQueue(index, -1)}
                            >
                              <Ionicons name="chevron-up" size={16} color={COLORS.accent} />
                            </TouchableOpacity>

                            <TouchableOpacity
                              disabled={index >= queue.length - 1}
                              style={[
                                styles.reorderMiniBtn,
                                {
                                  backgroundColor: COLORS.surfaceCard,
                                  borderColor: COLORS.border,
                                  opacity: index >= queue.length - 1 ? 0.35 : 1,
                                },
                              ]}
                              onPress={() => moveTrackInQueue(index, 1)}
                            >
                              <Ionicons name="chevron-down" size={16} color={COLORS.accent} />
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.removeBtn}
                              onPress={() => setReorderTargetIndex(null)}
                            >
                              <Ionicons name="checkmark" size={18} color={COLORS.accent} />
                            </TouchableOpacity>
                          </View>
                        ) : isCurrent ? (
                          <Ionicons
                            name={isPlaying ? 'volume-high' : 'pause-circle'}
                            size={20}
                            color={COLORS.accent}
                            style={{ marginRight: 10 }}
                          />
                        ) : (
                          <TouchableOpacity
                            style={styles.removeBtn}
                            onPress={() => removeTrackFromQueue(index)}
                          >
                            <Ionicons name="close-circle-outline" size={20} color={COLORS.textMuted} />
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  }}
                />
                <EdgeFade color={COLORS.bg} position="bottom" height={22} />
              </View>
            )}
          </Animated.View>
        </View>
      )}

      <Modal
        visible={sleepModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSleepModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: COLORS.surface, borderColor: COLORS.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: COLORS.text }]}>Таймер сна</Text>
            <Text style={[styles.modalSub, { color: COLORS.textMuted }]}>
              {sleepEndTime
                ? `Остановка через ${formatTime(sleepRemainingSec * 1000)}`
                : 'Автоматически поставит музыку на паузу:'}
            </Text>

            {SLEEP_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.minutes}
                style={[styles.modalOption, { borderBottomColor: COLORS.border }]}
                onPress={() => selectSleepTimer(opt.minutes)}
              >
                <Text style={[styles.rowTitle, { color: COLORS.text }]}>{opt.label}</Text>
                <Ionicons
                  name={opt.minutes === 0 && !sleepEndTime ? 'checkmark-circle' : 'time-outline'}
                  size={20}
                  color={opt.minutes === 0 && !sleepEndTime ? COLORS.accent : COLORS.textMuted}
                />
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={[
                styles.closeModalBtn,
                { backgroundColor: COLORS.surfaceAlt, borderColor: COLORS.border },
              ]}
              onPress={() => setSleepModalVisible(false)}
            >
              <Text style={[styles.chipText, { color: COLORS.text }]}>Закрыть</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={paletteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPaletteModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: COLORS.surface, borderColor: COLORS.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: COLORS.text }]}>Цветовая палитра</Text>
            <Text style={[styles.modalSub, { color: COLORS.textMuted }]}>
              Выберите схему оформления интерфейса:
            </Text>

            {PALETTES.map((p) => {
              const selected = p.key === paletteKey;
              return (
                <TouchableOpacity
                  key={p.key}
                  style={[styles.modalOption, { borderBottomColor: COLORS.border }]}
                  onPress={() => {
                    setPaletteKey(p.key);
                    paletteKeyRef.current = p.key;
                    persistCurrentSnapshot({ paletteKey: p.key });
                    setPaletteModalVisible(false);
                  }}
                >
                  <View style={styles.paletteRowLeft}>
                    <View style={[styles.swatchCircleLarge, { backgroundColor: p.swatch }]} />
                    <Text style={[styles.rowTitle, { color: COLORS.text }]}>{p.name}</Text>
                  </View>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={selected ? COLORS.accent : COLORS.textMuted}
                  />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={[
                styles.closeModalBtn,
                { backgroundColor: COLORS.surfaceAlt, borderColor: COLORS.border },
              ]}
              onPress={() => setPaletteModalVisible(false)}
            >
              <Text style={[styles.chipText, { color: COLORS.text }]}>Закрыть</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!pickerTrack}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerTrack(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: COLORS.surface, borderColor: COLORS.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: COLORS.text }]} numberOfLines={1}>
              {pickerTrack ? pickerTrack.title : ''}
            </Text>

            <Text style={[styles.modalSub, { color: COLORS.textMuted }]}>Очередь воспроизведения:</Text>

            <TouchableOpacity
              style={[styles.modalOption, { borderBottomColor: COLORS.border }]}
              onPress={() => {
                if (pickerTrack) {
                  playTrackNextInQueue(pickerTrack);
                  setPickerTrack(null);
                }
              }}
            >
              <Text style={[styles.rowTitle, { color: COLORS.text }]}>Поставить следующим</Text>
              <Ionicons name="return-down-forward-outline" size={21} color={COLORS.accent} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalOption, { borderBottomColor: COLORS.border }]}
              onPress={() => {
                if (pickerTrack) {
                  addTrackToQueueEnd(pickerTrack);
                  setPickerTrack(null);
                }
              }}
            >
              <Text style={[styles.rowTitle, { color: COLORS.text }]}>Добавить в конец очереди</Text>
              <Ionicons name="add-outline" size={22} color={COLORS.accent} />
            </TouchableOpacity>

            <Text style={[styles.modalSub, { color: COLORS.textMuted, marginTop: 14 }]}>
              Добавить в плейлист:
            </Text>

            {playlists.map((pl) => {
              const inside = pickerTrack ? pl.trackIds.includes(pickerTrack.id) : false;
              return (
                <TouchableOpacity
                  key={pl.id}
                  style={[styles.modalOption, { borderBottomColor: COLORS.border }]}
                  onPress={() => {
                    if (pickerTrack) toggleTrackInPlaylist(pl.id, pickerTrack.id);
                  }}
                >
                  <Text style={[styles.rowTitle, { color: COLORS.text }]}>{pl.name}</Text>
                  <Ionicons
                    name={inside ? 'checkmark-circle' : 'add-circle-outline'}
                    size={22}
                    color={inside ? COLORS.accent : COLORS.textMuted}
                  />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={[
                styles.closeModalBtn,
                { backgroundColor: COLORS.surfaceAlt, borderColor: COLORS.border },
              ]}
              onPress={() => setPickerTrack(null)}
            >
              <Text style={[styles.chipText, { color: COLORS.text }]}>Готово</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View
        style={[
          styles.tabBarWrap,
          { backgroundColor: COLORS.tabBg, borderTopColor: COLORS.border },
        ]}
      >
        <TouchableOpacity onPress={() => setTab('home')} style={styles.tabItem}>
          <Ionicons
            name="flash-outline"
            size={25}
            color={tab === 'home' ? COLORS.accent : COLORS.textDim}
          />
          {tab === 'home' && <View style={[styles.tabDot, { backgroundColor: COLORS.accent }]} />}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('library')} style={styles.tabItem}>
          <Ionicons
            name="list"
            size={25}
            color={tab === 'library' ? COLORS.accent : COLORS.textDim}
          />
          {tab === 'library' && <View style={[styles.tabDot, { backgroundColor: COLORS.accent }]} />}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('playlists')} style={styles.tabItem}>
          <Ionicons
            name="albums-outline"
            size={25}
            color={tab === 'playlists' ? COLORS.accent : COLORS.textDim}
          />
          {tab === 'playlists' && (
            <View style={[styles.tabDot, { backgroundColor: COLORS.accent }]} />
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <CloudBeatApp />
    </ErrorBoundary>
  );
}

registerRootComponent(App);
export default App;

const styles = StyleSheet.create({
  container: { flex: 1 },
  ambientOrb: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    top: 40,
    alignSelf: 'center',
  },
  screen: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
  header: { fontSize: 22, fontWeight: '700' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paletteDotBtn: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    marginBottom: 18,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    maxWidth: '72%',
  },
  sourcePillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  sleepBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  sleepBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  heroTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 2,
  },
  heroSub: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  heroPlayBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  quickModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    flexWrap: 'wrap',
  },
  quickModeBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickModeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  quickQueueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    marginLeft: 'auto',
  },
  quickQueueText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  recentEmptyHint: {
    fontSize: 13,
    paddingVertical: 8,
  },
  fullSheetRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    elevation: 20,
  },
  sheetScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  fullSheetOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
  },
  sheetAmbientOrb: {
    position: 'absolute',
    width: 310,
    height: 310,
    borderRadius: 155,
    top: 70,
    left: '50%',
    marginLeft: -155,
    zIndex: 51,
  },
  sheetTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetCenterHeader: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  sheetOverline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  sheetSourceTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
  },
  sheetSwitchBar: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 12,
  },
  sheetSwitchBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
  },
  sheetSwitchText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sheetControlsBody: {
    flex: 1,
    justifyContent: 'space-between',
  },
  coverStage: {
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  coverAura: {
    position: 'absolute',
    width: 228,
    height: 228,
    borderRadius: 46,
  },
  coverGlowWrap: {
    borderRadius: 36,
    padding: 4,
    borderWidth: 1,
  },
  coverBox: {
    width: 192,
    height: 192,
    borderRadius: 32,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  trackTitle: {
    fontSize: 21,
    fontWeight: '700',
  },
  trackSub: {
    fontSize: 12.5,
    marginTop: 4,
  },
  swatchCircleLarge: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  paletteRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 1,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  sliderBox: { marginTop: 2 },
  slider: { width: '100%', height: 28 },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginTop: -2,
  },
  timeText: { fontSize: 12 },
  seekRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  miniToggleBtn: {
    width: 40,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  seekText: { fontSize: 12.5, fontWeight: '600' },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 6,
  },
  modeBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  modeText: { fontSize: 13, fontWeight: '600' },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    marginTop: 6,
    marginBottom: 4,
  },
  navBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtnWrapper: {
    width: 78,
    height: 78,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtnPulseRing: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
    paddingRight: 8,
    gap: 6,
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingVertical: 12,
    paddingLeft: 12,
  },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 2 },
  reorderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reorderMiniBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  plIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  moreBtn: {
    width: 34,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shuffleSmallBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playSmallBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtn: {
    padding: 8,
  },
  createBox: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  createBtn: {
    borderRadius: 14,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  createBtnText: { fontWeight: '700', fontSize: 14 },
  subHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  playlistTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
  },
  empty: { textAlign: 'center', marginTop: 32, lineHeight: 20 },
  miniPlayerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 62,
    zIndex: 20,
  },
  miniPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 14,
    paddingLeft: 6,
    paddingRight: 10,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  miniChevronBtn: {
    width: 26,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniMain: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  miniTitle: { fontSize: 13.5, fontWeight: '600' },
  miniSub: { fontSize: 11.5, marginTop: 1 },
  miniPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniNextBtn: {
    width: 32,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
  },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  modalSub: { fontSize: 13, marginTop: 4, marginBottom: 14 },
  modalOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  closeModalBtn: {
    marginTop: 16,
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  tabBarWrap: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 12,
    paddingBottom: 10,
    minHeight: 54,
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
  },
  tabDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 5,
  },
});
