import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, FlatList,
  SafeAreaView, StatusBar, ActivityIndicator, Alert
} from 'react-native';
import { Audio } from 'expo-av';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { Ionicons } from '@expo/vector-icons';

WebBrowser.maybeCompleteAuthSession();

// ВСТАВЬТЕ СЮДА СВОИ CLIENT ID
const GOOGLE_CLIENT_ID = 'ВАШ_GOOGLE_CLIENT_ID.apps.googleusercontent.com';
const YANDEX_CLIENT_ID = 'ВАШ_YANDEX_CLIENT_ID';

export default function App() {
  const [tab, setTab] = useState('player'); // player | library | sources
  const [googleToken, setGoogleToken] = useState(null);
  const [yandexToken, setYandexToken] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [sound, setSound] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);

  // Настройка фонового воспроизведения
  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    });
    return () => { if (sound) sound.unloadAsync(); };
  }, [sound]);

  const redirectUri = AuthSession.makeRedirectUri({ scheme: 'cloudbeat' });

  // Авторизация Google Drive
  const [googleReq, googleRes, promptGoogle] = AuthSession.useAuthRequest(
    {
      clientId: GOOGLE_CLIENT_ID,
      scopes: ['https://www.googleapis.com/auth/drive.readonly'],
      redirectUri,
      responseType: AuthSession.ResponseType.Token,
    },
    { authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth' }
  );

  // Авторизация Яндекс Диск
  const [yandexReq, yandexRes, promptYandex] = AuthSession.useAuthRequest(
    {
      clientId: YANDEX_CLIENT_ID,
      redirectUri,
      responseType: AuthSession.ResponseType.Token,
    },
    { authorizationEndpoint: 'https://oauth.yandex.ru/authorize' }
  );

  useEffect(() => {
    if (googleRes?.type === 'success') {
      const token = googleRes.params.access_token;
      setGoogleToken(token);
      fetchGoogleTracks(token);
    }
  }, [googleRes]);

  useEffect(() => {
    if (yandexRes?.type === 'success') {
      const token = yandexRes.params.access_token;
      setYandexToken(token);
      fetchYandexTracks(token);
    }
  }, [yandexRes]);

  // Загрузка аудиофайлов с Google Диска
  const fetchGoogleTracks = async (token) => {
    setLoading(true);
    try {
      const q = encodeURIComponent("mimeType contains 'audio/' and trashed = false");
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,size)`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      const list = (data.files || []).map((f) => ({
        id: 'gd_' + f.id,
        rawId: f.id,
        title: f.name.replace(/\.[^/.]+$/, ''),
        source: 'Google Диск',
        token,
      }));
      setTracks((prev) => [...prev.filter((t) => t.source !== 'Google Диск'), ...list]);
    } catch (e) {
      Alert.alert('Ошибка Google Диска', e.message);
    }
    setLoading(false);
  };

  // Загрузка аудиофайлов с Яндекс Диска
  const fetchYandexTracks = async (token) => {
    setLoading(true);
    try {
      const res = await fetch(
        'https://cloud-api.yandex.net/v1/disk/resources/files?media_type=audio&limit=100',
        { headers: { Authorization: `OAuth ${token}` } }
      );
      const data = await res.json();
      const list = (data.items || []).map((f) => ({
        id: 'yd_' + f.resource_id,
        path: f.path,
        title: f.name.replace(/\.[^/.]+$/, ''),
        source: 'Яндекс Диск',
        token,
      }));
      setTracks((prev) => [...prev.filter((t) => t.source !== 'Яндекс Диск'), ...list]);
    } catch (e) {
      Alert.alert('Ошибка Яндекс Диска', e.message);
    }
    setLoading(false);
  };

  // Запуск трека
  const playTrack = async (track) => {
    try {
      if (sound) await sound.unloadAsync();
      setCurrentTrack(track);
      setTab('player');

      let uri = '';
      let headers = {};

      if (track.source === 'Google Диск') {
        uri = `https://www.googleapis.com/drive/v3/files/${track.rawId}?alt=media`;
        headers = { Authorization: `Bearer ${track.token}` };
      } else {
        // Получаем прямую ссылку на скачивание от Яндекс Диска
        const linkRes = await fetch(
          `https://cloud-api.yandex.net/v1/disk/resources/download?path=${encodeURIComponent(track.path)}`,
          { headers: { Authorization: `OAuth ${track.token}` } }
        );
        const linkData = await linkRes.json();
        uri = linkData.href;
      }

      const { sound: newSound } = await Audio.Sound.createAsync(
        { uri, headers },
        { shouldPlay: true }
      );
      setSound(newSound);
      setIsPlaying(true);
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e.message);
    }
  };

  const togglePlay = async () => {
    if (!sound) return;
    if (isPlaying) {
      await sound.pauseAsync();
      setIsPlaying(false);
    } else {
      await sound.playAsync();
      setIsPlaying(true);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0E14" />

      {/* ЭКРАН 1: ПЛЕЕР */}
      {tab === 'player' && (
        <View style={styles.screen}>
          <Text style={styles.header}>Сейчас играет</Text>
          <View style={styles.coverBox}>
            <Ionicons name="musical-notes" size={84} color="#7C5CFF" />
          </View>
          <Text style={styles.trackTitle} numberOfLines={1}>
            {currentTrack ? currentTrack.title : 'Выберите трек в библиотеке'}
          </Text>
          <Text style={styles.trackSource}>
            {currentTrack ? currentTrack.source : 'Облачный плеер'}
          </Text>

          <View style={styles.controls}>
            <TouchableOpacity style={styles.playBtn} onPress={togglePlay}>
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={36} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ЭКРАН 2: БИБЛИОТЕКА */}
      {tab === 'library' && (
        <View style={styles.screen}>
          <Text style={styles.header}>Моя музыка ({tracks.length})</Text>
          {loading && <ActivityIndicator size="large" color="#7C5CFF" />}
          <FlatList
            data={tracks}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={
              <Text style={styles.empty}>Подключите Google или Яндекс Диск во вкладке «Облака»</Text>
            }
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.trackRow} onPress={() => playTrack(item)}>
                <Ionicons name="disc-outline" size={26} color="#7C5CFF" />
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
                  <Text style={styles.rowSub}>{item.source}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {/* ЭКРАН 3: ПОДКЛЮЧЕНИЕ ОБЛАКОВ */}
      {tab === 'sources' && (
        <View style={styles.screen}>
          <Text style={styles.header}>Облачные диски</Text>

          <TouchableOpacity style={styles.cloudCard} onPress={() => promptGoogle()}>
            <Ionicons name="logo-google" size={28} color="#4285F4" />
            <View style={{ marginLeft: 14, flex: 1 }}>
              <Text style={styles.rowTitle}>Google Диск</Text>
              <Text style={styles.rowSub}>{googleToken ? 'Подключён' : 'Нажмите для входа'}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cloudCard} onPress={() => promptYandex()}>
            <Ionicons name="cloud-outline" size={28} color="#FFCC00" />
            <View style={{ marginLeft: 14, flex: 1 }}>
              <Text style={styles.rowTitle}>Яндекс Диск</Text>
              <Text style={styles.rowSub}>{yandexToken ? 'Подключён' : 'Нажмите для входа'}</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* НИЖНЯЯ НАВИГАЦИЯ */}
      <View style={styles.tabBar}>
        <TouchableOpacity onPress={() => setTab('player')} style={styles.tabItem}>
          <Ionicons name="play-circle" size={24} color={tab === 'player' ? '#7C5CFF' : '#64748B'} />
          <Text style={[styles.tabText, tab === 'player' && styles.tabActive]}>Плеер</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setTab('library')} style={styles.tabItem}>
          <Ionicons name="list" size={24} color={tab === 'library' ? '#7C5CFF' : '#64748B'} />
          <Text style={[styles.tabText, tab === 'library' && styles.tabActive]}>Треки</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setTab('sources')} style={styles.tabItem}>
          <Ionicons name="cloud" size={24} color={tab === 'sources' ? '#7C5CFF' : '#64748B'} />
          <Text style={[styles.tabText, tab === 'sources' && styles.tabActive]}>Облака</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0E14' },
  screen: { flex: 1, padding: 20 },
  header: { color: '#F8FAFC', fontSize: 22, fontWeight: '700', marginBottom: 20 },
  coverBox: {
    width: 240, height: 240, borderRadius: 28, backgroundColor: '#151A24',
    alignSelf: 'center', justifyContent: 'center', alignItems: 'center', marginVertical: 28,
  },
  trackTitle: { color: '#F8FAFC', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  trackSource: { color: '#94A3B8', fontSize: 14, textAlign: 'center', marginTop: 6 },
  controls: { flexDirection: 'row', justifyContent: 'center', marginTop: 32 },
  playBtn: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: '#7C5CFF',
    justifyContent: 'center', alignItems: 'center',
  },
  trackRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#151A24',
    padding: 14, borderRadius: 14, marginBottom: 10,
  },
  cloudCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#151A24',
    padding: 18, borderRadius: 16, marginBottom: 14,
  },
  rowTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '600' },
  rowSub: { color: '#94A3B8', fontSize: 13, marginTop: 2 },
  empty: { color: '#64748B', textAlign: 'center', marginTop: 40 },
  tabBar: {
    flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#1E293B',
    backgroundColor: '#0F131C', paddingVertical: 10,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabText: { color: '#64748B', fontSize: 12, marginTop: 4 },
  tabActive: { color: '#7C5CFF', fontWeight: '600' },
});
              
