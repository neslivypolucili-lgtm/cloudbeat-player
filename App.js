import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView, StatusBar, Alert
} from 'react-native';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';

const SPEEDS = [1, 1.25, 1.5, 2];
const DEMO_AUDIO_URL = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';

export default function App() {
  const [sound, setSound] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    return () => {
      if (sound) {
        sound.unloadAsync().catch(() => {});
      }
    };
  }, [sound]);

  const handlePlayPause = async () => {
    try {
      if (!sound) {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          staysActiveInBackground: false,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
        }).catch(() => {});

        const { sound: newSound } = await Audio.Sound.createAsync(
          { uri: DEMO_AUDIO_URL },
          { shouldPlay: true, rate: speed, shouldCorrectPitch: true }
        );
        setSound(newSound);
        setIsPlaying(true);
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

        <Text style={styles.trackTitle} numberOfLines={1}>Тестовый трек (Demo)</Text>
        <Text style={styles.trackSource}>Скорость: {speed}x</Text>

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
    width: 220, height: 220, borderRadius: 28, backgroundColor: '#151A24',
    alignSelf: 'center', justifyContent: 'center', alignItems: 'center', marginVertical: 24,
  },
  trackTitle: { color: '#F8FAFC', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  trackSource: { color: '#94A3B8', fontSize: 14, textAlign: 'center', marginTop: 6 },
  speedRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 24,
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
  controls: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
  playBtn: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: '#7C5CFF',
    justifyContent: 'center', alignItems: 'center',
  },
});
