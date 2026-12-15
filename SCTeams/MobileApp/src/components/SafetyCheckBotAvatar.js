import React from 'react';
import { Image, StyleSheet } from 'react-native';

/** Shield logo with chat-matching gray background (#F5F5F5). */
const LOGO = require('../assets/safety_check_logo.png');

/**
 * Safety Check chat avatar — logo blends into chat gray (no white box).
 */
export default function SafetyCheckBotAvatar({ size = 40 }) {
  return (
    <Image
      source={LOGO}
      style={[styles.logo, { width: size, height: size }]}
      resizeMode="contain"
      accessibilityLabel="Safety Check"
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    backgroundColor: 'transparent',
  },
});
