const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const appPath = path.join(root, 'App.js');
const backupPath = path.join(root, 'App.js.before-cloudbeat-v6.bak');
const viewPath = path.join(root, 'CloudBeatView.js');

if (!fs.existsSync(appPath)) {
  throw new Error('App.js was not found.');
}

if (!fs.existsSync(viewPath)) {
  throw new Error(
    'Create CloudBeatView.js before running this script.'
  );
}

const original = fs.readFileSync(appPath, 'utf8');

if (original.includes("from './CloudBeatView'")) {
  throw new Error('CloudBeat has already been upgraded.');
}

function requireMarker(source, marker) {
  const index = source.indexOf(marker);

  if (index < 0) {
    throw new Error(
      'Cannot find expected App.js marker: ' + marker
    );
  }

  return index;
}

function replaceSection(source, startMarker, endMarker, replacement) {
  const start = requireMarker(source, startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);

  if (end < 0) {
    throw new Error(
      'Cannot find closing marker: ' + endMarker
    );
  }

  return (
    source.slice(0, start) +
    replacement +
    '\n' +
    source.slice(end)
  );
}

function replaceExact(source, before, after) {
  if (!source.includes(before)) {
    throw new Error(
      'Cannot find expected expression: ' + before
    );
  }

  return source.replace(before, after);
}

let output = original.replace(/\r\n/g, '\n');

// Keep the existing engine, but remove all old presentation JSX.

output = output.slice(
  0,
  requireMarker(output, '  const currentArtwork =')
);

// Remove the original imports and replace them with the imports
// actually needed by the retained playback and persistence engine.

output = replaceSection(
  output,
  'import React',
  'let TrackPlayer = null;',
  `
import React, {
  useState,
  useEffect,
  useRef,
} from 'react';

import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  Animated,
  Easing,
  Dimensions,
  AppState,
  PanResponder,
  BackHandler,
} from 'react-native';

import { registerRootComponent } from 'expo';
import { Audio } from 'expo-av';

import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system';

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import CloudBeatView from './CloudBeatView';
`
);

// Rebuild the error boundary with valid JSX.

output = replaceSection(
  output,
  'class ErrorBoundary extends React.Component',
  'const errorStyles = StyleSheet.create',
  `
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('CloudBeat UI error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={errorStyles.container}>
          <Text style={errorStyles.title}>
            Ошибка запуска CloudBeat Player
          </Text>

          <Text style={errorStyles.message}>
            {String(
              this.state.error?.message ||
              this.state.error ||
              'Неизвестная ошибка'
            )}
          </Text>

          <TouchableOpacity
            style={errorStyles.btn}
            onPress={() => this.setState({ error: null })}
          >
            <Text style={errorStyles.btnText}>
              Повторить
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}
`
);

// MarqueeText now lives in CloudBeatView.js.

output = replaceSection(
  output,
  'function MarqueeText(',
  'function CloudBeatApp()',
  ''
);

// Serialize persistent writes so an older snapshot cannot finish
// after a newer playlist or playback snapshot.

output = replaceExact(
  output,
  'async function writePersistedState(payload) {',
  `
let stateWriteQueue = Promise.resolve();

function writePersistedState(payload) {
  stateWriteQueue = stateWriteQueue
    .catch(() => {})
    .then(() => writePersistedStateNow(payload));

  return stateWriteQueue;
}

async function writePersistedStateNow(payload) {`
);

// Selection is owned by the engine so the mini-player can yield its
// layout space to the selection toolbar.

output = replaceExact(
  output,
  "const [tab, setTab] = useState('home');",
  `
  const [tab, setTab] = useState('home');
  const [selectionActive, setSelectionActive] = useState(false);
  const [libraryReady, setLibraryReady] = useState(false);
  const selectionActiveRef = useRef(false);

  const changeSelectionMode = (enabled) => {
    selectionActiveRef.current = enabled;
    setSelectionActive(enabled);
  };`
);

output = replaceExact(
  output,
  "const shouldShowMiniPlayer = Boolean(currentTrack && tab !== 'home');",
  `
  const shouldShowMiniPlayer = Boolean(
    currentTrack &&
    tab !== 'home' &&
    !selectionActive
  );`
);

// The shared SVG background owns its own animation.

