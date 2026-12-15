import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';

const DOT_SIZE = 6;
const SPACING = 4;
const BOUNCE_HEIGHT = 4;
const CYCLE_MS = 400;
const STAGGER_MS = 150;

const TypingIndicator = ({ color = '#DC3545' }) => {
  const anim1 = useRef(new Animated.Value(0)).current;
  const anim2 = useRef(new Animated.Value(0)).current;
  const anim3 = useRef(new Animated.Value(0)).current;

  const runBounce = (anim, delay) => {
    return Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: CYCLE_MS / 2,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: CYCLE_MS / 2,
            useNativeDriver: true,
          }),
        ])
      ),
    ]);
  };

  useEffect(() => {
    const a = runBounce(anim1, 0);
    const b = runBounce(anim2, STAGGER_MS);
    const c = runBounce(anim3, STAGGER_MS * 2);
    a.start();
    b.start();
    c.start();
    return () => {
      a.stop();
      b.stop();
      c.stop();
    };
  }, [anim1, anim2, anim3]);

  const makeInterpolate = (anim) =>
    anim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, -BOUNCE_HEIGHT],
    });

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.dot,
          { backgroundColor: color, transform: [{ translateY: makeInterpolate(anim1) }] },
        ]}
      />
      <Animated.View
        style={[
          styles.dot,
          { backgroundColor: color, transform: [{ translateY: makeInterpolate(anim2) }] },
        ]}
      />
      <Animated.View
        style={[
          styles.dot,
          { backgroundColor: color, transform: [{ translateY: makeInterpolate(anim3) }] },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
});

export default TypingIndicator;
