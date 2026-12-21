import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Easing,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import Svg, {
  Defs,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import Slider from '@react-native-community/slider';

import { Ionicons } from '@expo/vector-icons';

/* ============================================================
   Shared helpers
   ============================================================ */

const ENTER_DURATION = 210;
const STAGGER_LIMIT = 6;
const ROW_HEIGHT = 76;

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 15,
};

function notify(message) {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  } else {
    Alert.alert('CloudBeat', message);
  }
}

function filterTracks(items, query) {
  const normalized = query.trim().toLowerCase();

  if (!normalized) return items;

  return items.filter((track) =>
    track.title.toLowerCase().includes(normalized)
  );
}

function timeLabel(milliseconds) {
  const seconds = Math.floor(
    Math.max(0, milliseconds || 0) / 1000
  );

  return `${Math.floor(seconds / 60)}:${String(
    seconds % 60
  ).padStart(2, '0')}`;
}

function useLatest(value) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/* ============================================================
   Single ambient background implementation
   ============================================================ */

const AmbientBackground = memo(function AmbientBackground({
  color,
  background,
}) {
  const { width, height } = useWindowDimensions();

  const breathing = useRef(
    new Animated.Value(0)
  ).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathing, {
          toValue: 1,
          duration: 6200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(breathing, {
          toValue: 0,
          duration: 6200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ])
    );

    loop.start();

    return () => loop.stop();
  }, [breathing]);

  const diameter = Math.min(
    Math.max(width * 1.65, 440),
    1000
  );

  const scale = breathing.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1.035],
  });

  const opacity = breathing.interpolate({
    inputRange: [0, 1],
    outputRange: [0.76, 1],
  });

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFillObject,
        {
          overflow: 'hidden',
          backgroundColor: background,
        },
      ]}
    >
      <Animated.View
        style={{
          position: 'absolute',
          width: diameter,
          height: diameter,
          left: (width - diameter) / 2,
          top: height * 0.19 - diameter / 2,
          opacity,
          transform: [{ scale }],
        }}
      >
        <Svg
          width={diameter}
          height={diameter}
          viewBox="0 0 600 600"
        >
          <Defs>
            <RadialGradient
              id="cloudbeatAmbient"
              cx="50%"
              cy="50%"
              rx="50%"
              ry="50%"
              fx="50%"
              fy="50%"
            >
              <Stop
                offset="0%"
                stopColor={color}
                stopOpacity={0.145}
              />

              <Stop
                offset="22%"
                stopColor={color}
                stopOpacity={0.105}
              />

              <Stop
                offset="48%"
                stopColor={color}
                stopOpacity={0.052}
              />

              <Stop
                offset="72%"
                stopColor={color}
                stopOpacity={0.018}
              />

              <Stop
                offset="100%"
                stopColor={color}
                stopOpacity={0}
              />
            </RadialGradient>
          </Defs>

          <Rect
            x="0"
            y="0"
            width="600"
            height="600"
            fill="url(#cloudbeatAmbient)"
          />
        </Svg>
      </Animated.View>
    </View>
  );
});

/* ============================================================
   Native-driver entrance animation
   ============================================================ */

const Entrance = memo(function Entrance({
  children,
  index = 0,
  enabled = true,
  style,
}) {
  const animate = useRef(
    enabled && index < STAGGER_LIMIT
  ).current;

  const progress = useRef(
    new Animated.Value(animate ? 0 : 1)
  ).current;

  useEffect(() => {
    if (!animate) return undefined;

    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: ENTER_DURATION,
      delay: Math.min(index, STAGGER_LIMIT - 1) * 22,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });

    animation.start();

    return () => animation.stop();
  }, [animate, progress]);

  if (!animate) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [10, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.985, 1],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
});

/* ============================================================
   Common buttons
   ============================================================ */

const IconButton = memo(function IconButton({
  colors,
  icon,
  onPress,
  label,
  active = false,
  size = 42,
  iconSize = 20,
  transparent = false,
  disabled = false,
  style,
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      activeOpacity={0.72}
      onPress={onPress}
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity: disabled ? 0.35 : 1,
          backgroundColor: transparent
            ? 'transparent'
            : active
            ? colors.accent
            : colors.surface,

          borderWidth:
            transparent || active
              ? 0
              : StyleSheet.hairlineWidth,

          borderColor: colors.border,
        },
        style,
      ]}
    >
      <Ionicons
        name={icon}
        size={iconSize}
        color={
          active
            ? colors.accentText
            : colors.text
        }
      />
    </TouchableOpacity>
  );
});

function Button({
  colors,
  title,
  icon,
  onPress,
  primary = false,
  disabled = false,
  style,
}) {
  const color = primary
    ? colors.accentText
    : colors.text;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      activeOpacity={0.74}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: primary
            ? colors.accent
            : colors.surface,

          borderColor: primary
            ? colors.accent
            : colors.border,

          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={17}
          color={color}
        />
      ) : null}

      <Text
        numberOfLines={1}
        style={[
          styles.buttonText,
          { color },
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

/* ============================================================
   Artwork: permanent placeholder + crossfade
   ============================================================ */

const ArtworkImage = memo(function ArtworkImage({
  uri,
  id,
  onError,
}) {
  const opacity = useRef(
    new Animated.Value(0)
  ).current;

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return () => opacity.stopAnimation();
  }, [opacity]);

  const handleLoad = () => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  };

  if (failed) return null;

  return (
    <Animated.Image
      source={{ uri }}
      resizeMode="cover"
      fadeDuration={0}
      onLoad={handleLoad}
      onError={() => {
        setFailed(true);
        onError?.(id, uri);
      }}
      style={[
        StyleSheet.absoluteFillObject,
        { opacity },
      ]}
    />
  );
});

const Artwork = memo(function Artwork({
  id,
  uri,
  colors,
  size = 46,
  radius = 13,
  icon = 'musical-note',
  onError,
}) {
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: colors.surfaceAlt,
        },
      ]}
    >
      <View
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: colors.accentSoft,
          },
        ]}
      />

      <Ionicons
        name={icon}
        size={Math.round(size * 0.43)}
        color={colors.accent}
      />

      {uri ? (
        <ArtworkImage
          key={`${id}:${uri}`}
          id={id}
          uri={uri}
          onError={onError}
        />
      ) : null}
    </View>
  );
});

/* ============================================================
   Equalizer indicator
   ============================================================ */

