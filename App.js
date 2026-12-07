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

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const STORAGE_KEY = '@cloudbeat_state_v3';
const STATE_FILENAME = 'cloudbeat_state_v3.json';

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
    tabBg: '#070C09',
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
    tabBg: '#060A08',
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
    tabBg: '#070808',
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
    tabBg: '#080909',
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
  const [sheetTab, setSheetTab] = useState('controls');
  const sheetAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;

  const [tracks, setTracks] = useState([]);
  const [artworkMap, setArtworkMap] = useState({});
  const artworkMapRef = useRef({});
  const artworkFetchedRef = useRef(new Set());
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
  const currentTrackRef = useRef(null);
  const savedRestoreRef = useRef(null);
  const hydratedRef = useRef(false);
  const lastSavedTickRef = useRef(0);

  const [position, setPosition] = useState(0);
  const positionRef = useRef(0);
  const [duration, setDuration] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);

  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const orbAnim = useRef(new Animated.Value(0)).current;

  const COLORS = PALETTES.find((p) => p.key === paletteKey) || PALETTES[0];
  const currentMode = MODES.find((m) => m.key === modeKey) || MODES[0];

  const openFullPlayer = (initialSubTab = 'controls') => {
    setSheetTab(initialSubTab);
    setFullPlayerVisible(true);
    sheetAnim.setValue(SCREEN_HEIGHT);
    Animated.spring(sheetAnim, {
      toValue: 0,
      damping: 24,
      stiffness: 220,
      mass: 0.9,
      useNativeDriver: true,
    }).start();
  };

  const closeFullPlayer = () => {
    Animated.timing(sheetAnim, {
      toValue: SCREEN_HEIGHT,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setFullPlayerVisible(false);
    });
  };

  useEffect(() => {
    const loop1 = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 3000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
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
      ])
    );

    loop1.start();
    loop2.start();
    return () => {
      loop1.stop();
      loop2.stop();
    };
  }, [shimmerAnim, orbAnim]);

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

  const persistCurrentSnapshot = (override = {}) => {
    if (!hydratedRef.current) return;
    const activeTrack = override.track !== undefined ? override.track : currentTrackRef.current;
    const activeQueue = override.queue ?? queueRef.current;
    writePersistedState({
      paletteKey: override.paletteKey ?? paletteKeyRef.current,
      modeKey: override.modeKey ?? modeKeyRef.current,
      playlists: override.playlists ?? playlistsRef.current,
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
  }, [paletteKey, modeKey, playlists, isRepeat, isShuffle, currentIndex, queueSourceLabel]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        persistCurrentSnapshot({ positionMs: positionRef.current });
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
    if (artworkFetchedRef.current.has(track.id)) return;
    artworkFetchedRef.current.add(track.id);
    try {
      const info = await MediaLibrary.getAssetInfoAsync(track.id);
      const candidate =
        info?.artworkUri ||
        info?.thumbnailUri ||
        info?.albumArt ||
        (info?.localUri && /\.(jpg|jpeg|png|webp)$/i.test(info.localUri) ? info.localUri : null);
      if (candidate) {
        setArtworkMap((prev) => {
          const next = { ...prev, [track.id]: candidate };
          artworkMapRef.current = next;
          return next;
        });
      }
    } catch (e) {}
  };

  const ensureNotificationSetup = async () => {
    if (!TrackPlayer) return false;
    if (notifReadyRef.current) return true;
    try {
      await TrackPlayer.setupPlayer({
        autoHandleInterruptions: false,
      });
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
          ],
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

  const syncNotificationSession = async (track, playing, forceReloadTrack = false) => {
    if (!TrackPlayer) return;
    try {
      const ok = await ensureNotificationSetup();
      if (!ok) return;
      const activeTrack = track || currentTrackRef.current;
      const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];

      if (activeTrack) {
        const art = artworkMapRef.current[activeTrack.id];
        if (
          (forceReloadTrack || lastLoadedNotifTrackIdRef.current !== activeTrack.id) &&
          typeof TrackPlayer.load === 'function'
        ) {
          await TrackPlayer.load({
            id: activeTrack.id,
            url: activeTrack.uri,
            title: activeTrack.title,
            artist: `CloudBeat • ${activeMode.label}`,
            artwork: art || undefined,
            duration: activeTrack.durationMs ? activeTrack.durationMs / 1000 : 1,
          }).catch(() => {});
          lastLoadedNotifTrackIdRef.current = activeTrack.id;
        } else if (typeof TrackPlayer.updateMetadataForTrack === 'function') {
          await TrackPlayer.updateMetadataForTrack(0, {
            title: activeTrack.title,
            artist: `CloudBeat • ${activeMode.label}`,
            artwork: art || undefined,
          }).catch(() => {});
        }
      }

      if (TP_State && typeof TrackPlayer.setPlaybackState === 'function') {
        await TrackPlayer.setPlaybackState({
          state: playing ? TP_State.Playing : TP_State.Paused,
        }).catch(() => {});
      }
    } catch (e) {}
  };

  const pausePlayback = async () => {
    try {
      if (soundRef.current) {
        const status = await soundRef.current.getStatusAsync().catch(() => null);
        if (status && status.isLoaded && typeof status.positionMillis === 'number') {
          positionRef.current = status.positionMillis;
          setPosition(status.positionMillis);
        }
        await soundRef.current.pauseAsync();
      }
      setIsPlaying(false);
      isPlayingRef.current = false;
      persistCurrentSnapshot({ positionMs: positionRef.current });
      await syncNotificationSession(currentTrackRef.current, false, false);
    } catch (e) {}
  };

  const resumePlayback = async () => {
    const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
    try {
      if (!soundRef.current) {
        if (queueRef.current.length > 0) {
          const idx = currentIndexRef.current >= 0 ? currentIndexRef.current : 0;
          await playFromQueue(idx, queueRef.current, queueSourceRef.current, positionRef.current);
        } else if (tracks.length > 0) {
          await playFromQueue(0, tracks, 'Все треки', 0);
        }
        return;
      }
      await soundRef.current.setRateAsync(activeMode.rate, false);
      await soundRef.current.playAsync();
      await soundRef.current.setRateAsync(activeMode.rate, false);
      setIsPlaying(true);
      isPlayingRef.current = true;
      await syncNotificationSession(currentTrackRef.current, true, false);
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e?.message || String(e));
    }
  };

  const togglePlay = async () => {
    if (!soundRef.current) {
      if (queueRef.current.length > 0) {
        const idx = currentIndexRef.current >= 0 ? currentIndexRef.current : 0;
        await playFromQueue(idx, queueRef.current, queueSourceRef.current, positionRef.current);
      } else if (tracks.length > 0) {
        await playFromQueue(0, tracks, 'Все треки', 0);
      } else {
        setTab('library');
      }
      return;
    }

    if (isPlayingRef.current) {
      await pausePlayback();
    } else {
      await resumePlayback();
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
    setCurrentIndex(nextIdx);
    currentIndexRef.current = nextIdx;
    persistCurrentSnapshot({ queue: nextQ });
  };

  useEffect(() => {
    if (!TrackPlayer || !TP_Event) return;
    const subs = [
      TrackPlayer.addEventListener(TP_Event.RemotePlay, () => {
        resumePlayback();
      }),
      TrackPlayer.addEventListener(TP_Event.RemotePause, () => {
        pausePlayback();
      }),
      TrackPlayer.addEventListener(TP_Event.RemoteStop, () => {
        pausePlayback();
      }),
      TrackPlayer.addEventListener(TP_Event.RemoteNext, () => {
        playNextTrack();
      }),
      TrackPlayer.addEventListener(TP_Event.RemotePrevious, () => {
        playPrevTrack();
      }),
      TrackPlayer.addEventListener(TP_Event.RemoteSeek, async (event) => {
        if (soundRef.current && typeof event.position === 'number') {
          const ms = Math.max(0, Math.floor(event.position * 1000));
          await soundRef.current.setPositionAsync(ms).catch(() => {});
          setPosition(ms);
          positionRef.current = ms;
          persistCurrentSnapshot({ positionMs: ms });
        }
      }),
    ];
    return () => {
      subs.forEach((s) => s && s.remove && s.remove());
    };
  }, []);

  useEffect(() => {
    return () => {
      persistCurrentSnapshot({ positionMs: positionRef.current });
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
      }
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
      list.slice(0, 35).forEach((t) => fetchTrackArtwork(t));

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
          setDuration(restoredTrack.durationMs || 0);
          await fetchTrackArtwork(restoredTrack);
          await syncNotificationSession(restoredTrack, false, true);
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
    setIsPlaying(status.isPlaying);
    isPlayingRef.current = status.isPlaying;
    setDuration(status.durationMillis || 0);
    if (!isSeeking) {
      const pos = status.positionMillis || 0;
      setPosition(pos);
      positionRef.current = pos;

      const now = Date.now();
      if (now - lastSavedTickRef.current >= 3000) {
        lastSavedTickRef.current = now;
        persistCurrentSnapshot({ positionMs: pos });
      }
    }
    if (status.didJustFinish) {
      if (isRepeatRef.current) {
        const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
        if (soundRef.current) {
          soundRef.current
            .setPositionAsync(0)
            .then(() => soundRef.current.setRateAsync(activeMode.rate, false))
            .then(() => soundRef.current.playAsync())
            .catch(() => {});
        }
      } else {
        playNextTrack();
      }
    }
  };

  const playFromQueue = async (
    index,
    customQueue = null,
    sourceLabel = null,
    startPositionMs = 0
  ) => {
    const targetQueue = customQueue || queueRef.current;
    if (!targetQueue || index < 0 || index >= targetQueue.length) return;

    const track = targetQueue[index];
    const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
    const resolvedSource = sourceLabel || queueSourceRef.current || 'Все треки';
    const initialPos = startPositionMs > 0 ? startPositionMs : 0;

    currentTrackRef.current = track;
    setQueue(targetQueue);
    queueRef.current = targetQueue;
    setQueueSourceLabel(resolvedSource);
    queueSourceRef.current = resolvedSource;
    setCurrentIndex(index);
    currentIndexRef.current = index;
    setPosition(initialPos);
    positionRef.current = initialPos;
    setDuration(track.durationMs || 0);
    await fetchTrackArtwork(track);

    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        staysActiveInBackground: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
      }).catch(() => {});

      if (soundRef.current) {
        await soundRef.current.unloadAsync().catch(() => {});
        setSound(null);
      }

      const { sound: newSound } = await Audio.Sound.createAsync(
        { uri: track.uri },
        {
          shouldPlay: true,
          positionMillis: initialPos,
          rate: activeMode.rate,
          shouldCorrectPitch: false,
          progressUpdateIntervalMillis: 500,
        },
        onPlaybackStatusUpdate
      );

      if (initialPos > 0) {
        await newSound.setPositionAsync(initialPos).catch(() => {});
      }
      await newSound.setRateAsync(activeMode.rate, false).catch(() => {});
      setSound(newSound);
      soundRef.current = newSound;
      setIsPlaying(true);
      isPlayingRef.current = true;
      lastSavedTickRef.current = Date.now();
      persistCurrentSnapshot({
        track,
        queue: targetQueue,
        sourceLabel: resolvedSource,
        positionMs: initialPos,
      });
      await syncNotificationSession(track, true, true);
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e?.message || String(e));
    }
  };

  const seekBySeconds = async (deltaSec) => {
    if (!soundRef.current) return;
    try {
      const status = await soundRef.current.getStatusAsync();
      if (!status.isLoaded) return;
      const maxPos = status.durationMillis || duration || 0;
      const target = Math.max(0, Math.min(maxPos, (status.positionMillis || 0) + deltaSec * 1000));
      await soundRef.current.setPositionAsync(target);
      setPosition(target);
      positionRef.current = target;
      persistCurrentSnapshot({ positionMs: target });
    } catch (e) {
      Alert.alert('Ошибка перемотки', e?.message || String(e));
    }
  };

  const handleSeekComplete = async (valueMs) => {
    setIsSeeking(false);
    setPosition(valueMs);
    positionRef.current = valueMs;
    if (soundRef.current) {
      try {
        await soundRef.current.setPositionAsync(valueMs);
        persistCurrentSnapshot({ positionMs: valueMs });
      } catch (e) {
        Alert.alert('Ошибка перемотки', e?.message || String(e));
      }
    } else {
      persistCurrentSnapshot({ positionMs: valueMs });
    }
  };

  const handleSelectMode = async (nextMode) => {
    setModeKey(nextMode.key);
    modeKeyRef.current = nextMode.key;
    persistCurrentSnapshot({ modeKey: nextMode.key });
    if (soundRef.current) {
      try {
        await soundRef.current.setRateAsync(nextMode.rate, false);
      } catch (e) {
        Alert.alert('Ошибка режима', e?.message || String(e));
      }
    }
    await syncNotificationSession(currentTrackRef.current, isPlayingRef.current, false);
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
      return
