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
} from 'react-native';
import { Audio } from 'expo-av';
import * as MediaLibrary from 'expo-media-library';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';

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

const COLORS = {
  bg: '#060A08',
  surface: '#0E1612',
  surfaceAlt: '#122119',
  surfaceCard: '#0B120E',
  border: '#1B2B22',
  accent: '#6ED385',
  accentBright: '#7CE494',
  accentSoft: 'rgba(110, 211, 133, 0.14)',
  accentGlow: 'rgba(110, 211, 133, 0.36)',
  accentText: '#07140A',
  text: '#EDF5EF',
  textMuted: '#8FA396',
  textDim: '#5A6E61',
};

const MODES = [
  { key: 'normal', label: '1x', rate: 1.0, hint: 'Обычный темп и тон' },
  { key: 'slowed', label: 'Slowed', rate: 0.82, hint: 'Замедление + ниже тон' },
  { key: 'speedup', label: 'Speed Up', rate: 1.22, hint: 'Ускорение + выше тон' },
];

function formatTime(millis) {
  if (!millis || millis < 0) return '0:00';
  const totalSec = Math.floor(millis / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function App() {
  const [tab, setTab] = useState('player');

  const [tracks, setTracks] = useState([]);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState('');

  const [playlists, setPlaylists] = useState([
    { id: 'pl_default', name: 'Избранное', trackIds: [] },
  ]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [activePlaylistId, setActivePlaylistId] = useState(null);
  const [pickerTrack, setPickerTrack] = useState(null);

  const [queue, setQueue] = useState([]);
  const queueRef = useRef([]);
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

  const notifReadyRef = useRef(false);
  const lastNotifTrackIdRef = useRef(null);

  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);

  const currentMode = MODES.find((m) => m.key === modeKey) || MODES[0];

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
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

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

  const setNotifPlaybackState = async (playing) => {
    if (!TrackPlayer || !TP_State) return;
    try {
      await TrackPlayer.setPlaybackState({
        state: playing ? TP_State.Playing : TP_State.Paused,
      });
    } catch (e) {
      try {
        if (playing) {
          await TrackPlayer.play().catch(() => {});
        } else {
          await TrackPlayer.pause().catch(() => {});
        }
      } catch (_) {}
    }
  };

  const syncNotificationTrack = async (track, playing) => {
    if (!TrackPlayer || !track) return;
    try {
      const ok = await ensureNotificationSetup();
      if (!ok) return;
      if (lastNotifTrackIdRef.current !== track.id) {
        await TrackPlayer.reset().catch(() => {});
        await TrackPlayer.add({
          id: track.id,
          url: track.uri,
          title: track.title,
          artist: 'CloudBeat Player',
          duration: track.durationMs ? track.durationMs / 1000 : undefined,
        }).catch(() => {});
        lastNotifTrackIdRef.current = track.id;
      }
      await setNotifPlaybackState(playing);
    } catch (e) {}
  };

  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    }).catch(() => {});
    ensureNotificationSetup().catch(() => {});
  }, []);

  const pausePlayback = async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.pauseAsync();
      }
      setIsPlaying(false);
      isPlayingRef.current = false;
      await setNotifPlaybackState(false);
    } catch (e) {}
  };

  const resumePlayback = async () => {
    const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
    try {
      if (!soundRef.current) {
        if (queueRef.current.length > 0) {
          await playFromQueue(
            currentIndexRef.current >= 0 ? currentIndexRef.current : 0,
            queueRef.current,
            false
          );
        } else if (tracks.length > 0) {
          await playFromQueue(0, tracks, false);
        }
        return;
      }
      await soundRef.current.setRateAsync(activeMode.rate, false);
      await soundRef.current.playAsync();
      await soundRef.current.setRateAsync(activeMode.rate, false);
      setIsPlaying(true);
      isPlayingRef.current = true;
      await setNotifPlaybackState(true);
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e.message);
    }
  };

  const togglePlay = async () => {
    if (!soundRef.current) {
      if (queueRef.current.length > 0) {
        await playFromQueue(
          currentIndexRef.current >= 0 ? currentIndexRef.current : 0,
          queueRef.current,
          false
        );
      } else if (tracks.length > 0) {
        await playFromQueue(0, tracks, false);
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
      playFromQueue(nextIdx, q, false);
    }
  };

  const playPrevTrack = () => {
    const q = queueRef.current;
    if (!q || q.length === 0) return;
    const prevIdx = currentIndexRef.current - 1 >= 0 ? currentIndexRef.current - 1 : q.length - 1;
    playFromQueue(prevIdx, q, false);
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
        }
      }),
    ];
    return () => {
      subs.forEach((s) => s && s.remove && s.remove());
    };
  }, []);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
      }
    };
  }, []);

  const loadLocalTracks = async () => {
    setLoadingTracks(true);
    setPermissionDenied(false);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        setPermissionDenied(true);
        setLoadingTracks(false);
        Alert.alert(
          'Нет доступа к музыке',
          'Разрешите доступ к аудиофайлам в настройках приложения, чтобы загрузить треки.'
        );
        return;
      }

      const media = await MediaLibrary.getAssetsAsync({
        mediaType: MediaLibrary.MediaType.audio,
        first: 500,
        sortBy: [MediaLibrary.SortBy.default],
      });

      const list = (media.assets || []).map((asset) => ({
        id: asset.id,
        title: (asset.filename || 'Без названия').replace(/\.[^/.]+$/, ''),
        uri: asset.uri,
        durationMs: (asset.duration || 0) * 1000,
      }));

      setTracks(list);
      if (queueRef.current.length === 0 && list.length > 0) {
        setQueue(list);
        queueRef.current = list;
      }
    } catch (e) {
      Alert.alert('Ошибка загрузки треков', e.message);
    }
    setLoadingTracks(false);
  };

  useEffect(() => {
    if ((tab === 'library' || tab === 'playlists') && tracks.length === 0) {
      loadLocalTracks();
    }
  }, [tab]);

  const onPlaybackStatusUpdate = (status) => {
    if (!status.isLoaded) return;
    setIsPlaying(status.isPlaying);
    isPlayingRef.current = status.isPlaying;
    setDuration(status.durationMillis || 0);
    if (!isSeeking) {
      setPosition(status.positionMillis || 0);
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

  const playFromQueue = async (index, customQueue = null, openPlayerTab = false) => {
    const targetQueue = customQueue || queueRef.current;
    if (!targetQueue || index < 0 || index >= targetQueue.length) return;

    const track = targetQueue[index];
    const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];

    setQueue(targetQueue);
    queueRef.current = targetQueue;
    setCurrentIndex(index);
    currentIndexRef.current = index;
    if (openPlayerTab) {
      setTab('player');
    }
    setPosition(0);
    setDuration(track.durationMs || 0);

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
          rate: activeMode.rate,
          shouldCorrectPitch: false,
          progressUpdateIntervalMillis: 500,
        },
        onPlaybackStatusUpdate
      );

      await newSound.setRateAsync(activeMode.rate, false).catch(() => {});
      setSound(newSound);
      soundRef.current = newSound;
      setIsPlaying(true);
      isPlayingRef.current = true;
      await syncNotificationTrack(track, true);
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e.message);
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
    } catch (e) {
      Alert.alert('Ошибка перемотки', e.message);
    }
  };

  const handleSeekComplete = async (valueMs) => {
    setIsSeeking(false);
    setPosition(valueMs);
    if (soundRef.current) {
      try {
        await soundRef.current.setPositionAsync(valueMs);
      } catch (e) {
        Alert.alert('Ошибка перемотки', e.message);
      }
    }
  };

  const handleSelectMode = async (nextMode) => {
    setModeKey(nextMode.key);
    modeKeyRef.current = nextMode.key;
    if (soundRef.current) {
      try {
        await soundRef.current.setRateAsync(nextMode.rate, false);
      } catch (e) {
        Alert.alert('Ошибка режима', e.message);
      }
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
    setPlaylists((prev) => [...prev, created]);
    setNewPlaylistName('');
    setActivePlaylistId(created.id);
  };

  const toggleTrackInPlaylist = (playlistId, trackId) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.trackIds.includes(trackId);
        return {
          ...pl,
          trackIds: exists ? pl.trackIds.filter((id) => id !== trackId) : [...pl.trackIds, trackId],
        };
      })
    );
  };

  const playPlaylist = (playlist, shuffled = false) => {
    const mapById = new Map(tracks.map((t) => [t.id, t]));
    const list = (playlist.trackIds || []).map((id) => mapById.get(id)).filter(Boolean);
    if (list.length === 0) {
      Alert.alert('Плейлист пуст', 'Добавьте в него треки из вкладки «Треки».');
      return;
    }
    if (shuffled) {
      setIsShuffle(true);
      isShuffleRef.current = true;
      const rndIdx = Math.floor(Math.random() * list.length);
      playFromQueue(rndIdx, list, false);
    } else {
      playFromQueue(0, list, false);
    }
  };

  const currentTrack = currentIndex >= 0 && queue[currentIndex] ? queue[currentIndex] : null;
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;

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

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {tab === 'player' && (
        <View style={styles.screen}>
          <View style={styles.topRow}>
            <Text style={styles.header}>
              CloudBeat <Text style={styles.headerAccent}>Player</Text>
            </Text>
            <TouchableOpacity style={styles.iconCircleBtn} onPress={() => setTab('library')}>
              <Ionicons name="search" size={18} color={COLORS.accent} />
            </TouchableOpacity>
          </View>

          <View style={styles.playerCard}>
            <View style={styles.coverGlowWrap}>
              <View style={styles.coverBox}>
                <Ionicons name="musical-notes" size={74} color={COLORS.accent} />
              </View>
            </View>

            <View style={styles.metaCenter}>
              <Text style={styles.trackTitle} numberOfLines={1}>
                {currentTrack ? currentTrack.title : 'Выберите трек или плейлист'}
              </Text>
              <Text style={styles.trackSub} numberOfLines={1}>
                {currentTrack
                  ? `${currentMode.label} (${currentMode.rate}x) • ${currentMode.hint}`
                  : 'Фоновый режим активен'}
              </Text>
            </View>

            <View style={styles.modeRow}>
              {MODES.map((m) => {
                const active = modeKey === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    style={[styles.modeBtn, active && styles.modeBtnActive]}
                    onPress={() => handleSelectMode(m)}
                  >
                    <Text style={[styles.modeText, active && styles.modeTextActive]}>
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
                value={Math.min(position, duration > 0 ? duration : 1)}
                minimumTrackTintColor={COLORS.accent}
                maximumTrackTintColor="#1E3025"
                thumbTintColor={COLORS.accentBright}
                onSlidingStart={() => setIsSeeking(true)}
                onValueChange={(val) => setPosition(val)}
                onSlidingComplete={handleSeekComplete}
              />
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatTime(position)}</Text>
                <Text style={styles.timeText}>{formatTime(duration)}</Text>
              </View>
            </View>

            <View style={styles.seekRow}>
              <TouchableOpacity
                style={[styles.miniToggleBtn, isShuffle && styles.miniToggleBtnActive]}
                onPress={toggleShuffle}
              >
                <Ionicons
                  name="shuffle"
                  size={17}
                  color={isShuffle ? COLORS.accentText : COLORS.textMuted}
                />
              </TouchableOpacity>

              <TouchableOpacity style={styles.seekBtn} onPress={() => seekBySeconds(-10)}>
                <Ionicons name="play-back" size={14} color={COLORS.textMuted} />
                <Text style={styles.seekText}>-10с</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.seekBtn} onPress={() => seekBySeconds(10)}>
                <Text style={styles.seekText}>+10с</Text>
                <Ionicons name="play-forward" size={14} color={COLORS.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.miniToggleBtn, isRepeat && styles.miniToggleBtnActive]}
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
              <TouchableOpacity style={styles.navBtn} onPress={playPrevTrack}>
                <Ionicons name="play-skip-back" size={22} color={COLORS.text} />
              </TouchableOpacity>

              <TouchableOpacity style={styles.playBtnGlow} onPress={togglePlay}>
                <View style={styles.playBtn}>
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={28}
                    color={COLORS.accentText}
                  />
                </View>
              </TouchableOpacity>

              <TouchableOpacity style={styles.navBtn} onPress={playNextTrack}>
                <Ionicons name="play-skip-forward" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {tab === 'library' && (
        <View style={styles.screen}>
          <View style={styles.topRow}>
            <Text style={styles.header}>
              {searchQuery.trim()
                ? `Треки (${filteredTracks.length}/${tracks.length})`
                : `Треки (${tracks.length})`}
            </Text>
            <TouchableOpacity style={styles.chipBtn} onPress={loadLocalTracks}>
              <Ionicons name="refresh" size={16} color={COLORS.textMuted} />
              <Text style={styles.chipText}>Обновить</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Поиск по трекам..."
              placeholderTextColor={COLORS.textDim}
              selectionColor="rgba(110, 211, 133, 0.35)"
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
            <FlatList
              data={filteredTracks}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: currentTrack ? 86 : 16 }}
              ListEmptyComponent={
                <Text style={styles.empty}>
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
                  <View style={[styles.rowCard, isCurrent && styles.rowCardActive]}>
                    <TouchableOpacity
                      style={styles.rowMain}
                      onPress={() => playFromQueue(realIndex >= 0 ? realIndex : 0, tracks, false)}
                    >
                      <Ionicons
                        name={isCurrent && isPlaying ? 'volume-high' : 'musical-note'}
                        size={20}
                        color={isCurrent ? COLORS.accentBright : COLORS.accent}
                      />
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text
                          style={[styles.rowTitle, isCurrent && styles.rowTitleActive]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text style={styles.rowSub}>
                          {item.durationMs > 0 ? formatTime(item.durationMs) : 'Аудио'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.moreBtn}
                      onPress={() => setPickerTrack(item)}
                    >
                      <Ionicons name="ellipsis-vertical" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          )}
        </View>
      )}

      {tab === 'playlists' && (
        <View style={styles.screen}>
          <View style={styles.topRow}>
            <Text style={styles.header}>Плейлисты</Text>
          </View>

          <View style={styles.createBox}>
            <TextInput
              style={styles.input}
              placeholder="Название плейлиста..."
              placeholderTextColor={COLORS.textDim}
              selectionColor="rgba(110, 211, 133, 0.35)"
              underlineColorAndroid="transparent"
              autoCorrect={false}
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
            />
            <TouchableOpacity style={styles.createBtn} onPress={createPlaylist}>
              <Text style={styles.createBtnText}>Создать</Text>
            </TouchableOpacity>
          </View>

          {!activePlaylist ? (
            <FlatList
              data={playlists}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: currentTrack ? 86 : 16 }}
              renderItem={({ item }) => (
                <View style={styles.rowCard}>
                  <TouchableOpacity
                    style={styles.rowMain}
                    onPress={() => {
                      setPlaylistSearchQuery('');
                      setActivePlaylistId(item.id);
                    }}
                  >
                    <View style={styles.plIconBox}>
                      <Ionicons name="folder-open" size={18} color={COLORS.accent} />
                    </View>
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Text style={styles.rowTitle}>{item.name}</Text>
                      <Text style={styles.rowSub}>Треков: {item.trackIds.length}</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.shuffleSmallBtn}
                    onPress={() => playPlaylist(item, true)}
                  >
                    <Ionicons name="shuffle" size={16} color={COLORS.textMuted} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.playSmallBtn}
                    onPress={() => playPlaylist(item, false)}
                  >
                    <Ionicons name="play" size={16} color={COLORS.accentText} />
                  </TouchableOpacity>
                </View>
              )}
            />
          ) : (
            <View style={{ flex: 1 }}>
              <View style={styles.subHeaderRow}>
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={() => {
                    setPlaylistSearchQuery('');
                    setActivePlaylistId(null);
                  }}
                >
                  <Ionicons name="arrow-back" size={16} color={COLORS.text} />
                  <Text style={styles.chipText}>Все плейлисты</Text>
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={styles.shuffleSmallBtn}
                    onPress={() => playPlaylist(activePlaylist, true)}
                  >
                    <Ionicons name="shuffle" size={16} color={COLORS.textMuted} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.playSmallBtn}
                    onPress={() => playPlaylist(activePlaylist, false)}
                  >
                    <Ionicons name="play" size={16} color={COLORS.accentText} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.playlistTitle}>{activePlaylist.name}</Text>

              <View style={styles.searchBox}>
                <Ionicons name="search" size={17} color={COLORS.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Поиск в плейлисте..."
                  placeholderTextColor={COLORS.textDim}
                  selectionColor="rgba(110, 211, 133, 0.35)"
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

              <FlatList
                data={filteredPlaylistTracks}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: currentTrack ? 86 : 16 }}
                ListEmptyComponent={
                  <Text style={styles.empty}>
                    {playlistSearchQuery.trim()
                      ? 'В этом плейлисте ничего не найдено'
                      : 'В этом плейлисте пока пусто. Откройте меню трека во вкладке «Треки», чтобы добавить.'}
                  </Text>
                }
                renderItem={({ item }) => {
                  const realPlIndex = rawPlaylistTracks.findIndex((t) => t.id === item.id);
                  const isCurrent = currentTrack?.id === item.id;
                  return (
                    <View style={[styles.rowCard, isCurrent && styles.rowCardActive]}>
                      <TouchableOpacity
                        style={styles.rowMain}
                        onPress={() =>
                          playFromQueue(realPlIndex >= 0 ? realPlIndex : 0, rawPlaylistTracks, false)
                        }
                      >
                        <Ionicons
                          name={isCurrent && isPlaying ? 'volume-high' : 'musical-note'}
                          size={20}
                          color={COLORS.accent}
                        />
                        <View style={{ marginLeft: 12, flex: 1 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.rowSub}>{formatTime(item.durationMs)}</Text>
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
            </View>
          )}
        </View>
      )}

      {tab !== 'player' && currentTrack && (
        <View style={styles.miniPlayer}>
          <TouchableOpacity
            style={styles.miniChevronBtn}
            onPress={() => setTab('player')}
          >
            <Ionicons name="chevron-up" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.miniMain}
            activeOpacity={0.85}
            onPress={() => setTab('player')}
          >
            <View style={styles.miniIcon}>
              <Ionicons name="musical-notes" size={17} color={COLORS.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.miniTitle} numberOfLines={1}>
                {currentTrack.title}
              </Text>
              <Text style={styles.miniSub}>
                {currentMode.label} • {formatTime(position)}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.miniPlayBtn}
            onPress={togglePlay}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={18}
              color={COLORS.accentText}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.miniNextBtn}
            onPress={playNextTrack}
          >
            <Ionicons name="play-skip-forward" size={18} color={COLORS.text} />
          </TouchableOpacity>
        </View>
      )}

      <Modal
        visible={!!pickerTrack}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerTrack(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {pickerTrack ? pickerTrack.title : ''}
            </Text>
            <Text style={styles.modalSub}>Добавить в плейлист:</Text>

            {playlists.map((pl) => {
              const inside = pickerTrack ? pl.trackIds.includes(pickerTrack.id) : false;
              return (
                <TouchableOpacity
                  key={pl.id}
                  style={styles.modalOption}
                  onPress={() => {
                    if (pickerTrack) toggleTrackInPlaylist(pl.id, pickerTrack.id);
                  }}
                >
                  <Text style={styles.rowTitle}>{pl.name}</Text>
                  <Ionicons
                    name={inside ? 'checkmark-circle' : 'add-circle-outline'}
                    size={22}
                    color={inside ? COLORS.accent : COLORS.textMuted}
                  />
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity style={styles.closeModalBtn} onPress={() => setPickerTrack(null)}>
              <Text style={styles.chipText}>Готово</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View style={styles.tabBar}>
        <TouchableOpacity onPress={() => setTab('player')} style={styles.tabItem}>
          <Ionicons
            name="play-circle-outline"
            size={22}
            color={tab === 'player' ? COLORS.accent : COLORS.textDim}
          />
          <Text style={[styles.tabText, tab === 'player' && styles.tabActive]}>Плеер</Text>
          {tab === 'player' && <View style={styles.tabDot} />}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('library')} style={styles.tabItem}>
          <Ionicons
            name="list"
            size={22}
            color={tab === 'library' ? COLORS.accent : COLORS.textDim}
          />
          <Text style={[styles.tabText, tab === 'library' && styles.tabActive]}>Треки</Text>
          {tab === 'library' && <View style={styles.tabDot} />}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('playlists')} style={styles.tabItem}>
          <Ionicons
            name="albums-outline"
            size={22}
            color={tab === 'playlists' ? COLORS.accent : COLORS.textDim}
          />
          <Text style={[styles.tabText, tab === 'playlists' && styles.tabActive]}>
            Плейлисты
          </Text>
          {tab === 'playlists' && <View style={styles.tabDot} />}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  screen: { flex: 1, paddingHorizontal: 18, paddingTop: 14, backgroundColor: COLORS.bg },
  header: { color: COLORS.text, fontSize: 22, fontWeight: '700' },
  headerAccent: { color: COLORS.accent, fontWeight: '700' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playerCard: {
    flex: 1,
    backgroundColor: COLORS.surfaceCard,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#192A20',
    paddingHorizontal: 18,
    paddingVertical: 20,
    marginBottom: 10,
    justifyContent: 'space-between',
  },
  coverGlowWrap: {
    alignSelf: 'center',
    borderRadius: 34,
    padding: 4,
    backgroundColor: 'rgba(110, 211, 133, 0.08)',
    borderWidth: 1,
    borderColor: COLORS.accentGlow,
  },
  coverBox: {
    width: 172,
    height: 172,
    borderRadius: 30,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: '#233A2C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  metaCenter: {
    alignItems: 'center',
    marginTop: 6,
  },
  trackTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '700',
    textAlign: 'center',
  },
  trackSub: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 5,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    fontSize: 14,
    paddingVertical: 1,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  sliderBox: { marginTop: 4 },
  slider: { width: '100%', height: 30 },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginTop: -2,
  },
  timeText: { color: COLORS.textMuted, fontSize: 12 },
  seekRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  miniToggleBtn: {
    width: 40,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniToggleBtnActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  seekText: { color: COLORS.text, fontSize: 12.5, fontWeight: '600' },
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
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modeBtnActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  modeText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
  modeTextActive: { color: COLORS.accentText, fontWeight: '700' },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    marginTop: 8,
  },
  navBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtnGlow: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(110, 211, 133, 0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    paddingRight: 8,
    gap: 6,
  },
  rowCardActive: {
    borderColor: 'rgba(110, 211, 133, 0.55)',
    backgroundColor: COLORS.surfaceAlt,
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingVertical: 14,
    paddingLeft: 14,
  },
  rowTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  rowTitleActive: { color: COLORS.text },
  rowSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  plIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.accentSoft,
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
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playSmallBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.accent,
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
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 14,
  },
  createBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  createBtnText: { color: COLORS.accentText, fontWeight: '700', fontSize: 14 },
  subHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  playlistTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
  },
  empty: { color: COLORS.textDim, textAlign: 'center', marginTop: 32, lineHeight: 20 },
  miniPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingLeft: 6,
    paddingRight: 10,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#0E1712',
    borderWidth: 1,
    borderColor: '#1E3126',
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
  miniIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.accentSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  miniSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 1 },
  miniPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.accent,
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
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
  },
  modalTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  modalSub: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 14 },
  modalOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  closeModalBtn: {
    marginTop: 16,
    alignSelf: 'flex-end',
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#16241C',
    backgroundColor: '#070C09',
    paddingTop: 10,
    paddingBottom: 8,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabText: { color: COLORS.textDim, fontSize: 11.5, marginTop: 3 },
  tabActive: { color: COLORS.accent, fontWeight: '600' },
  tabDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: COLORS.accent,
    marginTop: 3,
  },
});
