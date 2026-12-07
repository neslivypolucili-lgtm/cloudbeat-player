# Changes in this revision

- Removed the optional Track Player integration because `react-native-track-player` was not installed. The previous bridge was silently disabled at runtime and did not provide notification controls.
- Removed the custom Kotlin compatibility workaround. This app does not use Jetpack Compose, so the workaround was unrelated to its build and could interfere with Gradle configuration.
- Configured MediaLibrary for audio-only permission requests and added paginated audio-library loading.
- Made playback switching resilient to rapid repeated track changes; outdated asynchronous load requests are discarded and their sounds unloaded.
- Fixed the seek-slider state capture issue by using a ref that the playback callback can read while the user is dragging the slider.
- Preserved the existing UI, palettes, animated orb, playlists, sleep timer, playback modes, and saved-state format.