output = replaceSection(
  output,
  '  const shimmerAnim =',
  '  const miniPlayerAnim =',
  ''
);

output = replaceSection(
  output,
  '  useEffect(() => {\n    const loop1 = Animated.loop(',
  '  const openFullPlayer =',
  ''
);

// Shorter full-player closing transition.

output = output.replace(
  'duration: 420,',
  'duration: 260,'
);

// Prevent an incorrect state snapshot from being written while
// restoring the library.

output = replaceExact(
  output,
  'if (!hydratedRef.current) return;',
  'if (!hydratedRef.current) return;'
);

output = replaceExact(
  output,
  `        hydratedRef.current = true;
        await loadLocalTracks(saved);`,
  `        await loadLocalTracks(saved);

        if (mounted) {
          hydratedRef.current = true;
          setLibraryReady(true);
        }`
);

output = replaceExact(
  output,
  `        hydratedRef.current = true;
        setLoadingTracks(false);`,
  `        hydratedRef.current = true;
        setLibraryReady(true);
        setLoadingTracks(false);`
);

// Load all audio pages instead of silently stopping at 500 tracks.

output = replaceSection(
  output,
  '      const media = await MediaLibrary.getAssetsAsync({',
  '      const list = (media?.assets || []).map',
  `
      let after;
      let hasMore = true;

      const assets = [];
      const seenAssets = new Set();

      while (hasMore) {
        const page = await MediaLibrary.getAssetsAsync({
          mediaType: MediaLibrary.MediaType.audio,
          first: 500,
          sortBy: [MediaLibrary.SortBy.default],
          ...(after ? { after } : {}),
        });

        for (const asset of page.assets || []) {
          const id = String(asset.id);

          if (!seenAssets.has(id)) {
            seenAssets.add(id);
            assets.push(asset);
          }
        }

        hasMore = Boolean(
          page.hasNextPage &&
          page.endCursor &&
          page.endCursor !== after
        );

        after = page.endCursor;
      }

      const media = { assets };
`
);

// Avoid an unnecessary burst of 15 concurrent artwork extractions.
// Visible-row loading is handled by the new presentation layer.

output = replaceSection(
  output,
  '      const uncachedInitial = list',
  '      const snap = savedSnapshot',
  ''
);

// Never let a failed cache entry create a permanently blank image.

