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
} from 'react-native';
import { Audio } from 'expo-av';
import * as MediaLibrary from 'expo-media-library';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';

const SPEEDS = [1, 1.25, 1.5, 2];

function formatTime(millis) {
  if (!millis || millis < 0) return '0:00';
  const totalSec = Math.floor(millis / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function App() {
  const [tab, setTab] = useState('player'); // 'player' | 'library'
  const [tracks, setTracks] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const [sound, setSound] = useState(null);
  const soundRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);

  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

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
          'Разрешите доступ к аудиофайлам в настройках приложения, чтобы видеть треки с телефона.'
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
    } catch (e) {
      Alert.alert('Ошибка загрузки треков', e.message);
    }
    setLoadingTracks(false);
  };

  useEffect(() => {
    if (tab === 'library' && tracks.length === 0) {
      loadLocalTracks();
    }
  }, [tab]);

  const onPlaybackStatusUpdate = (status) => {
    if (!status.isLoaded) return;
    setIsPlaying(status.isPlaying);
    setDuration(status.durationMillis || 0);
    if (!isSeeking) {
      setPosition(status.positionMillis || 0);
    }
    if (status.didJustFinish && !status.isLooping) {
      playNextTrack();
    }
  };

  const playTrackAtIndex = async (index, listOverride = null) => {
    const list = listOverride || tracks;
    if (!list || index < 0 || index >= list.length) return;

    const track = list[index];
    setCurrentIndex(index);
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
          rate: speedRef.current,
          shouldCorrectPitch: true,
          progressUpdateIntervalMillis: 500,
        },
        onPlaybackStatusUpdate
      );

      setSound(newSound);
      setIsPlaying(true);
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e.message);
    }
  };

  const playNextTrack = () => {
    if (tracks.length === 0) return;
    const nextIdx = currentIndex + 1 < tracks.length ? currentIndex + 1 : 0;
    playTrackAtIndex(nextIdx);
  };

  const playPrevTrack = () => {
    if (tracks.length === 0) return;
    const prevIdx = currentIndex - 1 >= 0 ? currentIndex - 1 : tracks.length - 1;
    playTrackAtIndex(prevIdx);
  };

  const togglePlay = async () => {
    if (!soundRef.current) {
      if (tracks.length > 0) {
        await playTrackAtIndex(currentIndex >= 0 ? currentIndex : 0);
      } else {
        setTab('library');
      }
      return;
    }

    try {
      if (isPlaying) {
        await soundRef.current.pauseAsync();
        setIsPlaying(false);
      } else {
        await soundRef.current.setRateAsync(speedRef.current, true);
        await soundRef.current.playAsync();
        setIsPlaying(true);
      }
    } catch (e) {
      Alert.alert('Ошибка паузы/пуска', e.message);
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

  const handleSpeedChange = async (nextSpeed) => {
    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    if (soundRef.current) {
      try {
        await soundRef.current.setRateAsync(nextSpeed, true);
      } catch (e) {
        Alert.alert('Ошибка скорости', e.message);
      }
    }
  };

  const currentTrack = currentIndex >= 0 ? tracks[currentIndex] : null;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0E14" />

      {tab === 'player' && (
        <View style={styles.screen}>
          <Text style={styles.header}>CloudBeat Player</Text>

          <View style={styles.coverBox}>
            <Ionicons name="musical-notes" size={76} color="#7C5CFF" />
          </View>

          <Text style={styles.trackTitle} numberOfLines={1}>
            {currentTrack ? currentTrack.title : 'Выберите трек во вкладке «Треки»'}
          </Text>
          <Text style={styles.trackSub}>
            {currentTrack ? `Скорость: ${speed}x • Фон активен` : 'Локальная музыка'}
          </Text>

          {/* Полоса перемотки и таймер */}
          <View style={styles.sliderBox}>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={duration > 0 ? duration : 1}
              value={Math.min(position, duration > 0 ? duration : 1)}
              minimumTrackTintColor="#7C5CFF"
              maximumTrackTintColor="#283248"
              thumbTintColor="#7C5CFF"
              onSlidingStart={() => setIsSeeking(true)}
              onValueChange={(val) => setPosition(val)}
              onSlidingComplete={handleSeekComplete}
            />
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatTime(position)}</Text>
              <Text style={styles.timeText}>{formatTime(duration)}</Text>
            </View>
          </View>

          {/* Перемотка -10s / +10s */}
          <View style={styles.seekRow}>
            <TouchableOpacity style={styles.seekBtn} onPress={() => seekBySeconds(-10)}>
              <Ionicons name="play-back" size={18} color="#F8FAFC" />
              <Text style={styles.seekText}>-10с</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.seekBtn} onPress={() => seekBySeconds(10)}>
              <Text style={styles.seekText}>+10с</Text>
              <Ionicons name="play-forward" size={18} color="#F8FAFC" />
            </TouchableOpacity>
          </View>

          {/* Скорость воспроизведения */}
          <View style={styles.speedRow}>
            {SPEEDS.map((item) => {
              const active = speed === item;
              return (
                <TouchableOpacity
                  key={item}
                  style={[styles.speedBtn, active && styles.speedBtnActive]}
                  onPress={() => handleSpeedChange(item)}
                >
                  <Text style={[styles.speedText, active && styles.speedTextActive]}>
                    {item}x
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Основные кнопки управления */}
          <View style={styles.controls}>
            <TouchableOpacity style={styles.navBtn} onPress={playPrevTrack}>
              <Ionicons name="play-skip-back" size={28} color="#F8FAFC" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.playBtn} onPress={togglePlay}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={34} color="#FFF" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.navBtn} onPress={playNextTrack}>
              <Ionicons name="play-skip-forward" size={28} color="#F8FAFC" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {tab === 'library' && (
        <View style={styles.screen}>
          <View style={styles.libHeaderRow}>
            <Text style={styles.header}>Треки ({tracks.length})</Text>
            <TouchableOpacity style={styles.refreshBtn} onPress={loadLocalTracks}>
              <Ionicons name="refresh" size={20} color="#F8FAFC" />
              <Text style={styles.refreshText}>Обновить</Text>
            </TouchableOpacity>
          </View>

          {loadingTracks && (
            <ActivityIndicator size="large" color="#7C5CFF" style={{ marginVertical: 20 }} />
          )}

          {!loadingTracks && (
            <FlatList
              data={tracks}
              keyExtractor={(item) => item.id}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {permissionDenied
                    ? 'Доступ к аудио не выдан. Нажмите «Обновить» или выдайте разрешение в настройках.'
                    : 'На устройстве не найдено аудиофайлов'}
                </Text>
              }
              renderItem={({ item, index }) => {
                const isCurrent = index === currentIndex;
                return (
                  <TouchableOpacity
                    style={[styles.trackRow, isCurrent && styles.trackRowActive]}
                    onPress={() => playTrackAtIndex(index)}
                  >
                    <Ionicons
                      name={isCurrent && isPlaying ? 'volume-high' : 'musical-note'}
                      size={24}
                      color="#7C5CFF"
                    />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.rowSub}>
                        {item.durationMs > 0 ? formatTime(item.durationMs) : 'Аудиофайл'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      )}

      <View style={styles.tabBar}>
        <TouchableOpacity onPress={() => setTab('player')} style={styles.tabItem}>
          <Ionicons
            name="play-circle"
            size={24}
            color={tab === 'player' ? '#7C5CFF' : '#64748B'}
          />
          <Text style={[styles.tabText, tab === 'player' && styles.tabActive]}>Плеер</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('library')} style={styles.tabItem}>
          <Ionicons
            name="list"
            size={24}
            color={tab === 'library' ? '#7C5CFF' : '#64748B'}
          />
          <Text style={[styles.tabText, tab === 'library' && styles.tabActive]}>Треки</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0E14' },
  screen: { flex: 1, padding: 20 },
  header: { color: '#F8FAFC', fontSize: 22, fontWeight: '700' },
  libHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#151A24',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#283248',
  },
  refreshText: { color: '#F8FAFC', fontSize: 13, fontWeight: '600' },
  coverBox: {
    width: 180,
    height: 180,
    borderRadius: 26,
    backgroundColor: '#151A24',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 16,
  },
  trackTitle: { color: '#F8FAFC', fontSize: 19, fontWeight: '700', textAlign: 'center' },
  trackSub: { color: '#94A3B8', fontSize: 13, textAlign: 'center', marginTop: 4 },
  sliderBox: { marginTop: 16 },
  slider: { width: '100%', height: 36 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  timeText: { color: '#94A3B8', fontSize: 12 },
  seekRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 10,
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#151A24',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  seekText: { color: '#F8FAFC', fontSize: 13, fontWeight: '600' },
  speedRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 18,
  },
  speedBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#151A24',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  speedBtnActive: {
    backgroundColor: '#7C5CFF',
    borderColor: '#7C5CFF',
  },
  speedText: { color: '#94A3B8', fontSize: 14, fontWeight: '600' },
  speedTextActive: { color: '#FFFFFF' },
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
    backgroundColor: '#151A24',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#7C5CFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#151A24',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  trackRowActive: {
    borderWidth: 1,
    borderColor: '#7C5CFF',
  },
  rowTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '600' },
  rowSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  empty: { color: '#64748B', textAlign: 'center', marginTop: 40, lineHeight: 20 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    backgroundColor: '#0F131C',
    paddingVertical: 10,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabText: { color: '#64748B', fontSize: 12, marginTop: 4 },
  tabActive: { color: '#7C5CFF', fontWeight: '600' },
});
                
