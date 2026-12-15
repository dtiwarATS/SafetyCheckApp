import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Animated,
  Platform,
  Modal,
  Pressable,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { getEffectiveConfig } from '../services/sessionService';
import { formatEmergencyContactNames } from '../services/sosApi';

function getInitials(userData) {
  const name = String(userData?.user_name || userData?.userName || '').trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const email = String(userData?.email || '').trim();
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return 'SC';
}

function getDisplayName(userData) {
  const name = String(userData?.user_name || userData?.userName || '').trim();
  if (name) return name;
  const email = String(userData?.email || '').trim();
  if (email) return email.split('@')[0];
  return 'User';
}

const HomeScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { logout, userData } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 12 });
  const avatarRef = useRef(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const initials = useMemo(() => getInitials(userData), [userData]);
  const displayName = useMemo(() => getDisplayName(userData), [userData]);
  const email = String(userData?.email || '').trim();

  const openMenu = () => {
    if (!avatarRef.current?.measureInWindow) {
      setMenuPos({ top: Math.max(insets.top, 12) + 52, right: 12 });
      setMenuOpen(true);
      return;
    }
    avatarRef.current.measureInWindow((x, y, width, height) => {
      setMenuPos({
        top: y + height + 2,
        right: 12,
      });
      setMenuOpen(true);
    });
  };

  const onLogoutPress = () => {
    setMenuOpen(false);
    Alert.alert('Log out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: () => {
          logout().catch((e) =>
            console.warn('[HomeScreen] logout error:', e?.message),
          );
        },
      },
    ]);
  };

  useEffect(() => {
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );

    pulseAnimation.start();

    return () => {
      pulseAnimation.stop();
    };
  }, [pulseAnim]);

  const onSosPress = () => {
    const clickTime = new Date().toISOString();
    console.log('[HomeScreen] SOS CLICKED at', clickTime);

    // Scale animation on press
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();

    // Pass local emergency contacts so Chat can confirm immediately.
    let contactNames;
    let sentToNamesString;
    try {
      const config = getEffectiveConfig();
      sentToNamesString = formatEmergencyContactNames(config?.adminlist) || undefined;
      contactNames = (Array.isArray(config?.adminlist) ? config.adminlist : [])
        .map((a) => String(a?.user_name || a?.userName || '').trim())
        .filter(Boolean);
      if (contactNames.length === 0) contactNames = undefined;
    } catch (e) {
      console.warn('[HomeScreen] resolve contacts for SosChat:', e?.message);
    }

    console.log('[HomeScreen] Navigating to SosChat with sendingSos: true');
    navigation.navigate('SosChat', {
      viewerRole: 'requester',
      sendingSos: true,
      contactNames,
      sentToNamesString,
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={[styles.content, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image source={require('../../assets/logo.png')} style={styles.appLogo} />
            <Text style={styles.appTitle} numberOfLines={1} adjustsFontSizeToFit>
              Safety Check
            </Text>
          </View>

          <TouchableOpacity
            ref={avatarRef}
            style={styles.avatarButton}
            onPress={openMenu}
            activeOpacity={0.75}
            accessibilityLabel="Account menu"
            accessibilityRole="button"
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.statusDot} />
          </TouchableOpacity>
        </View>

        <Animated.View
          style={[
            styles.buttonContainer,
            {
              transform: [{ scale: pulseAnim }, { scale: scaleAnim }],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.sosButton}
            onPress={onSosPress}
            activeOpacity={0.8}
          >
            <View style={styles.buttonInner}>
              <Text style={styles.sosButtonText}>SOS</Text>
              <Text style={styles.sosButtonSubtext}>I need assistance</Text>
            </View>
          </TouchableOpacity>

          <Animated.View
            style={[
              styles.pulseRing,
              {
                transform: [{ scale: pulseAnim }],
                opacity: pulseAnim.interpolate({
                  inputRange: [1, 1.1],
                  outputRange: [0.3, 0],
                }),
              },
            ]}
          />
        </Animated.View>

        {/* View Active Incidents — hidden for now (content is on Chat tab)
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.activeIncidentsPill}
            onPress={() => navigation.navigate('Chat')}
            activeOpacity={0.85}
          >
            <View style={styles.pillLeftIconWrap}>
              <View style={styles.pillAlertCircle}>
                <Text style={styles.pillAlertMark}>!</Text>
              </View>
            </View>
            <Text style={styles.pillLabel}>View Active Incidents</Text>
            <View style={styles.pillChevronWrap}>
              <Text style={styles.pillChevron}>›</Text>
            </View>
          </TouchableOpacity>
        </View>
        */}
        <View style={styles.footer} />
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable
            style={[
              styles.menuWrap,
              { top: menuPos.top, right: menuPos.right },
            ]}
            onPress={(e) => e?.stopPropagation?.()}
          >
            <View style={styles.menuCaret} />
            <View style={styles.menuCard}>
              <View style={styles.menuUserRow}>
                <View style={styles.menuAvatar}>
                  <Text style={styles.menuAvatarText}>{initials}</Text>
                </View>
                <View style={styles.menuUserInfo}>
                  <Text style={styles.menuUserName} numberOfLines={1}>
                    {displayName}
                  </Text>
                  {email ? (
                    <Text style={styles.menuUserEmail} numberOfLines={1}>
                      {email}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.menuDivider} />

              <TouchableOpacity
                style={styles.logoutRow}
                onPress={onLogoutPress}
                activeOpacity={0.7}
                accessibilityLabel="Log out"
                accessibilityRole="button"
              >
                <View style={styles.logoutIcon} accessibilityElementsHidden>
                  {/* Door open on the right — matches screenshot 1 */}
                  <View style={styles.logoutDoorTop} />
                  <View style={styles.logoutDoorBottom} />
                  <View style={styles.logoutDoorLeft} />
                  <View style={styles.logoutArrowShaft} />
                  <View style={styles.logoutArrowHead} />
                </View>
                <Text style={styles.logoutText}>Log out</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: Platform.OS === 'ios' ? 40 : 30,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginTop: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  appLogo: {
    width: 40,
    height: 40,
    marginRight: 8,
    resizeMode: 'contain',
  },
  appTitle: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: '700',
    color: '#212529',
  },
  avatarButton: {
    width: 40,
    height: 40,
    marginLeft: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#7B61FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statusDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  menuWrap: {
    position: 'absolute',
    right: 12,
    width: 268,
    alignItems: 'flex-end',
  },
  menuCaret: {
    width: 0,
    height: 0,
    marginRight: 22,
    marginBottom: -1,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FFFFFF',
    zIndex: 2,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
      },
    }),
  },
  menuCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingTop: 14,
    paddingBottom: 6,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  menuUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  menuAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E8EEF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  menuAvatarText: {
    color: '#4A5568',
    fontSize: 14,
    fontWeight: '700',
  },
  menuUserInfo: {
    flex: 1,
    minWidth: 0,
  },
  menuUserName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
  },
  menuUserEmail: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
    marginHorizontal: 12,
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  logoutIcon: {
    width: 20,
    height: 18,
    marginRight: 10,
  },
  logoutDoorTop: {
    position: 'absolute',
    left: 1,
    top: 1,
    width: 10,
    height: 2,
    borderTopLeftRadius: 2,
    backgroundColor: '#E53935',
  },
  logoutDoorBottom: {
    position: 'absolute',
    left: 1,
    bottom: 1,
    width: 10,
    height: 2,
    borderBottomLeftRadius: 2,
    backgroundColor: '#E53935',
  },
  logoutDoorLeft: {
    position: 'absolute',
    left: 1,
    top: 1,
    width: 2,
    height: 16,
    borderRadius: 1,
    backgroundColor: '#E53935',
  },
  logoutArrowShaft: {
    position: 'absolute',
    left: 5,
    top: 8,
    width: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#E53935',
  },
  logoutArrowHead: {
    position: 'absolute',
    right: 0,
    top: 4.5,
    width: 0,
    height: 0,
    borderTopWidth: 4.5,
    borderBottomWidth: 4.5,
    borderLeftWidth: 6,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#E53935',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#E53935',
    lineHeight: 18,
  },
  appSubtitle: {
    fontSize: 16,
    color: '#6C757D',
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  buttonContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  sosButton: {
    backgroundColor: '#d9381e',
    width: 200,
    height: 200,
    borderRadius: 100,
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#d9381e',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  buttonInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosButtonText: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: 4,
    textAlign: 'center',
    marginBottom: 4,
  },
  sosButtonSubtext: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    opacity: 0.9,
  },
  pulseRing: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#DC3545',
    zIndex: -1,
  },
  footer: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 4,
  },
  activeIncidentsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    minHeight: 56,
    paddingLeft: 8,
    paddingRight: 8,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#D8DCE3',
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  pillLeftIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E8EEF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pillAlertCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#0B2C5E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillAlertMark: {
    color: '#0B2C5E',
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 16,
    marginTop: -1,
  },
  pillLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#0B2C5E',
  },
  pillChevronWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D0D5DD',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillChevron: {
    color: '#8A9199',
    fontSize: 26,
    fontWeight: '300',
    lineHeight: 28,
    marginTop: -2,
    marginLeft: 1,
  },
  footerText: {
    fontSize: 14,
    color: '#6C757D',
    fontWeight: '500',
    letterSpacing: 1,
  },
});

export default HomeScreen;
