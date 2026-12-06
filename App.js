import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, StatusBar, Alert
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';

const SPEEDS = [1, 1.25, 1.5, 2];

export default function App() {
  const [sound, setSound] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [trackName, setTrackName] = useState('Файл не выбран');
  const [trackUri, setTrackUri] = useState(null);

  useEffect(() => {
    return () => {
      if (sound) {
        sound.unloadAsync().catch(() => {});
      }
    };
  }, [sound]);

  const loadAndPlayUri = async (uri, nextSpeed = speed) => {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    }).catch(() => {});

    if (sound) {
      await sound.unloadAsync().catch(() => {});
      setSound(null);
    }

    const { sound: newSound } = await Audio.Sound.createAsync(
      { uri },
      { shouldPlay: true, rate: nextSpeed, shouldCorrectPitch: true }
    );
    setSound(newSound);
    setIsPlaying(true);
  };

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const file = result.assets[0];
      const cleanName = (file.name || 'Аудиофайл').replace(/\.[^/.]+$/, '');
      setTrackName(cleanName);
      setTrackUri(file.uri);
      await loadAndPlayUri(file.uri, speed);
    } catch (e) {
      Alert.alert('Ошибка выбора файла', e.message);
    }
  };

  const handlePlayPause = async () => {
    try {
      if (!sound) {
        if (!trackUri) {
          await handlePickFile();
          return;
        }
        await loadAndPlayUri(trackUri, speed);
        return;
      }

      if (isPlaying) {
        await sound.pauseAsync();
        setIsPlaying(false);
      } else {
        await sound.setRateAsync(speed, true);
        await sound.playAsync();
        setIsPlaying(true);
      }
    } catch (e) {
      Alert.alert('Ошибка воспроизведения', e.message);
    }
  };

  const handleSpeedChange = async (nextSpeed) => {
    setSpeed(nextSpeed);
    if (sound) {
      try {
        await sound.setRateAsync(nextSpeed, true);
      } catch (e) {
        Alert.alert('Ошибка скорости', e.message);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0E14" />
      <View style={styles.screen}>
        <Text style={styles.header}>CloudBeat Player</Text>

        <View style={styles.coverBox}>
          <Ionicons name="musical-notes" size={84} color="#7C5CFF" />
        </View>

        <Text style={styles.trackTitle} numberOfLines={1}>{trackName}</Text>
        <Text style={styles.trackSource}>Скорость: {speed}x</Text>

        <TouchableOpacity style={styles.pickBtn} onPress={handlePickFile}>
          <Ionicons name="folder-open-outline" size={20} color="#F8FAFC" />
          <Text style={styles.pickText}>Выбрать трек с телефона</Text>
        </TouchableOpacity>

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

        <View style={styles.controls}>
          <TouchableOpacity style={styles.playBtn} onPress={handlePlayPause}>
            <Ionicons name={isPlaying ? 'pause' : 'play'} size={36} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0E14' },
  screen: { flex: 1, padding: 20, justifyContent: 'center' },
  header: { color: '#F8FAFC', fontSize: 22, fontWeight: '700', textAlign: 'center' },
  coverBox: {
    width: 210, height: 210, borderRadius: 28, backgroundColor: '#151A24',
    alignSelf: 'center', justifyContent: 'center', alignItems: 'center', marginVertical: 20,
  },
  trackTitle: { color: '#F8FAFC', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  trackSource: { color: '#94A3B8', fontSize: 14, textAlign: 'center', marginTop: 6 },
  pickBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    alignSelf: 'center', marginTop: 18, paddingHorizontal: 18, paddingVertical: 12,
    borderRadius: 14, backgroundColor: '#151A24', borderWidth: 1, borderColor: '#283248',
  },
  pickText: { color: '#F8FAFC', fontSize: 15, fontWeight: '600' },
  speedRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 20,
  },
  speedBtn: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12,
    backgroundColor: '#151A24', borderWidth: 1, borderColor: '#1E293B',
  },
  speedBtnActive: {
    backgroundColor: '#7C5CFF', borderColor: '#7C5CFF',
  },
  speedText: { color: '#94A3B8', fontSize: 14, fontWeight: '600' },
  speedTextActive: { color: '#FFFFFF' },
  controls: { flexDirection: 'row', justifyContent: 'center', marginTop: 26 },
  playBtn: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: '#7C5CFF',
    justifyContent: 'center', alignItems: 'center',
  },
});