const Equalizer = memo(function Equalizer({
  color,
  playing,
}) {
  const motion = useRef(
    new Animated.Value(0)
  ).current;

  useEffect(() => {
    if (!playing) {
      motion.stopAnimation();
      motion.setValue(0.3);
      return undefined;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(motion, {
          toValue: 1,
          duration: 430,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),

        Animated.timing(motion, {
          toValue: 0,
          duration: 370,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ])
    );

    loop.start();

    return () => loop.stop();
  }, [playing, motion]);

  return (
    <View style={styles.equalizer}>
      {[
        [0.35, 1],
        [1, 0.42],
        [0.52, 0.93],
      ].map((range, index) => (
        <Animated.View
          key={index}
          style={{
            width: 3,
            height: 15,
            borderRadius: 2,
            backgroundColor: color,

            transform: [
              {
                scaleY: motion.interpolate({
                  inputRange: [0, 1],
                  outputRange: range,
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
});

/* ============================================================
   Animated selection checkbox
   ============================================================ */

const SelectionRing = memo(function SelectionRing({
  checked,
  colors,
}) {
  const progress = useRef(
    new Animated.Value(checked ? 1 : 0)
  ).current;

  useEffect(() => {
    const animation = Animated.spring(progress, {
      toValue: checked ? 1 : 0,
      damping: 17,
      stiffness: 300,
      mass: 0.7,
      useNativeDriver: true,
      isInteraction: false,
    });

    animation.start();

    return () => animation.stop();
  }, [checked, progress]);

  return (
    <View
      style={[
        styles.selectionRing,
        {
          borderColor: checked
            ? colors.accent
            : colors.textDim,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.selectionFill,
          {
            backgroundColor: colors.accent,
            opacity: progress,
            transform: [{ scale: progress }],
          },
        ]}
      >
        <Ionicons
          name="checkmark"
          size={17}
          color={colors.accentText}
        />
      </Animated.View>
    </View>
  );
});

/* ============================================================
   Reusable track row
   ============================================================ */

const TrackRow = memo(function TrackRow({
  track,
  index,
  uri,
  colors,
  current = false,
  playing = false,
  selecting = false,
  selected = false,
  action = 'menu',
  subtitle,
  onPress,
  onLongPress,
  onAction,
  onImageError,
}) {
  const highlighted = selected || current;

  return (
    <Entrance index={index}>
      <View
        style={[
          styles.trackCard,
          {
            backgroundColor: highlighted
              ? colors.surfaceAlt
              : colors.surfaceCard,

            borderColor: selected
              ? colors.accentGlow
              : current
              ? colors.accentSoft
              : colors.border,
          },
        ]}
      >
        {highlighted ? (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFillObject,
              {
                backgroundColor: colors.accentSoft,
                opacity: selected ? 0.68 : 0.35,
              },
            ]}
          />
        ) : null}

        <TouchableOpacity
          accessibilityRole={
            selecting ? 'checkbox' : 'button'
          }
          accessibilityLabel={track.title}
          accessibilityState={
            selecting ? { checked: selected } : {}
          }
          activeOpacity={0.75}
          delayLongPress={300}
          onLongPress={
            onLongPress
              ? () => onLongPress(track)
              : undefined
          }
          onPress={() => onPress(track)}
          style={styles.trackMain}
        >
          <Artwork
            id={track.id}
            uri={uri}
            colors={colors}
            onError={onImageError}
          />

          <View style={styles.trackText}>
            <Text
              numberOfLines={1}
              style={[
                styles.trackName,
                {
                  color: current
                    ? colors.accentBright
                    : colors.text,
                },
              ]}
            >
              {track.title}
            </Text>

            <View style={styles.trackSubtitleRow}>
              {current ? (
                <Equalizer
                  color={colors.accent}
                  playing={playing}
                />
              ) : null}

              <Text
                numberOfLines={1}
                style={[
                  styles.caption,
                  {
                    color: current
                      ? colors.accent
                      : colors.textMuted,
                  },
                ]}
              >
                {subtitle ||
                  (track.durationMs
                    ? timeLabel(track.durationMs)
                    : 'Аудио')}
              </Text>
            </View>
          </View>

          {selecting ? (
            <SelectionRing
              checked={selected}
              colors={colors}
            />
          ) : null}
        </TouchableOpacity>

        {!selecting && onAction ? (
          <IconButton
            colors={colors}
            transparent
            size={42}
            iconSize={19}
            icon={
              action === 'remove'
                ? 'trash-outline'
                : 'ellipsis-vertical'
            }
            label={
              action === 'remove'
                ? 'Удалить из плейлиста'
                : 'Меню трека'
            }
            onPress={() => onAction(track)}
          />
        ) : null}
      </View>
    </Entrance>
  );
});

/* ============================================================
   Search box
   ============================================================ */

function SearchBox({
  colors,
  value,
  onChange,
  placeholder = 'Поиск по трекам…',
}) {
  return (
    <View
      style={[
        styles.search,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <Ionicons
        name="search-outline"
        color={colors.textMuted}
        size={19}
      />

      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textDim}
        selectionColor={colors.accent}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        underlineColorAndroid="transparent"
        style={[
          styles.searchInput,
          { color: colors.text },
        ]}
      />

      {value.length > 0 ? (
        <TouchableOpacity
          hitSlop={10}
          onPress={() => onChange('')}
        >
          <Ionicons
            name="close-circle"
            color={colors.textMuted}
            size={20}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/* ============================================================
   Lazy artwork loader
   ============================================================ */

function useArtworkLoader(fetchArtwork) {
  const pending = useRef([]);
  const queuedIds = useRef(new Set());
  const running = useRef(0);
  const mounted = useRef(true);

  const pump = useCallback(() => {
    while (
      mounted.current &&
      running.current < 2 &&
      pending.current.length > 0
    ) {
      const track = pending.current.shift();

      running.current += 1;

      Promise.resolve(fetchArtwork(track))
        .catch(() => {})
        .finally(() => {
          queuedIds.current.delete(track.id);
          running.current -= 1;

          if (mounted.current) {
            pump();
          }
        });
    }
  }, [fetchArtwork]);

  const request = useCallback(
    (track) => {
      if (!track?.id) return;

      if (queuedIds.current.has(track.id)) {
        return;
      }

      queuedIds.current.add(track.id);
      pending.current.push(track);

      pump();
    },
    [pump]
  );

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      pending.current = [];
      queuedIds.current.clear();
    };
  }, []);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }) => {
      for (const entry of viewableItems) {
        const track = entry.item?.track || entry.item;

        if (track?.id) request(track);
      }
    }
  ).current;

  return {
    request,
    onViewableItemsChanged,
  };
}

/* ============================================================
   Shared selectable-list state
   ============================================================ */

function useTrackSelection(
  visibleTracks,
  active,
  setActive
) {
  const [selected, setSelected] = useState(
    () => new Set()
  );

  const [rangeMode, setRangeMode] = useState(false);
  const [anchor, setAnchor] = useState(null);

  const selectedRef = useLatest(selected);
  const visibleRef = useLatest(visibleTracks);
  const activeRef = useLatest(active);
  const rangeRef = useLatest(rangeMode);
  const anchorRef = useLatest(anchor);
  const setActiveRef = useLatest(setActive);

  const commit = useCallback((next) => {
    selectedRef.current = next;
    setSelected(next);
  }, []);

  const clear = useCallback(() => {
    commit(new Set());

    setAnchor(null);
    setRangeMode(false);
  }, [commit]);

  const cancel = useCallback(() => {
    clear();
    setActiveRef.current(false);
  }, [clear]);

  const start = useCallback(
    (track) => {
      setActiveRef.current(true);

      if (track?.id) {
        commit(new Set([track.id]));
        setAnchor(track.id);
      }

      setRangeMode(false);
    },
    [commit]
  );

  const toggle = useCallback(
    (track) => {
      if (!track?.id) return;

      const next = new Set(selectedRef.current);
      const items = visibleRef.current;

      if (rangeRef.current && anchorRef.current) {
        const a = items.findIndex(
          (item) => item.id === anchorRef.current
        );

        const b = items.findIndex(
          (item) => item.id === track.id
        );

        if (a >= 0 && b >= 0) {
          const startIndex = Math.min(a, b);
          const endIndex = Math.max(a, b);

          for (
            let i = startIndex;
            i <= endIndex;
            i += 1
          ) {
            next.add(items[i].id);
          }

          commit(next);

          setAnchor(track.id);
          setRangeMode(false);

          return;
        }
      }

      if (next.has(track.id)) {
        next.delete(track.id);

        if (anchorRef.current === track.id) {
          setAnchor(null);
        }
      } else {
        next.add(track.id);
        setAnchor(track.id);
      }

      setRangeMode(false);
      commit(next);
    },
    [commit]
  );

  const longPress = useCallback(
    (track) => {
      if (activeRef.current) {
        toggle(track);
      } else {
        start(track);
      }
    },
    [start, toggle]
  );

  const allVisibleSelected = useMemo(() => {
    return (
      visibleTracks.length > 0 &&
      visibleTracks.every((item) =>
        selected.has(item.id)
      )
    );
  }, [visibleTracks, selected]);

  const toggleAll = useCallback(() => {
    const next = new Set(selectedRef.current);
    const visible = visibleRef.current;

    const all = visible.every((item) =>
      next.has(item.id)
    );

    for (const item of visible) {
      if (all) {
        next.delete(item.id);
      } else {
        next.add(item.id);
      }
    }

    commit(next);

    setAnchor(null);
    setRangeMode(false);
  }, [commit]);

  const canSelectRange = useMemo(() => {
    return (
      anchor !== null &&
      visibleTracks.some(
        (item) => item.id === anchor
      )
    );
  }, [anchor, visibleTracks]);

  const toggleRange = useCallback(() => {
    setRangeMode((previous) => !previous);
  }, []);

  useEffect(() => {
    if (!active) {
      clear();
    }
  }, [active, clear]);

  useEffect(() => {
    if (!canSelectRange && rangeMode) {
      setRangeMode(false);
    }
  }, [canSelectRange, rangeMode]);

  return {
    selected,
    count: selected.size,
    start,
    cancel,
    clear,
    toggle,
    longPress,
    toggleAll,
    toggleRange,
    rangeMode,
    allVisibleSelected,
    canSelectRange,
  };
}

/* ============================================================
   Bottom sheet
   ============================================================ */

function BottomSheet({
  visible,
  onClose,
  colors,
  title,
  children,
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const progress = useRef(
    new Animated.Value(0)
  ).current;

  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
    }

    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 235 : 175,
      easing: visible
        ? Easing.out(Easing.cubic)
        : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
      }
    });

    return () => animation.stop();
  }, [visible, progress]);

  if (!mounted) return null;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={
          Platform.OS === 'ios' ? 'padding' : undefined
        }
        style={styles.sheetRoot}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFillObject,
            {
              backgroundColor: '#000000',
              opacity: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.67],
              }),
            },
          ]}
        />

        <Pressable
          accessibilityLabel="Закрыть"
          style={StyleSheet.absoluteFillObject}
          onPress={onClose}
        />

        <Animated.View
          style={[
            styles.bottomSheet,
            {
              maxHeight: height * 0.84,
              paddingBottom: Math.max(
                20,
                insets.bottom + 12
              ),
              backgroundColor: colors.surfaceCard,
              borderColor: colors.border,
              opacity: progress,

              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [70, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.sheetHandle,
              { backgroundColor: colors.textDim },
            ]}
          />

          <View style={styles.sheetHeading}>
            <Text
              numberOfLines={1}
              style={[
                styles.sectionTitle,
                styles.flex,
                { color: colors.text },
              ]}
            >
              {title}
            </Text>

            <IconButton
              colors={colors}
              icon="close"
              label="Закрыть"
              onPress={onClose}
              size={38}
            />
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SheetAction({
  colors,
  title,
  subtitle,
  icon,
  onPress,
  leading,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.74}
      style={[
        styles.sheetAction,
        { borderBottomColor: colors.border },
      ]}
    >
      {leading}

      <View style={styles.flex}>
        <Text
          numberOfLines={1}
          style={[
            styles.trackName,
            { color: colors.text },
          ]}
        >
          {title}
        </Text>

        {subtitle ? (
          <Text
            style={[
              styles.caption,
              {
                color: colors.textMuted,
                marginTop: 4,
              },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      <Ionicons
        name={icon}
        size={22}
        color={colors.accent}
      />
    </TouchableOpacity>
  );
}

/* ============================================================
   Bulk playlist picker
   ============================================================ */

function BulkPlaylistSheet({
  visible,
  app,
  selected,
  onClose,
  onComplete,
}) {
  const colors = app.COLORS;

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const submitting = useRef(false);

  useEffect(() => {
    if (visible) {
      setCreating(false);
      setName('');
      submitting.current = false;
    }
  }, [visible]);

  const submit = (playlistId, newName = '') => {
    if (submitting.current) return;

    submitting.current = true;

    const result = app.addTracksToPlaylist(
      playlistId,
      selected,
      newName
    );

    if (!result.ok) {
      submitting.current = false;
      notify(result.message);
      return;
    }

    Keyboard.dismiss();

    onComplete();

    const message = result.duplicates
      ? `Добавлено: ${result.added} (${result.duplicates} уже были в плейлисте)`
      : `Добавлено: ${result.added} • ${result.playlistName}`;

    notify(message);
  };

  return (
    <BottomSheet
      visible={visible}
      colors={colors}
      title={`В плейлист • ${selected.size}`}
      onClose={onClose}
    >
      {creating ? (
        <View style={styles.createRow}>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            maxLength={80}
            placeholder="Название плейлиста"
            placeholderTextColor={colors.textDim}
            selectionColor={colors.accent}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
            onSubmitEditing={() => {
              if (name.trim()) {
                submit(null, name);
              }
            }}
          />

          <Button
            colors={colors}
            title="Создать"
            primary
            disabled={!name.trim()}
            onPress={() => submit(null, name)}
          />
        </View>
      ) : (
        <SheetAction
          colors={colors}
          title="+ Новый плейлист"
          icon="add-circle-outline"
          onPress={() => setCreating(true)}
        />
      )}

      {app.playlists.map((playlist) => {
        const existing = new Set(
          playlist.trackIds.map(String)
        );

        let duplicates = 0;

        selected.forEach((id) => {
          if (existing.has(id)) duplicates += 1;
        });

        return (
          <SheetAction
            key={playlist.id}
            colors={colors}
            title={playlist.name}
            subtitle={
              duplicates > 0
                ? `Уже добавлено: ${duplicates} из ${selected.size}`
                : `Треков: ${playlist.trackIds.length}`
            }
            icon={
              duplicates === selected.size
                ? 'checkmark-circle'
                : 'add-circle-outline'
            }
            onPress={() => submit(playlist.id)}
          />
        );
      })}
    </BottomSheet>
  );
}

/* ============================================================
   Selection toolbar
   ============================================================ */

function SelectionToolbar({
  colors,
  selection,
  onAdd,
}) {
  return (
    <Entrance>
      <View
        style={[
          styles.selectionToolbar,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.flex}>
          <Text
            numberOfLines={1}
            style={[
              styles.selectionCount,
              { color: colors.accentBright },
            ]}
          >
            Выбрано: {selection.count}
          </Text>

          <TouchableOpacity
            onPress={selection.clear}
            hitSlop={8}
          >
            <Text
              style={[
                styles.caption,
                {
                  color: colors.textMuted,
                  marginTop: 3,
                },
              ]}
            >
              Очистить
            </Text>
          </TouchableOpacity>
        </View>

        <Button
          colors={colors}
          icon="albums-outline"
          title="В плейлист"
          primary
          disabled={!selection.count}
          onPress={onAdd}
        />

        <IconButton
          colors={colors}
          icon="close"
          label="Отменить выбор"
          size={38}
          transparent
          onPress={selection.cancel}
        />
      </View>
    </Entrance>
  );
}

/* ============================================================
   Playback mode selector
   ============================================================ */

function ModeSelector({ app }) {
  const colors = app.COLORS;

  return (
    <View
      style={[
        styles.modeBar,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      {app.MODES.map((mode) => {
        const active = mode.key === app.modeKey;

        return (
          <TouchableOpacity
            key={mode.key}
            activeOpacity={0.78}
            onPress={() => {
              if (!active) {
                app.handleSelectMode(mode);
              }
            }}
            style={[
              styles.modeButton,
              {
                backgroundColor: active
                  ? colors.accent
                  : 'transparent',
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.modeLabel,
                {
                  color: active
                    ? colors.accentText
                    : colors.textMuted,
                },
              ]}
            >
              {mode.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/* ============================================================
   Playlist artwork and rows
   ============================================================ */

const PlaylistTile = memo(function PlaylistTile({
  playlist,
  artworkMap,
  colors,
  onImageError,
}) {
  const coverId = playlist.trackIds.find(
    (id) => artworkMap[id]
  );

  return (
    <View style={styles.playlistTile}>
      <View
        style={[
          styles.playlistBack,
          { backgroundColor: colors.accentGlow },
        ]}
      />

      <Artwork
        id={coverId || playlist.id}
        uri={coverId ? artworkMap[coverId] : null}
        colors={colors}
        size={44}
        radius={13}
        icon={
          playlist.id === 'pl_default'
            ? 'heart'
            : 'albums-outline'
        }
        onError={onImageError}
      />
    </View>
  );
});

function PlaylistRow({
  app,
  playlist,
  index,
  onOpen,
}) {
  const colors = app.COLORS;

  return (
    <Entrance index={index}>
      <View
        style={[
          styles.playlistCard,
          {
            backgroundColor: colors.surfaceCard,
            borderColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.trackMain}
          activeOpacity={0.74}
          onPress={() => onOpen(playlist)}
        >
          <PlaylistTile
            playlist={playlist}
            artworkMap={app.artworkMap}
            colors={colors}
            onImageError={app.invalidateArtwork}
          />

          <View style={styles.trackText}>
            <Text
              numberOfLines={1}
              style={[
                styles.trackName,
                { color: colors.text },
              ]}
            >
              {playlist.name}
            </Text>

            <Text
              style={[
                styles.caption,
                {
                  color: colors.textMuted,
                  marginTop: 4,
                },
              ]}
            >
              Треков: {playlist.trackIds.length}
            </Text>
          </View>
        </TouchableOpacity>

        <IconButton
          colors={colors}
          icon="shuffle-outline"
          label="Перемешать плейлист"
          size={38}
          iconSize={18}
          onPress={() =>
            app.playPlaylist(playlist, true)
          }
        />

        <IconButton
          colors={colors}
          icon="play"
          label="Воспроизвести плейлист"
          active
          size={40}
          iconSize={18}
          onPress={() =>
            app.playPlaylist(playlist, false)
          }
        />
      </View>
    </Entrance>
  );
}

/* ============================================================
   Shared headings
   ============================================================ */

function SectionHeading({
  colors,
  title,
  action,
  onPress,
}) {
  return (
    <View style={styles.sectionHeading}>
      <Text
        style={[
          styles.sectionTitle,
          styles.flex,
          { color: colors.text },
        ]}
      >
        {title}
      </Text>

      {action ? (
        <TouchableOpacity
          onPress={onPress}
          hitSlop={8}
        >
          <Text
            style={[
              styles.sectionLink,
              { color: colors.accent },
            ]}
          >
            {action}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function EmptyMessage({ colors, children }) {
  return (
    <View style={styles.empty}>
      <Ionicons
        name="musical-notes-outline"
        size={34}
        color={colors.textDim}
      />

      <Text
        style={[
          styles.emptyText,
          { color: colors.textMuted },
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

/* ============================================================
   Home screen
   ============================================================ */

function HomeScreen({
  app,
  recentTracks,
  queueItems,
  requestArtwork,
}) {
  const colors = app.COLORS;
  const current = app.currentTrack;

  useEffect(() => {
    recentTracks.forEach(requestArtwork);

    if (current) {
      requestArtwork(current);
    }
  }, [recentTracks, current, requestArtwork]);

  const openPlaylist = (playlist) => {
    app.setPlaylistSearchQuery('');
    app.setActivePlaylistId(playlist.id);
    app.changeTab('playlists');
  };

  const playRecent = useCallback(
    (track) => {
      const index = recentTracks.findIndex(
        (item) => item.id === track.id
      );

      if (index >= 0) {
        app.playFromQueue(
          index,
          recentTracks,
          'Недавние треки',
          0
        );
      }
    },
    [recentTracks, app.playFromQueue]
  );

  return (
    <ScrollView
      style={styles.flex}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.screenContent}
    >
      <View style={styles.header}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.heading,
            styles.flex,
            { color: colors.text },
          ]}
        >
          CloudBeat{' '}
          <Text style={{ color: colors.accent }}>
            Player
          </Text>
        </Text>

        <IconButton
          colors={colors}
          icon="color-palette-outline"
          label="Цветовая палитра"
          onPress={() =>
            app.setPaletteModalVisible(true)
          }
        />

        <IconButton
          colors={colors}
          icon="search-outline"
          label="Поиск"
          onPress={() => app.changeTab('library')}
        />
      </View>

      <Entrance>
        <View
          style={[
            styles.hero,
            {
              backgroundColor: colors.surfaceCard,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.spread}>
            <View
              style={[
                styles.sourcePill,
                {
                  backgroundColor: colors.accentSoft,
                },
              ]}
            >
              <Ionicons
                name="radio-outline"
                color={colors.accent}
                size={15}
              />

              <Text
                numberOfLines={1}
                style={[
                  styles.sourceText,
                  {
                    color: colors.accent,
                    flexShrink: 1,
                  },
                ]}
              >
                {app.queueSourceLabel}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.inline}
              onPress={() =>
                app.setSleepModalVisible(true)
              }
            >
              <Ionicons
                name="moon-outline"
                size={16}
                color={
                  app.sleepEndTime
                    ? colors.accent
                    : colors.textMuted
                }
              />

              <Text
                style={[
                  styles.caption,
                  { color: colors.textMuted },
                ]}
              >
                {app.sleepEndTime
                  ? timeLabel(
                      app.sleepRemainingSec * 1000
                    )
                  : 'Сон'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.heroPlayback}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.heroTrack}
              onPress={() =>
                app.openFullPlayer('controls')
              }
            >
              <Artwork
                id={current?.id}
                uri={app.artworkMap[current?.id]}
                colors={colors}
                size={62}
                radius={18}
                onError={app.invalidateArtwork}
              />

              <View style={styles.flex}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.caption,
                    { color: colors.textMuted },
                  ]}
                >
                  {app.isPlaying
                    ? 'Сейчас играет'
                    : current
                    ? `Продолжить с ${timeLabel(
                        app.position
                      )}`
                    : 'Готов к запуску'}
                </Text>

                <Text
                  numberOfLines={1}
                  style={[
                    styles.heroTitle,
                    { color: colors.text },
                  ]}
                >
                  {current?.title || 'Выберите трек'}
                </Text>

                <Text
                  numberOfLines={1}
                  style={[
                    styles.heroMeta,
                    { color: colors.accent },
                  ]}
                >
                  {current
                    ? `${app.currentMode.label} • ${timeLabel(
                        app.position
                      )} / ${timeLabel(app.duration)}`
                    : `Треков: ${app.tracks.length}`}
                </Text>
              </View>
            </TouchableOpacity>

            <IconButton
              colors={colors}
              icon={app.isPlaying ? 'pause' : 'play'}
              label={
                app.isPlaying
                  ? 'Пауза'
                  : 'Воспроизвести'
              }
              active
              size={48}
              iconSize={23}
              onPress={app.togglePlay}
            />
          </View>

          <ModeSelector app={app} />

          <TouchableOpacity
            onPress={() =>
              app.openFullPlayer('queue')
            }
            style={[
              styles.queueLink,
              { borderTopColor: colors.border },
            ]}
          >
            <Ionicons
              name="list-outline"
              size={19}
              color={colors.accent}
            />

            <Text
              style={[
                styles.buttonText,
                styles.flex,
                { color: colors.text },
              ]}
            >
              Очередь ({queueItems.length})
            </Text>

            <Ionicons
              name="chevron-forward"
              color={colors.textMuted}
              size={17}
            />
          </TouchableOpacity>
        </View>
      </Entrance>

      <SectionHeading
        colors={colors}
        title="Быстрый запуск плейлистов"
        action="Все"
        onPress={() => {
          app.setActivePlaylistId(null);
          app.changeTab('playlists');
        }}
      />

      {app.playlists.slice(0, 4).map(
        (playlist, index) => (
          <PlaylistRow
            key={playlist.id}
            app={app}
            playlist={playlist}
            index={index}
            onOpen={openPlaylist}
          />
        )
      )}

      <SectionHeading
        colors={colors}
        title="Недавние треки"
        action={`Все (${app.tracks.length})`}
        onPress={() => app.changeTab('library')}
      />

      {recentTracks.length ? (
        recentTracks.map((track, index) => (
          <TrackRow
            key={track.id}
            track={track}
            index={index}
            colors={colors}
            current={current?.id === track.id}
            playing={
              current?.id === track.id &&
              app.isPlaying
            }
            uri={app.artworkMap[track.id]}
            onPress={playRecent}
            onAction={app.setPickerTrack}
            onImageError={app.invalidateArtwork}
          />
        ))
      ) : (
        <Text
          style={[
            styles.emptyText,
            { color: colors.textMuted },
          ]}
        >
          Здесь появятся недавно запущенные треки.
        </Text>
      )}
    </ScrollView>
  );
}

/* ============================================================
   Tracks screen
   ============================================================ */

function LibraryScreen({
  app,
  filteredTracks,
  trackIndices,
  onViewableItemsChanged,
}) {
  const colors = app.COLORS;

  const [pickerVisible, setPickerVisible] =
    useState(false);

  const selection = useTrackSelection(
    filteredTracks,
    app.selectionActive,
    app.changeSelectionMode
  );

  const listRef = useRef(null);

  useEffect(() => {
    if (!app.selectionActive) return undefined;

    const subscription =
      BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          selection.cancel();
          return true;
        }
      );

    return () => subscription.remove();
  }, [app.selectionActive, selection.cancel]);

  useEffect(() => {
    listRef.current?.scrollToOffset({
      offset: 0,
      animated: false,
    });
  }, [app.searchQuery]);

  const playTrack = useCallback(
    (track) => {
      const index = trackIndices.get(track.id);

      if (index !== undefined) {
        app.playFromQueue(
          index,
          app.tracks,
          'Все треки',
          0
        );
      }
    },
    [
      trackIndices,
      app.tracks,
      app.playFromQueue,
    ]
  );

  const selecting = app.selectionActive;

  const renderTrack = useCallback(
    ({ item, index }) => {
      const current =
        app.currentTrack?.id === item.id;

      return (
        <TrackRow
          track={item}
          index={index}
          colors={colors}
          current={current}
          playing={current && app.isPlaying}
          selected={selection.selected.has(item.id)}
          selecting={selecting}
          uri={app.artworkMap[item.id]}
          onPress={
            selecting
              ? selection.toggle
              : playTrack
          }
          onLongPress={selection.longPress}
          onAction={app.setPickerTrack}
          onImageError={app.invalidateArtwork}
        />
      );
    },
    [
      colors,
      app.currentTrack?.id,
      app.isPlaying,
      app.artworkMap,
      app.setPickerTrack,
      app.invalidateArtwork,
      selection.selected,
      selection.toggle,
      selection.longPress,
      selecting,
      playTrack,
    ]
  );

  const title = app.searchQuery.trim()
    ? `Треки (${filteredTracks.length}/${app.tracks.length})`
    : `Треки (${app.tracks.length})`;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.heading,
            styles.flex,
            { color: colors.text },
          ]}
        >
          {selecting
            ? `Выбрано: ${selection.count}`
            : title}
        </Text>

        {!selecting ? (
          <>
            <Button
              colors={colors}
              icon="checkmark-circle-outline"
              title="Выбрать"
              disabled={!app.libraryReady}
              onPress={() => selection.start()}
            />

            <IconButton
              colors={colors}
              icon="refresh-outline"
              label="Обновить"
              disabled={app.loadingTracks}
              onPress={() =>
                app.loadLocalTracks(null)
              }
            />
          </>
        ) : (
          <Button
            colors={colors}
            title="Отмена"
            onPress={selection.cancel}
          />
        )}
      </View>

      <SearchBox
        colors={colors}
        value={app.searchQuery}
        onChange={app.setSearchQuery}
      />

      {selecting ? (
        <View style={styles.selectionOptions}>
          <Button
            colors={colors}
            title={
              selection.allVisibleSelected
                ? 'Снять выбор'
                : 'Выбрать все'
            }
            disabled={!filteredTracks.length}
            onPress={selection.toggleAll}
            style={styles.flex}
          />

          <Button
            colors={colors}
            title={
              selection.rangeMode
                ? 'Выберите конец'
                : 'Диапазон'
            }
            icon="resize-outline"
            primary={selection.rangeMode}
            disabled={!selection.canSelectRange}
            onPress={selection.toggleRange}
            style={styles.flex}
          />
        </View>
      ) : null}

      {app.loadingTracks ? (
        <ActivityIndicator
          color={colors.accent}
          size="large"
          style={{ marginVertical: 28 }}
        />
      ) : (
        <FlatList
          ref={listRef}
          style={styles.flex}
          data={filteredTracks}
          keyExtractor={(item) => item.id}
          renderItem={renderTrack}
          extraData={selection.selected}
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={32}
          windowSize={7}
          removeClippedSubviews={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={
            onViewableItemsChanged
          }
          viewabilityConfig={VIEWABILITY_CONFIG}
          contentContainerStyle={{
            paddingTop: 2,
            paddingBottom: 12,
          }}
          ListEmptyComponent={
            <EmptyMessage colors={colors}>
              {app.permissionDenied
                ? 'Нет доступа к аудио. Выдайте разрешение в настройках и обновите список.'
                : app.searchQuery.trim()
                ? 'По вашему запросу ничего не найдено.'
                : 'Аудиофайлы на устройстве не найдены.'}
            </EmptyMessage>
          }
        />
      )}

      {selecting ? (
        <SelectionToolbar
          colors={colors}
          selection={selection}
          onAdd={() => {
            Keyboard.dismiss();
            setPickerVisible(true);
          }}
        />
      ) : null}

      <BulkPlaylistSheet
        visible={pickerVisible}
        app={app}
        selected={selection.selected}
        onClose={() => setPickerVisible(false)}
        onComplete={() => {
          setPickerVisible(false);
          selection.cancel();
        }}
      />
    </View>
  );
}

/* ============================================================
   Playlists screen
   ============================================================ */

function PlaylistsScreen({
  app,
  tracksById,
  onViewableItemsChanged,
}) {
  const colors = app.COLORS;

  const activePlaylist = app.playlists.find(
    (playlist) =>
      playlist.id === app.activePlaylistId
  );

  const rawTracks = useMemo(() => {
    if (!activePlaylist) return [];

    return activePlaylist.trackIds
      .map((id) => tracksById.get(String(id)))
      .filter(Boolean);
  }, [activePlaylist, tracksById]);

  const filtered = useMemo(
    () =>
      filterTracks(
        rawTracks,
        app.playlistSearchQuery
      ),
    [rawTracks, app.playlistSearchQuery]
  );

  const indices = useMemo(() => {
    return new Map(
      rawTracks.map((track, index) => [
        track.id,
        index,
      ])
    );
  }, [rawTracks]);

  const playTrack = useCallback(
    (track) => {
      const index = indices.get(track.id);

      if (index !== undefined && activePlaylist) {
        app.playFromQueue(
          index,
          rawTracks,
          `Плейлист: ${activePlaylist.name}`,
          0
        );
      }
    },
    [
      indices,
      rawTracks,
      activePlaylist,
      app.playFromQueue,
    ]
  );

  const appRef = useLatest(app);

  const remove = useCallback(
    (track) => {
      if (!activePlaylist) return;

      appRef.current.toggleTrackInPlaylist(
        activePlaylist.id,
        track.id
      );
    },
    [activePlaylist]
  );

  const openPlaylist = (playlist) => {
    app.setPlaylistSearchQuery('');
    app.setActivePlaylistId(playlist.id);
  };

  const closePlaylist = () => {
    app.setPlaylistSearchQuery('');
    app.setActivePlaylistId(null);
  };

  useEffect(() => {
    if (!activePlaylist) return undefined;

    const subscription =
      BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          if (appRef.current.fullPlayerVisible) {
            return false;
          }

          appRef.current.setPlaylistSearchQuery('');
          appRef.current.setActivePlaylistId(null);

          return true;
        }
      );

    return () => subscription.remove();
  }, [activePlaylist]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {activePlaylist ? (
          <IconButton
            colors={colors}
            icon="arrow-back"
            label="Все плейлисты"
            onPress={closePlaylist}
          />
        ) : null}

        <Text
          numberOfLines={1}
          style={[
            styles.heading,
            styles.flex,
            { color: colors.text },
          ]}
        >
          {activePlaylist
            ? activePlaylist.name
            : 'Плейлисты'}
        </Text>

        {activePlaylist ? (
          <>
            <IconButton
              colors={colors}
              icon="shuffle-outline"
              label="Перемешать"
              onPress={() =>
                app.playPlaylist(
                  activePlaylist,
                  true
                )
              }
            />

            <IconButton
              colors={colors}
              icon="play"
              label="Воспроизвести"
              active
              onPress={() =>
                app.playPlaylist(
                  activePlaylist,
                  false
                )
              }
            />
          </>
        ) : (
          <IconButton
            colors={colors}
            icon="color-palette-outline"
            label="Цветовая палитра"
            onPress={() =>
              app.setPaletteModalVisible(true)
            }
          />
        )}
      </View>

      {!activePlaylist ? (
        <>
          <View style={styles.createRow}>
            <TextInput
              value={app.newPlaylistName}
              onChangeText={app.setNewPlaylistName}
              placeholder="Название плейлиста…"
              placeholderTextColor={colors.textDim}
              selectionColor={colors.accent}
              maxLength={80}
              autoCorrect={false}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              onSubmitEditing={() => {
                if (
                  app.newPlaylistName.trim() &&
                  app.libraryReady
                ) {
                  app.createPlaylist();
                }
              }}
            />

            <Button
              colors={colors}
              title="Создать"
              primary
              disabled={
                !app.newPlaylistName.trim() ||
                !app.libraryReady
              }
              onPress={app.createPlaylist}
            />
          </View>

          <FlatList
            data={app.playlists}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingBottom: 12,
            }}
            renderItem={({ item, index }) => (
              <PlaylistRow
                app={app}
                playlist={item}
                index={index}
                onOpen={openPlaylist}
              />
            )}
          />
        </>
      ) : (
        <>
          <SearchBox
            colors={colors}
            value={app.playlistSearchQuery}
            onChange={app.setPlaylistSearchQuery}
            placeholder="Поиск в плейлисте…"
          />

          <FlatList
            key={activePlaylist.id}
            data={filtered}
            keyExtractor={(item) => item.id}
            initialNumToRender={12}
            maxToRenderPerBatch={8}
            windowSize={7}
            removeClippedSubviews={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            viewabilityConfig={VIEWABILITY_CONFIG}
            onViewableItemsChanged={
              onViewableItemsChanged
            }
            contentContainerStyle={{
              paddingBottom: 12,
            }}
            ListEmptyComponent={
              <EmptyMessage colors={colors}>
                {app.playlistSearchQuery.trim()
                  ? 'В этом плейлисте ничего не найдено.'
                  : 'Здесь пока пусто. Выберите треки во вкладке «Треки» и нажмите «В плейлист».'}
              </EmptyMessage>
            }
            renderItem={({ item, index }) => (
              <TrackRow
                track={item}
                index={index}
                colors={colors}
                current={
                  app.currentTrack?.id === item.id
                }
                playing={
                  app.currentTrack?.id === item.id &&
                  app.isPlaying
                }
                uri={app.artworkMap[item.id]}
                action="remove"
                onPress={playTrack}
                onAction={remove}
                onImageError={app.invalidateArtwork}
              />
            )}
          />
        </>
      )}
    </View>
  );
}

/* ============================================================
   Mini-player
   ============================================================ */

function MiniPlayer({ app }) {
  const colors = app.COLORS;
  const track = app.currentTrack;

  if (
    !app.miniPlayerMounted ||
    !track ||
    app.selectionActive
  ) {
    return null;
  }

  const progress = app.miniPlayerAnim;

  const playbackProgress = Math.min(
    1,
    Math.max(
      0,
      app.position / Math.max(1, app.duration)
    )
  );

  return (
    <Animated.View
      pointerEvents={
        app.shouldShowMiniPlayer ? 'auto' : 'none'
      }
      {...app.miniPanResponder.panHandlers}
      style={[
        styles.miniOuter,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [45, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.965, 1],
              }),
            },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.miniBody,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.miniTrack}
          activeOpacity={0.8}
          onPress={() =>
            app.openFullPlayer('controls')
          }
        >
          <Ionicons
            name="chevron-up"
            color={colors.accent}
            size={18}
          />

          <Artwork
            id={track.id}
            uri={app.artworkMap[track.id]}
            colors={colors}
            size={40}
            radius={12}
            onError={app.invalidateArtwork}
          />

          <View style={styles.flex}>
            <Text
              numberOfLines={1}
              style={[
                styles.miniTitle,
                { color: colors.text },
              ]}
            >
              {track.title}
            </Text>

            <Text
              numberOfLines={1}
              style={[
                styles.caption,
                {
                  color: colors.textMuted,
                  marginTop: 3,
                },
              ]}
            >
              {app.currentMode.label} •{' '}
              {timeLabel(app.position)}
            </Text>
          </View>
        </TouchableOpacity>

        <IconButton
          colors={colors}
          icon={app.isPlaying ? 'pause' : 'play'}
          label={
            app.isPlaying
              ? 'Пауза'
              : 'Воспроизвести'
          }
          size={40}
          iconSize={18}
          active
          onPress={app.togglePlay}
        />

        <IconButton
          colors={colors}
          icon="play-skip-forward"
          label="Следующий трек"
          size={36}
          iconSize={18}
          transparent
          onPress={app.playNextTrack}
        />

        <View
          pointerEvents="none"
          style={[
            styles.miniProgress,
            {
              backgroundColor: colors.accent,
              width: `${playbackProgress * 100}%`,
            },
          ]}
        />
      </View>
    </Animated.View>
  );
}

/* ============================================================
   Scrolling long track titles
   ============================================================ */

const MarqueeText = memo(function MarqueeText({
  text,
  color,
}) {
  const [containerWidth, setContainerWidth] =
    useState(0);

  const [textWidth, setTextWidth] = useState(0);

  const translate = useRef(
    new Animated.Value(0)
  ).current;

  useEffect(() => {
    translate.stopAnimation();
    translate.setValue(0);

    const overflow = textWidth - containerWidth;

    if (containerWidth <= 0 || overflow <= 4) {
      return undefined;
    }

    const duration = Math.max(
      2100,
      (overflow / 32) * 1000
    );

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(1200),

        Animated.timing(translate, {
          toValue: -overflow,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }),

        Animated.delay(950),

        Animated.timing(translate, {
          toValue: 0,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }),
      ])
    );

    animation.start();

    return () => animation.stop();
  }, [text, textWidth, containerWidth, translate]);

  return (
    <View
      style={styles.marquee}
      onLayout={(event) =>
        setContainerWidth(
          event.nativeEvent.layout.width
        )
      }
    >
      <View
        style={{
          width: 5000,
          alignItems: 'flex-start',
        }}
      >
        <Animated.Text
          numberOfLines={1}
          onLayout={(event) =>
            setTextWidth(
              event.nativeEvent.layout.width
            )
          }
          style={[
            styles.playerTitle,
            {
              color,
              transform: [
                { translateX: translate },
              ],
            },
          ]}
        >
          {text}
        </Animated.Text>
      </View>
    </View>
  );
});

/* ============================================================
   Full-screen playback controls
   ============================================================ */

function PlayerControls({ app }) {
  const colors = app.COLORS;
  const current = app.currentTrack;

  const { width, height } = useWindowDimensions();

  const artSize = Math.floor(
    Math.max(
      130,
      Math.min(
        width * 0.67,
        height * 0.315,
        350
      )
    )
  );

  return (
    <ScrollView
      style={styles.flex}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.playerContent}
    >
      <Entrance>
        <View style={styles.coverContainer}>
          <View
            style={[
              styles.coverFrame,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.accentSoft,
              },
            ]}
          >
            <Artwork
              id={current?.id}
              uri={app.artworkMap[current?.id]}
              colors={colors}
              size={artSize}
              radius={29}
              icon="musical-notes"
              onError={app.invalidateArtwork}
            />
          </View>
        </View>
      </Entrance>

      <View style={styles.playerTitleRow}>
        <View style={styles.flex}>
          <MarqueeText
            text={
              current?.title || 'Трек не выбран'
            }
            color={colors.text}
          />

          <Text
            numberOfLines={1}
            style={[
              styles.playerSubtitle,
              { color: colors.textMuted },
            ]}
          >
            {current
              ? `${app.currentMode.label} (${app.currentMode.rate}x) • ${app.currentMode.hint}`
              : 'Выберите трек из списка'}
          </Text>
        </View>

        {current ? (
          <IconButton
            colors={colors}
            icon="add"
            label="Добавить в плейлист"
            onPress={() =>
              app.setPickerTrack(current)
            }
          />
        ) : null}
      </View>

      <ModeSelector app={app} />

      <View>
        <Slider
          style={styles.slider}
          minimumValue={0}
          maximumValue={Math.max(1, app.duration)}
          value={Math.min(
            app.position,
            Math.max(1, app.duration)
          )}
          disabled={!current}
          minimumTrackTintColor={colors.accent}
          maximumTrackTintColor={colors.border}
          thumbTintColor={colors.accentBright}
          onSlidingStart={app.startSeeking}
          onValueChange={app.updateSeekValue}
          onSlidingComplete={
            app.handleSeekComplete
          }
        />

        <View style={styles.spread}>
          <Text
            style={[
              styles.caption,
              { color: colors.textMuted },
            ]}
          >
            {timeLabel(app.position)}
          </Text>

          <Text
            style={[
              styles.caption,
              { color: colors.textMuted },
            ]}
          >
            {timeLabel(app.duration)}
          </Text>
        </View>
      </View>

      <View style={styles.seekControls}>
        <IconButton
          colors={colors}
          icon="shuffle-outline"
          label="Случайный порядок"
          active={app.isShuffle}
          onPress={app.toggleShuffle}
        />

        <Button
          colors={colors}
          title="−10с"
          icon="play-back"
          onPress={() => app.seekBySeconds(-10)}
          style={styles.flex}
        />

        <Button
          colors={colors}
          title="+10с"
          icon="play-forward"
          onPress={() => app.seekBySeconds(10)}
          style={styles.flex}
        />

        <IconButton
          colors={colors}
          icon="repeat-outline"
          label="Повтор"
          active={app.isRepeat}
          onPress={app.toggleRepeat}
        />
      </View>

      <View style={styles.playbackControls}>
        <IconButton
          colors={colors}
          icon="play-skip-back"
          label="Предыдущий трек"
          size={54}
          iconSize={24}
          onPress={app.playPrevTrack}
        />

        <View
          style={[
            styles.mainPlayFrame,
            {
              backgroundColor: colors.accentSoft,
            },
          ]}
        >
          <IconButton
            colors={colors}
            icon={
              app.isPlaying ? 'pause' : 'play'
            }
            label={
              app.isPlaying
                ? 'Пауза'
                : 'Воспроизвести'
            }
            active
            size={68}
            iconSize={31}
            onPress={app.togglePlay}
          />
        </View>

        <IconButton
          colors={colors}
          icon="play-skip-forward"
          label="Следующий трек"
          size={54}
          iconSize={24}
          onPress={app.playNextTrack}
        />
      </View>
    </ScrollView>
  );
}

/* ============================================================
   Queue and reordering
   ============================================================ */

function QueueList({
  app,
  items,
  onViewableItemsChanged,
}) {
  const colors = app.COLORS;

  return (
    <FlatList
      style={styles.flex}
      data={items}
      keyExtractor={(entry) =>
        `${entry.track.id}_${entry.queueIndex}`
      }
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      maxToRenderPerBatch={8}
      windowSize={7}
      removeClippedSubviews={false}
      viewabilityConfig={VIEWABILITY_CONFIG}
      onViewableItemsChanged={
        onViewableItemsChanged
      }
      contentContainerStyle={{
        paddingBottom: 20,
      }}
      ListHeaderComponent={
        items.length > 1 ? (
          <Text
            style={[
              styles.caption,
              {
                color: colors.textMuted,
                marginBottom: 12,
              },
            ]}
          >
            Удерживайте трек, чтобы изменить порядок.
          </Text>
        ) : null
      }
      ListEmptyComponent={
        <EmptyMessage colors={colors}>
          Очередь пока пуста.
        </EmptyMessage>
      }
      renderItem={({ item: entry, index }) => {
        const track = entry.track;
        const queueIndex = entry.queueIndex;

        const current =
          queueIndex === app.currentIndex;

        const moving =
          queueIndex === app.queueMoveIndex;

        return (
          <Entrance index={index}>
            <View
              style={[
                styles.trackCard,
                {
                  backgroundColor:
                    current || moving
                      ? colors.surfaceAlt
                      : colors.surfaceCard,

                  borderColor: current
                    ? colors.accentSoft
                    : colors.border,
                },
              ]}
            >
              <TouchableOpacity
                style={styles.trackMain}
                activeOpacity={0.76}
                delayLongPress={320}
                onLongPress={() => {
                  if (!current) {
                    app.setQueueMoveIndex(queueIndex);
                  }
                }}
                onPress={() => {
                  app.setQueueMoveIndex(null);

                  app.playFromQueue(
                    queueIndex,
                    app.queue,
                    app.queueSourceLabel,
                    0
                  );
                }}
              >
                <Artwork
                  id={track.id}
                  uri={app.artworkMap[track.id]}
                  colors={colors}
                  size={42}
                  radius={12}
                  onError={app.invalidateArtwork}
                />

                <View style={styles.trackText}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.trackName,
                      {
                        color: current
                          ? colors.accentBright
                          : colors.text,
                      },
                    ]}
                  >
                    {track.title}
                  </Text>

                  <Text
                    numberOfLines={1}
                    style={[
                      styles.caption,
                      {
                        marginTop: 4,
                        color: colors.textMuted,
                      },
                    ]}
                  >
                    {current
                      ? app.isPlaying
                        ? 'Сейчас играет'
                        : 'На паузе'
                      : queueIndex ===
                          app.currentIndex + 1 &&
                        !app.isShuffle
                      ? `Следующий • ${timeLabel(
                          track.durationMs
                        )}`
                      : timeLabel(track.durationMs)}
                  </Text>
                </View>
              </TouchableOpacity>

              {current ? (
                <View style={{ marginRight: 12 }}>
                  <Equalizer
                    color={colors.accent}
                    playing={app.isPlaying}
                  />
                </View>
              ) : moving ? (
                <View style={styles.inline}>
                  <IconButton
                    colors={colors}
                    transparent
                    icon="arrow-up-circle-outline"
                    label="Переместить вверх"
                    size={30}
                    disabled={
                      queueIndex <=
                      app.currentIndex + 1
                    }
                    onPress={() =>
                      app.moveQueueTrack(
                        queueIndex,
                        -1
                      )
                    }
                  />

                  <IconButton
                    colors={colors}
                    transparent
                    icon="arrow-down-circle-outline"
                    label="Переместить вниз"
                    size={30}
                    disabled={
                      queueIndex >=
                      app.queue.length - 1
                    }
                    onPress={() =>
                      app.moveQueueTrack(
                        queueIndex,
                        1
                      )
                    }
                  />

                  <IconButton
                    colors={colors}
                    transparent
                    icon="checkmark-circle"
                    label="Готово"
                    size={30}
                    onPress={() =>
                      app.setQueueMoveIndex(null)
                    }
                  />
                </View>
              ) : (
                <IconButton
                  colors={colors}
                  transparent
                  icon="close-circle-outline"
                  label="Удалить из очереди"
                  size={40}
                  onPress={() =>
                    app.removeTrackFromQueue(
                      queueIndex
                    )
                  }
                />
              )}
            </View>
          </Entrance>
        );
      }}
    />
  );
}

/* ============================================================
   Full-screen player
   ============================================================ */

function FullPlayer({
  app,
  queueItems,
  onViewableItemsChanged,
}) {
  const colors = app.COLORS;

  const sheetOpacity = app.sheetAnim.interpolate({
    inputRange: [
      0,
      app.SCREEN_HEIGHT * 0.8,
      app.SCREEN_HEIGHT,
    ],
    outputRange: [1, 0.85, 0],
    extrapolate: 'clamp',
  });

  const scale = app.sheetAnim.interpolate({
    inputRange: [0, app.SCREEN_HEIGHT],
    outputRange: [1, 0.965],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.playerRoot}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: '#000000',
            opacity: app.sheetAnim.interpolate({
              inputRange: [0, app.SCREEN_HEIGHT],
              outputRange: [0.7, 0],
              extrapolate: 'clamp',
            }),
          },
        ]}
      />

      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: colors.bg,
            opacity: sheetOpacity,

            transform: [
              { translateY: app.sheetAnim },
              { scale },
            ],
          },
        ]}
      >
        <AmbientBackground
          color={colors.accent}
          background={colors.bg}
        />

        <SafeAreaView style={styles.flex}>
          <View style={styles.screen}>
            <View
              {...app.sheetDragPanResponder.panHandlers}
            >
              <View style={styles.playerHeader}>
                <IconButton
                  colors={colors}
                  icon="chevron-down"
                  label="Свернуть плеер"
                  onPress={app.closeFullPlayer}
                />

                <View style={styles.playerSource}>
                  <Text
                    style={[
                      styles.overline,
                      { color: colors.textMuted },
                    ]}
                  >
                    ИСТОЧНИК ОЧЕРЕДИ
                  </Text>

                  <Text
                    numberOfLines={1}
                    style={[
                      styles.sourceTitle,
                      { color: colors.text },
                    ]}
                  >
                    {app.queueSourceLabel}
                  </Text>
                </View>

                <IconButton
                  colors={colors}
                  icon="moon-outline"
                  label="Таймер сна"
                  active={Boolean(app.sleepEndTime)}
                  onPress={() =>
                    app.setSleepModalVisible(true)
                  }
                />
              </View>
            </View>

            <View
              style={[
                styles.modeBar,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  marginBottom: 14,
                },
              ]}
            >
              {[
                {
                  key: 'controls',
                  label: 'Плеер',
                },
                {
                  key: 'queue',
                  label: `Очередь (${queueItems.length})`,
                },
              ].map((item) => {
                const active =
                  app.sheetTab === item.key;

                return (
                  <TouchableOpacity
                    key={item.key}
                    onPress={() =>
                      app.setSheetTab(item.key)
                    }
                    style={[
                      styles.modeButton,
                      {
                        backgroundColor: active
                          ? colors.accent
                          : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.modeLabel,
                        {
                          color: active
                            ? colors.accentText
                            : colors.textMuted,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {app.sheetTab === 'controls' ? (
              <PlayerControls app={app} />
            ) : (
              <QueueList
                app={app}
                items={queueItems}
                onViewableItemsChanged={
                  onViewableItemsChanged
                }
              />
            )}
          </View>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

/* ============================================================
   Application bottom sheets
   ============================================================ */

function AppSheets({ app }) {
  const colors = app.COLORS;

  const track = app.pickerTrack;

  return (
    <>
      <BottomSheet
        visible={app.sleepModalVisible}
        colors={colors}
        title="Таймер сна"
        onClose={() =>
          app.setSleepModalVisible(false)
        }
      >
        <Text
          style={[
            styles.sheetDescription,
            { color: colors.textMuted },
          ]}
        >
          {app.sleepEndTime
            ? `Остановка через ${timeLabel(
                app.sleepRemainingSec * 1000
              )}`
            : 'Автоматически поставить музыку на паузу:'}
        </Text>

        {app.SLEEP_OPTIONS.map((option) => (
          <SheetAction
            key={option.minutes}
            colors={colors}
            title={option.label}
            icon={
              option.minutes === 0 &&
              !app.sleepEndTime
                ? 'checkmark-circle'
                : 'time-outline'
            }
            onPress={() =>
              app.selectSleepTimer(option.minutes)
            }
          />
        ))}
      </BottomSheet>

      <BottomSheet
        visible={app.paletteModalVisible}
        colors={colors}
        title="Цветовая палитра"
        onClose={() =>
          app.setPaletteModalVisible(false)
        }
      >
        {app.PALETTES.map((palette) => (
          <SheetAction
            key={palette.key}
            colors={colors}
            title={palette.name}
            leading={
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: palette.swatch },
                ]}
              />
            }
            icon={
              app.paletteKey === palette.key
                ? 'checkmark-circle'
                : 'ellipse-outline'
            }
            onPress={() =>
              app.changePalette(palette.key)
            }
          />
        ))}
      </BottomSheet>

      <BottomSheet
        visible={Boolean(track)}
        colors={colors}
        title={track?.title || 'Трек'}
        onClose={() => app.setPickerTrack(null)}
      >
        {track ? (
          <>
            <View style={styles.trackSheetHeader}>
              <Artwork
                id={track.id}
                uri={app.artworkMap[track.id]}
                colors={colors}
                size={56}
                radius={16}
                onError={app.invalidateArtwork}
              />

              <View style={styles.flex}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.trackName,
                    { color: colors.text },
                  ]}
                >
                  {track.title}
                </Text>

                <Text
                  style={[
                    styles.caption,
                    {
                      color: colors.textMuted,
                      marginTop: 5,
                    },
                  ]}
                >
                  {timeLabel(track.durationMs)}
                </Text>
              </View>
            </View>

            <Text
              style={[
                styles.sheetDescription,
                { color: colors.textMuted },
              ]}
            >
              Очередь воспроизведения
            </Text>

            <SheetAction
              colors={colors}
              title="Поставить следующим"
              icon="return-down-forward-outline"
              onPress={() => {
                app.playTrackNextInQueue(track);
                app.setPickerTrack(null);
              }}
            />

            <SheetAction
              colors={colors}
              title="Добавить в конец очереди"
              icon="add-outline"
              onPress={() => {
                app.addTrackToQueueEnd(track);
                app.setPickerTrack(null);
              }}
            />

            <Text
              style={[
                styles.sheetDescription,
                {
                  color: colors.textMuted,
                  marginTop: 20,
                },
              ]}
            >
              Добавить в плейлист
            </Text>

            {app.playlists.map((playlist) => {
              const inside =
                playlist.trackIds.includes(track.id);

              return (
                <SheetAction
                  key={playlist.id}
                  colors={colors}
                  title={playlist.name}
                  icon={
                    inside
                      ? 'checkmark-circle'
                      : 'add-circle-outline'
                  }
                  onPress={() =>
                    app.toggleTrackInPlaylist(
                      playlist.id,
                      track.id
                    )
                  }
                />
              );
            })}

            <Button
              colors={colors}
              title="Готово"
              primary
              style={{ marginTop: 18 }}
              onPress={() =>
                app.setPickerTrack(null)
              }
            />
          </>
        ) : null}
      </BottomSheet>
    </>
  );
}

/* ============================================================
   Bottom navigation
   ============================================================ */

function Navigation({ app }) {
  const colors = app.COLORS;

  const tabs = [
    {
      key: 'home',
      icon: 'flash-outline',
      activeIcon: 'flash',
      title: 'Главная',
    },
    {
      key: 'library',
      icon: 'list-outline',
      activeIcon: 'list',
      title: 'Треки',
    },
    {
      key: 'playlists',
      icon: 'albums-outline',
      activeIcon: 'albums',
      title: 'Плейлисты',
    },
  ];

  return (
    <View
      style={[
        styles.navigation,
        {
          backgroundColor: colors.tabBg,
          borderTopColor: colors.border,
        },
      ]}
    >
      {tabs.map((item) => {
        const active = app.tab === item.key;

        return (
          <TouchableOpacity
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.title}
            accessibilityState={{ selected: active }}
            activeOpacity={0.74}
            style={styles.navItem}
            onPress={() => {
              Keyboard.dismiss();

              if (
                item.key === 'playlists' &&
                active
              ) {
                app.setActivePlaylistId(null);
              }

              app.changeTab(item.key);
            }}
          >
            <View
              style={[
                styles.navIcon,
                {
                  backgroundColor: active
                    ? colors.accentSoft
                    : 'transparent',
                },
              ]}
            >
              <Ionicons
                name={
                  active
                    ? item.activeIcon
                    : item.icon
                }
                size={22}
                color={
                  active
                    ? colors.accent
                    : colors.textDim
                }
              />
            </View>

            <Text
              style={[
                styles.navLabel,
                {
                  color: active
                    ? colors.accent
                    : colors.textMuted,
                },
              ]}
            >
              {item.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/* ============================================================
   Root application view
   ============================================================ */

export default function CloudBeatView({ app }) {
  const colors = app.COLORS;

  const tracksById = useMemo(
    () =>
      new Map(
        app.tracks.map((track) => [
          String(track.id),
          track,
        ])
      ),
    [app.tracks]
  );

  const trackIndices = useMemo(
    () =>
      new Map(
        app.tracks.map((track, index) => [
          track.id,
          index,
        ])
      ),
    [app.tracks]
  );

  const recentTracks = useMemo(() => {
    return app.recentTrackIds
      .map((id) => tracksById.get(String(id)))
      .filter(Boolean)
      .slice(0, 6);
  }, [app.recentTrackIds, tracksById]);

  const filteredTracks = useMemo(
    () => filterTracks(app.tracks, app.searchQuery),
    [app.tracks, app.searchQuery]
  );

  const queueItems = useMemo(() => {
    const startIndex = Math.max(
      0,
      app.currentIndex
    );

    return app.queue
      .slice(startIndex)
      .map((track, index) => ({
        track,
        queueIndex: startIndex + index,
      }));
  }, [app.queue, app.currentIndex]);

  const loader = useArtworkLoader(
    app.fetchTrackArtwork
  );

  useEffect(() => {
    if (app.currentTrack) {
      loader.request(app.currentTrack);
    }
  }, [app.currentTrack, loader.request]);

  useEffect(() => {
    for (const playlist of app.playlists.slice(0, 6)) {
      const firstId = playlist.trackIds[0];

      if (firstId !== undefined) {
        const track = tracksById.get(String(firstId));

        if (track) {
          loader.request(track);
        }
      }
    }
  }, [app.playlists, tracksById, loader.request]);

  return (
    <View
      style={[
        styles.flex,
        { backgroundColor: colors.bg },
      ]}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={colors.bg}
      />

      <AmbientBackground
        color={colors.accent}
        background={colors.bg}
      />

      <SafeAreaView style={styles.flex}>
        <View style={styles.flex}>
          {app.tab === 'home' ? (
            <HomeScreen
              app={app}
              recentTracks={recentTracks}
              queueItems={queueItems}
              requestArtwork={loader.request}
            />
          ) : null}

          {app.tab === 'library' ? (
            <LibraryScreen
              app={app}
              filteredTracks={filteredTracks}
              trackIndices={trackIndices}
              onViewableItemsChanged={
                loader.onViewableItemsChanged
              }
            />
          ) : null}

          {app.tab === 'playlists' ? (
            <PlaylistsScreen
              app={app}
              tracksById={tracksById}
              onViewableItemsChanged={
                loader.onViewableItemsChanged
              }
            />
          ) : null}
        </View>

        <MiniPlayer app={app} />

        <Navigation app={app} />
      </SafeAreaView>

      {app.fullPlayerVisible ? (
        <FullPlayer
          app={app}
          queueItems={queueItems}
          onViewableItemsChanged={
            loader.onViewableItemsChanged
          }
        />
      ) : null}

      <AppSheets app={app} />
    </View>
  );
}

/* ============================================================
   Styles
   ============================================================ */

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  spread: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  screen: {
    flex: 1,
    paddingHorizontal: 17,
    paddingTop: 12,
  },

  screenContent: {
    paddingHorizontal: 17,
    paddingTop: 12,
    paddingBottom: 26,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 17,
  },

  heading: {
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.65,
  },

  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 21,
    marginBottom: 12,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },

  sectionLink: {
    fontSize: 13,
    fontWeight: '600',
  },

  button: {
    minHeight: 42,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },

  buttonText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },

  caption: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },

  /* Home */

  hero: {
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 3,
  },

  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: '70%',
  },

  sourceText: {
    fontSize: 12,
    fontWeight: '600',
  },

  heroPlayback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 19,
  },

  heroTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  heroTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginVertical: 3,
  },

  heroMeta: {
    fontSize: 12,
    fontWeight: '600',
  },

  queueLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 14,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  /* Mode selector */

  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 17,
    padding: 4,
    gap: 3,
  },

  modeButton: {
    flex: 1,
    minHeight: 36,
    borderRadius: 13,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  modeLabel: {
    fontSize: 13,
    fontWeight: '700',
  },

  /* Search */

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 51,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 17,
    paddingHorizontal: 15,
    marginBottom: 13,
  },

  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 11,
  },

  /* Track rows */

  trackCard: {
    minHeight: ROW_HEIGHT - 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
    paddingRight: 6,
    overflow: 'hidden',
  },

  trackMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingLeft: 12,
    paddingRight: 4,
  },

  trackText: {
    flex: 1,
    minWidth: 0,
  },

  trackName: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.16,
    lineHeight: 20,
  },

  trackSubtitleRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  equalizer: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },

  /* Playlists */

  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 9,
    paddingRight: 10,
    minHeight: 70,
  },

  playlistTile: {
    height: 46,
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },

  playlistBack: {
    position: 'absolute',
    width: 40,
    height: 40,
    top: 0,
    right: 0,
    borderRadius: 12,
    transform: [{ rotate: '11deg' }],
  },

  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 15,
  },

  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 15,
    paddingHorizontal: 14,
    minHeight: 47,
    fontSize: 14,
  },

  /* Selection */

  selectionRing: {
    width: 25,
    height: 25,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
  },

  selectionFill: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  selectionOptions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },

  selectionToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 7,
    marginTop: 4,
    marginBottom: 10,
  },

  selectionCount: {
    fontSize: 14,
    fontWeight: '700',
  },

  /* Empty states */

  empty: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 48,
    gap: 13,
  },

  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    paddingVertical: 8,
  },

  /* Mini-player */

  miniOuter: {
    marginHorizontal: 13,
    marginBottom: 9,
    marginTop: 4,
  },

  miniBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 64,
    borderRadius: 21,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 10,
    overflow: 'hidden',
  },

  miniTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  miniTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.15,
  },

  miniProgress: {
    position: 'absolute',
    height: 2,
    bottom: 0,
    left: 0,
    opacity: 0.8,
  },

  /* Full player */

  playerRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    elevation: 24,
  },

  playerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 13,
  },

  playerSource: {
    flex: 1,
    alignItems: 'center',
  },

  overline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.25,
  },

  sourceTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },

  playerContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 17,
    paddingTop: 8,
    paddingBottom: 20,
  },

  coverContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },

  coverFrame: {
    padding: 5,
    borderRadius: 35,
    borderWidth: StyleSheet.hairlineWidth,
  },

  playerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginTop: 5,
  },

  marquee: {
    overflow: 'hidden',
    minHeight: 32,
    justifyContent: 'center',
  },

  playerTitle: {
    fontSize: 23,
    fontWeight: '800',
    lineHeight: 31,
    letterSpacing: -0.65,
  },

  playerSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },

  slider: {
    width: '100%',
    height: 34,
  },

  seekControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  playbackControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 27,
    paddingBottom: 4,
  },

  mainPlayFrame: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Bottom sheets */

  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },

  bottomSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 21,
    paddingTop: 11,
  },

  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    opacity: 0.6,
    marginBottom: 13,
  },

  sheetHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 13,
  },

  sheetDescription: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
    marginBottom: 8,
  },

  sheetAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 57,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },

  trackSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 21,
  },

  swatch: {
    width: 23,
    height: 23,
    borderRadius: 12,
  },

  /* Navigation */

  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 7,
    paddingBottom: 7,
    minHeight: 63,
  },

  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },

  navIcon: {
    width: 50,
    height: 29,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  navLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