output += `

  const invalidateArtwork = React.useCallback((id, failedUri) => {
    if (!id || !failedUri) return;

    const key = String(id);

    if (
      artworkMapRef.current[key] !== failedUri &&
      artworkIndexRef.current[key] !== failedUri
    ) {
      return;
    }

    const nextMap = { ...artworkMapRef.current };

    if (nextMap[key] === failedUri) {
      delete nextMap[key];
    }

    artworkMapRef.current = nextMap;
    setArtworkMap(nextMap);

    if (artworkIndexRef.current[key] === failedUri) {
      delete artworkIndexRef.current[key];
      schedulePersistArtworkIndex();
    }
  }, []);

  const addTracksToPlaylist = React.useCallback(
    (playlistId, selectedIds, newName = '') => {
      if (!hydratedRef.current) {
        return {
          ok: false,
          message: 'Дождитесь загрузки медиатеки.',
        };
      }

      const ids = Array.from(
        new Set(Array.from(selectedIds || [], String))
      );

      if (!ids.length) {
        return {
          ok: false,
          message: 'Выберите хотя бы один трек.',
        };
      }

      const previous = playlistsRef.current;

      let target;
      let next;

      const trimmedName = newName.trim();

      if (trimmedName) {
        target = {
          id:
            'pl_' +
            Date.now() +
            '_' +
            Math.random().toString(36).slice(2, 8),
          name: trimmedName,
          trackIds: [],
        };
      } else {
        target = previous.find((p) => p.id === playlistId);
      }

      if (!target) {
        return {
          ok: false,
          message: 'Плейлист не найден.',
        };
      }

      const existing = new Set(
        (target.trackIds || []).map(String)
      );

      const addedIds = ids.filter((id) => !existing.has(id));

      const updated = {
        ...target,
        trackIds: [
          ...(target.trackIds || []),
          ...addedIds,
        ],
      };

      if (trimmedName) {
        next = [...previous, updated];
      } else {
        next = previous.map((p) =>
          p.id === target.id ? updated : p
        );
      }

      if (addedIds.length || trimmedName) {
        playlistsRef.current = next;
        setPlaylists(next);
      }

      // The existing playlists-dependent persistence effect writes
      // one complete snapshot, not one write per selected track.

      return {
        ok: true,
        playlistId: target.id,
        playlistName: target.name,
        added: addedIds.length,
        duplicates: ids.length - addedIds.length,
      };
    },
    []
  );

  const changeTab = (nextTab) => {
    if (nextTab !== 'library') {
      changeSelectionMode(false);
    }

    setTab(nextTab);
  };

  const changePalette = (key) => {
    paletteKeyRef.current = key;
    setPaletteKey(key);
    setPaletteModalVisible(false);
  };

  const startSeeking = () => {
    isSeekingRef.current = true;
    setIsSeeking(true);
  };

  const updateSeekValue = (value) => {
    const maximum = durationRef.current || value;

    const nextPosition = Math.max(
      0,
      Math.min(maximum, Number(value) || 0)
    );

    positionRef.current = nextPosition;
    setPosition(nextPosition);
  };

  const stableFetchArtwork = React.useCallback((track) => {
    return fetchTrackArtwork(track);
  }, []);

  const stablePlayFromQueue = React.useCallback(
    (...args) => playFromQueue(...args),
    []
  );

  return (
    <CloudBeatView
      app={{
        COLORS,
        PALETTES,
        MODES,
        SLEEP_OPTIONS,
        SCREEN_HEIGHT,
        formatTime,

        tab,
        changeTab,

        paletteKey,
        paletteModalVisible,
        setPaletteModalVisible,
        changePalette,

        libraryReady,
        loadingTracks,
        permissionDenied,
        tracks,
        recentTrackIds,

        searchQuery,
        setSearchQuery,

        playlists,
        activePlaylistId,
        setActivePlaylistId,
        playlistSearchQuery,
        setPlaylistSearchQuery,
        newPlaylistName,
        setNewPlaylistName,

        artworkMap,
        invalidateArtwork,
        fetchTrackArtwork: stableFetchArtwork,

        currentTrack,
        currentIndex,
        currentMode,
        modeKey,
        isPlaying,
        position,
        duration,

        queue,
        queueMoveIndex,
        queueSourceLabel,
        setQueueMoveIndex,

        isRepeat,
        isShuffle,

        sleepEndTime,
        sleepRemainingSec,
        sleepModalVisible,
        setSleepModalVisible,
        selectSleepTimer,

        pickerTrack,
        setPickerTrack,

        fullPlayerVisible,
        sheetTab,
        setSheetTab,
        sheetAnim,

        miniPlayerAnim,
        miniPlayerMounted,
        shouldShowMiniPlayer,

        miniPanResponder,
        sheetDragPanResponder,

        selectionActive,
        changeSelectionMode,

        openFullPlayer,
        closeFullPlayer,

        loadLocalTracks,

        playFromQueue: stablePlayFromQueue,
        playNextTrack,
        playPrevTrack,
        togglePlay,
        toggleRepeat,
        toggleShuffle,

        seekBySeconds,
        startSeeking,
        updateSeekValue,
        handleSeekComplete,
        handleSelectMode,

        createPlaylist,
        playPlaylist,
        toggleTrackInPlaylist,
        addTracksToPlaylist,

        addTrackToQueueEnd,
        playTrackNextInQueue,
        removeTrackFromQueue,
        moveQueueTrack,
      }}
    />
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <CloudBeatApp />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

registerRootComponent(App);

export default App;
`;

// Only write once every required transformation has succeeded.

if (fs.existsSync(backupPath)) {
  throw new Error(
    'Backup already exists. Move it somewhere safe before retrying.'
  );
}

fs.writeFileSync(backupPath, original, 'utf8');

const temporaryPath = appPath + '.tmp';

fs.writeFileSync(temporaryPath, output, 'utf8');
fs.renameSync(temporaryPath, appPath);

console.log('');
console.log('CloudBeat Player upgrade completed.');
console.log('Updated: App.js');
console.log('Backup: App.js.before-cloudbeat-v6.bak');
console.log('');
