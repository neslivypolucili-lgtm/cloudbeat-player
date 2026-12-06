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
  Image,
} from 'react-native';
import { Audio } from 'expo-av';
import * as MediaLibrary from 'expo-media-library';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';

let TrackPlayer = null;
let TP_Capability = null;
let TP_Event = null;
try {
  const tp = require('react-native-track-player');
  TrackPlayer = tp.default || tp;
  TP_Capability = tp.Capability;
  TP_Event = tp.Event;
} catch (e) {
  TrackPlayer = null;
}

const COLORS = {
  bg: '#0A0F0C',
  surface: '#121B15',
  surfaceAlt: '#17221B',
  border: '#223328',
  accent: '#6ED385',
  accentSoft: 'rgba(110, 211, 133, 0.16)',
  accentText: '#08130B',
  text: '#EDF5EF',
  textMuted: '#8FA396',
  textDim: '#5E7265',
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
  const [notifReady, setNotifReady] = useState(false);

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
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const syncNotificationMeta = async (track, playing) => {
    if (!TrackPlayer || !track) return;
    try {
      if (!notifReady) {
        await TrackPlayer.setupPlayer();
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
          });
        }
        setNotifReady(true);
      }
      await TrackPlayer.reset();
      await TrackPlayer.add({
        id: track.id,
        url: track.uri,
        title: track.title,
        artist: 'CloudBeat Player',
      });
      // Держим TrackPlayer на паузе, чтобы он не дублировал звук expo-av и не сбивал rate
      await TrackPlayer.pause().catch(() => {});
    } catch (e) {}
  };

  const pausePlayback = async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.pauseAsync();
      }
      setIsPlaying(false);
      isPlayingRef.current = false;
    } catch (e) {}
  };

  const resumePlayback = async () => {
    const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];
    try {
      if (!soundRef.current) {
        if (queueRef.current.length > 0) {
          await playFromQueue(
            currentIndexRef.current >= 0 ? currentIndexRef.current : 0,
            queueRef.current
          );
        } else if (tracks.length > 0) {
          await playFromQueue(0, tracks);
        }
        return;
      }
      await soundRef.current.setRateAsync(activeMode.rate, false);
      await soundRef.current.playAsync();
      await soundRef.current.setRateAsync(activeMode.rate, false);
      setIsPlaying(true);
      isPlayingRef.current = true;
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e.message);
    }
  };

  const togglePlay = async () => {
    if (!soundRef.current) {
      if (queueRef.current.length > 0) {
        await playFromQueue(
          currentIndexRef.current >= 0 ? currentIndexRef.current : 0,
          queueRef.current
        );
      } else if (tracks.length > 0) {
        await playFromQueue(0, tracks);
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

  const playNextTrack = () => {
    const q = queueRef.current;
    if (!q || q.length === 0) return;
    const nextIdx = currentIndexRef.current + 1 < q.length ? currentIndexRef.current + 1 : 0;
    playFromQueue(nextIdx, q);
  };

  const playPrevTrack = () => {
    const q = queueRef.current;
    if (!q || q.length === 0) return;
    const prevIdx = currentIndexRef.current - 1 >= 0 ? currentIndexRef.current - 1 : q.length - 1;
    playFromQueue(prevIdx, q);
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
    if (status.didJustFinish && !status.isLooping) {
      playNextTrack();
    }
  };

  const playFromQueue = async (index, customQueue = null) => {
    const targetQueue = customQueue || queueRef.current;
    if (!targetQueue || index < 0 || index >= targetQueue.length) return;

    const track = targetQueue[index];
    const activeMode = MODES.find((m) => m.key === modeKeyRef.current) || MODES[0];

    setQueue(targetQueue);
    queueRef.current = targetQueue;
    setCurrentIndex(index);
    currentIndexRef.current = index;
    setTab('player');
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

      setSound(newSound);
      soundRef.current = newSound;
      setIsPlaying(true);
      isPlayingRef.current = true;
      syncNotificationMeta(track, true);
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

  const playPlaylist = (playlist) => {
    const mapById = new Map(tracks.map((t) => [t.id, t]));
    const list = (playlist.trackIds || []).map((id) => mapById.get(id)).filter(Boolean);
    if (list.length === 0) {
      Alert.alert('Плейлист пуст', 'Добавьте в него треки из вкладки «Треки».');
      return;
    }
    playFromQueue(0, list);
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
          <Text style={styles.header}>CloudBeat Player</Text>

          <View style={styles.coverBox}>
            <Ionicons name="musical-notes" size={76} color={COLORS.accent} />
          </View>

          <Text style={styles.trackTitle} numberOfLines={1}>
            {currentTrack ? currentTrack.title : 'Выберите трек или плейлист'}
          </Text>
          <Text style={styles.trackSub}>
            {currentTrack
              ? `${currentMode.label} (${currentMode.rate}x) • ${currentMode.hint}`
              : 'Фоновый режим активен'}
          </Text>

          <View style={styles.sliderBox}>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={duration > 0 ? duration : 1}
              value={Math.min(position, duration > 0 ? duration : 1)}
              minimumTrackTintColor={COLORS.accent}
              maximumTrackTintColor={COLORS.border}
              thumbTintColor={COLORS.accent}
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
            <TouchableOpacity style={styles.seekBtn} onPress={() => seekBySeconds(-10)}>
              <Ionicons name="play-back" size={18} color={COLORS.text} />
              <Text style={styles.seekText}>-10с</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.seekBtn} onPress={() => seekBySeconds(10)}>
              <Text style={styles.seekText}>+10с</Text>
              <Ionicons name="play-forward" size={18} color={COLORS.text} />
            </TouchableOpacity>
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

          <View style={styles.controls}>
            <TouchableOpacity style={styles.navBtn} onPress={playPrevTrack}>
              <Ionicons name="play-skip-back" size={26} color={COLORS.text} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.playBtn} onPress={togglePlay}>
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={32}
                color={COLORS.accentText}
              />
            </TouchableOpacity>

            <TouchableOpacity style={styles.navBtn} onPress={playNextTrack}>
              <Ionicons name="play-skip-forward" size={26} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>
      )}
      {tab === 'library' && (
        <View style={styles.screen}>
          <View style={styles.topRow}>
            <Text style={styles.header}>
              Треки ({searchQuery.trim() ? `${filteredTracks.length}/${tracks.length}` : tracks.length})
            </Text>
            <TouchableOpacity style={styles.chipBtn} onPress={loadLocalTracks}>
              <Ionicons name="refresh" size={18} color={COLORS.text} />
              <Text style={styles.chipText}>Обновить</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={COLORS.textDim} />
            <TextInput
              style={styles.searchInput}
              placeholder="Поиск трека..."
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
                      onPress={() => playFromQueue(realIndex >= 0 ? realIndex : 0, tracks)}
                    >
                      <Ionicons
                        name={isCurrent && isPlaying ? 'volume-high' : 'musical-note'}
                        size={22}
                        color={COLORS.accent}
                      />
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.rowSub}>
                          {item.durationMs > 0 ? formatTime(item.durationMs) : 'Аудио'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.addPlBtn}
                      onPress={() => setPickerTrack(item)}
                    >
                      <Ionicons name="add" size={20} color={COLORS.accent} />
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
          <Text style={styles.header}>Плейлисты</Text>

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
              renderItem={({ item }) => (
                <View style={styles.rowCard}>
                  <TouchableOpacity
                    style={styles.rowMain}
                    onPress={() => {
                      setPlaylistSearchQuery('');
                      setActivePlaylistId(item.id);
                    }}
                  >
                    <Ionicons name="albums-outline" size={22} color={COLORS.accent} />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Text style={styles.rowTitle}>{item.name}</Text>
                      <Text style={styles.rowSub}>Треков: {item.trackIds.length}</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.playSmallBtn}
                    onPress={() => playPlaylist(item)}
                  >
                    <Ionicons name="play" size={18} color={COLORS.accentText} />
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
                  <Ionicons name="arrow-back" size={18} color={COLORS.text} />
                  <Text style={styles.chipText}>Все плейлисты</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.playSmallBtn}
                  onPress={() => playPlaylist(activePlaylist)}
                >
                  <Ionicons name="play" size={18} color={COLORS.accentText} />
                </TouchableOpacity>
              </View>

              <Text style={styles.playlistTitle}>{activePlaylist.name}</Text>

              <View style={styles.searchBox}>
                <Ionicons name="search" size={18} color={COLORS.textDim} />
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
                ListEmptyComponent={
                  <Text style={styles.empty}>
                    {playlistSearchQuery.trim()
                      ? 'В этом плейлисте ничего не найдено'
                      : 'В этом плейлисте пока пусто. Нажмите «+» рядом с треком во вкладке «Треки».'}
                  </Text>
                }
                renderItem={({ item }) => {
                  const realPlIndex = rawPlaylistTracks.findIndex((t) => t.id === item.id);
                  return (
                    <View style={styles.rowCard}>
                      <TouchableOpacity
                        style={styles.rowMain}
                        onPress={() =>
                          playFromQueue(realPlIndex >= 0 ? realPlIndex : 0, rawPlaylistTracks)
                        }
                      >
                        <Ionicons name="musical-note" size={20} color={COLORS.accent} />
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
            <Text style={styles.modalSub}>Выберите плейлист:</Text>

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
            name="play-circle"
            size={24}
            color={tab === 'player' ? COLORS.accent : COLORS.textDim}
          />
          <Text style={[styles.tabText, tab === 'player' && styles.tabActive]}>Плеер</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('library')} style={styles.tabItem}>
          <Ionicons
            name="list"
            size={24}
            color={tab === 'library' ? COLORS.accent : COLORS.textDim}
          />
          <Text style={[styles.tabText, tab === 'library' && styles.tabActive]}>Треки</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('playlists')} style={styles.tabItem}>
          <Ionicons
            name="albums"
            size={24}
            color={tab === 'playlists' ? COLORS.accent : COLORS.textDim}
          />
          <Text style={[styles.tabText, tab === 'playlists' && styles.tabActive]}>
            Плейлисты
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  screen: { flex: 1, padding: 20, backgroundColor: COLORS.bg },
  header: { color: COLORS.text, fontSize: 22, fontWeight: '700' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    fontSize: 14,
    paddingVertical: 2,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  coverBox: {
    width: 176,
    height: 176,
    borderRadius: 26,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 14,
  },
  trackTitle: { color: COLORS.text, fontSize: 19, fontWeight: '700', textAlign: 'center' },
  trackSub: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4 },
  sliderBox: { marginTop: 14 },
  slider: { width: '100%', height: 34 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  timeText: { color: COLORS.textMuted, fontSize: 12 },
  seekRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 8,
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
  seekText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 18,
  },
  modeBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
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
    marginTop: 22,
  },
  navBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    paddingRight: 10,
  },
  rowCardActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.surfaceAlt,
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    padding: 14,
  },
  rowTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  rowSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  addPlBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.accentSoft,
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
    marginTop: 14,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 14,
  },
  createBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  createBtnText: { color: COLORS.accentText, fontWeight: '700', fontSize: 14 },
  subHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  playlistTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  empty: { color: COLORS.textDim, textAlign: 'center', marginTop: 32, lineHeight: 20 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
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
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: '#0D1410',
    paddingVertical: 10,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabText: { color: COLORS.textDim, fontSize: 12, marginTop: 4 },
  tabActive: { color: COLORS.accent, fontWeight: '600' },
});
                           
