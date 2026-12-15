import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Platform,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

const CODE_LENGTH = 6;

const STEPS = [
  { parts: [{ text: 'Open the ' }, { text: 'Safety Check', bold: true }, { text: ' app in Microsoft Teams or Slack.' }] },
  { parts: [{ text: 'Select ' }, { text: 'Help', bold: true }, { text: ' > ' }, { text: 'Get Mobile App', bold: true }, { text: '.' }] },
  { parts: [{ text: 'Click ' }, { text: 'Generate Code', bold: true }, { text: '.' }] },
  { parts: [{ text: 'Enter the 6-digit code below.' }] },
];

const LoginScreen = () => {
  const { login } = useAuth();
  const [code, setCode] = useState(Array(CODE_LENGTH).fill(''));
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const inputRefs = useRef([]);

  const updateCode = (index, value) => {
    if (value.length > 1) {
      // Handle paste of full code
      const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
      if (digits.length > 1) {
        const newCode = Array(CODE_LENGTH).fill('');
        digits.split('').forEach((d, i) => {
          newCode[i] = d;
        });
        setCode(newCode);
        setError('');
        const nextIndex = Math.min(digits.length, CODE_LENGTH - 1);
        inputRefs.current[nextIndex]?.focus();
        return;
      }
      value = value.slice(-1);
    }
    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);
    setError('');

    if (value && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (index, e) => {
    if (e.nativeEvent.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleLoginPress = async () => {
    const fullCode = code.join('');
    if (fullCode.length !== CODE_LENGTH) {
      setError('Please enter the complete 6-digit code');
      return;
    }

    Keyboard.dismiss();
    setIsLoading(true);
    setError('');

    try {
      const result = await login(fullCode);

      if (!result.success) {
        setError(result.error || 'Invalid code. Please try again.');
      }
    } catch (err) {
      setError(err?.message || 'Something went wrong');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <Image source={require('../../assets/logo.png')} style={styles.appLogo} />
            <Text style={styles.appTitle}>Safety Check</Text>
          </View>

          <Text style={styles.title}>Connect to Safety Check</Text>

          <View style={styles.stepsList}>
            {STEPS.map((step, i) => (
              <View key={i} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepNumber}>{i + 1}</Text>
                </View>
                <Text style={styles.stepText}>
                  {step.parts.map((part, j) => (
                    <Text key={j} style={part.bold ? styles.stepTextBold : null}>
                      {part.text}
                    </Text>
                  ))}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.formSection}>
            <Text style={styles.codeLabel}>6-DIGIT CODE</Text>
            <View style={styles.codeInputRow}>
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <TextInput
                  key={i}
                  ref={(el) => (inputRefs.current[i] = el)}
                  style={[
                    styles.codeInput,
                    focusedIndex === i && styles.codeInputFocused,
                    error ? styles.codeInputError : null,
                  ]}
                  value={code[i]}
                  onChangeText={(v) => updateCode(i, v)}
                  onKeyPress={(e) => handleKeyPress(i, e)}
                  onFocus={() => setFocusedIndex(i)}
                  onBlur={() => setFocusedIndex(-1)}
                  maxLength={i === 0 ? CODE_LENGTH : 1}
                  keyboardType="number-pad"
                  selectTextOnFocus
                  editable={!isLoading}
                  autoFocus={i === 0}
                />
              ))}
            </View>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[
                styles.connectButton,
                code.join('').length === CODE_LENGTH && styles.connectButtonReady,
                isLoading && styles.connectButtonDisabled,
              ]}
              onPress={handleLoginPress}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.connectButtonText}>
                {isLoading ? 'Connecting...' : 'Connect'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: Platform.OS === 'ios' ? 72 : 48,
    paddingBottom: Platform.OS === 'ios' ? 48 : 36,
    paddingHorizontal: 28,
  },
  content: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  appLogo: {
    width: 72,
    height: 72,
    marginRight: 12,
    resizeMode: 'contain',
  },
  appTitle: {
    fontSize: 36,
    fontWeight: '700',
    color: '#212529',
    letterSpacing: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0B1F3A',
    marginBottom: 28,
    letterSpacing: -0.3,
  },
  stepsList: {
    marginBottom: 36,
    gap: 16,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#D6E4FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    marginTop: 1,
  },
  stepNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A3A6B',
  },
  stepText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    color: '#5A6570',
    paddingTop: 3,
  },
  stepTextBold: {
    fontWeight: '700',
    color: '#3D4650',
  },
  formSection: {
    width: '100%',
  },
  codeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9AA3AD',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  codeInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  codeInput: {
    width: 48,
    height: 52,
    borderWidth: 1.5,
    borderColor: '#D0D5DD',
    borderRadius: 10,
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
    color: '#0B1F3A',
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      android: {
        padding: 0,
      },
    }),
  },
  codeInputFocused: {
    borderColor: '#5B8DEF',
    ...Platform.select({
      ios: {
        shadowColor: '#5B8DEF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.35,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
        borderColor: '#5B8DEF',
      },
    }),
  },
  codeInputError: {
    borderColor: '#DC3545',
  },
  errorText: {
    color: '#DC3545',
    fontSize: 14,
    marginBottom: 12,
    marginTop: -8,
  },
  connectButton: {
    backgroundColor: '#7BA3F0',
    width: '100%',
    paddingVertical: 15,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectButtonReady: {
    backgroundColor: '#2563EB',
  },
  connectButtonDisabled: {
    opacity: 0.6,
  },
  connectButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});

export default LoginScreen;
