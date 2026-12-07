# CloudBeat Player

React Native / Expo music player. The interface and existing palette/animations are preserved.

## Install

```bash
npm install
```

## Run

```bash
npx expo start
```

## Android native build

```bash
npx expo prebuild --clean --platform android
npx expo run:android
```

The Android media-library plugin requests audio access only on Android versions that support granular media permissions. Older Android versions use the platform-compatible permission flow.

### Notes

- Playback continues to use `expo-av`, the audio engine already present in this project.
- Removed the optional `react-native-track-player` bridge: it was not a dependency, so notification/remote-control handlers could never be initialized.
- Removed the custom Kotlin compatibility bypass; the project does not use Jetpack Compose and should not suppress Compose compiler checks.
- Local audio enumeration now follows MediaLibrary pagination instead of stopping at the first 500 tracks.
