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
- Fixed Android Kotlin compatibility explicitly: Expo SDK 52 uses `expo-build-properties` to pin Kotlin to `1.9.25`, which matches the Compose Compiler `1.5.15` requirement. This avoids suppressing the compiler compatibility check.
- Local audio enumeration now follows MediaLibrary pagination instead of stopping at the first 500 tracks.


### EAS Android APK build

```bash
npm install
npx expo prebuild --clean --platform android
eas build --platform android --profile preview --clear-cache
```

The project pins `expo-build-properties` to the SDK 52-compatible `~0.13.3` line and configures Android Kotlin `1.9.25`.
