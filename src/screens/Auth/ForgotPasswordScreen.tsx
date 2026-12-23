import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { generateOTP, verifyPasswordResetCode, setPasswordAfterVerification } from '../../api/auth';
import { ModuleHeader } from '../../components/ModuleHeader';
import type { AuthScreenProps } from '../../navigation/types';
import { Colors } from '../../theme';

export function ForgotPasswordScreen({ navigation, route }: AuthScreenProps<'ForgotPassword'>) {
  const { profile, academicYearId } = route.params;
  const [step, setStep] = useState<'send' | 'verify' | 'password' | 'complete'>('send');
  const [requestId, setRequestId] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (pending) return;
    if (step === 'complete') {
      navigation.goBack();
      return;
    }
    if (step === 'verify' && !code.trim()) {
      setError('Enter the one-time code.');
      return;
    }
    if (step === 'password' && (!password || password !== confirmation)) {
      setError('Enter a new password and confirm it.');
      return;
    }

    setError('');
    setPending(true);
    try {
      if (step === 'send') {
        const response = await generateOTP(profile.UserID, profile.Partnerid, profile.PartnerName, academicYearId);
        setRequestId(response.RequestId);
        setStep('verify');
      } else if (step === 'verify') {
        await verifyPasswordResetCode(profile, requestId, code.trim());
        setCode('');
        setStep('password');
      } else {
        await setPasswordAfterVerification(profile, requestId, password);
        setPassword('');
        setConfirmation('');
        setRequestId('');
        setStep('complete');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete password recovery.');
    } finally {
      setPending(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ModuleHeader title="Reset password" onBackPress={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{profile.Name || profile.UserID}</Text>
          <Text style={styles.body}>
            {step === 'send' ? 'Send a code to the mobile number registered with your school.'
              : step === 'verify' ? 'Enter the code sent to your registered mobile number.'
              : step === 'password' ? 'Choose a new password for this account.'
              : 'Password changed. You can now sign in with your new password.'}
          </Text>

          {step === 'verify' && (
            <TextInput style={styles.input} accessibilityLabel="One-time code" placeholder="One-time code"
              placeholderTextColor={Colors.textSecondary} autoComplete="one-time-code" value={code}
              onChangeText={setCode} editable={!pending} onSubmitEditing={submit} />
          )}
          {step === 'password' && (
            <>
              <TextInput style={styles.input} accessibilityLabel="New password" placeholder="New password"
                placeholderTextColor={Colors.textSecondary} autoComplete="new-password" secureTextEntry
                value={password} onChangeText={setPassword} editable={!pending} />
              <TextInput style={styles.input} accessibilityLabel="Confirm password" placeholder="Confirm password"
                placeholderTextColor={Colors.textSecondary} autoComplete="off" secureTextEntry
                value={confirmation} onChangeText={setConfirmation} editable={!pending} onSubmitEditing={submit} />
            </>
          )}
          {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
          <Pressable accessibilityRole="button" style={styles.button} onPress={submit} disabled={pending}>
            {pending ? <ActivityIndicator color="#FFFFFF" accessibilityLabel="Working" />
              : <Text style={styles.buttonText}>{step === 'send' ? 'Send code' : step === 'verify' ? 'Verify code'
                : step === 'password' ? 'Save password' : 'Back to sign in'}</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },
  card: { padding: 20, gap: 14, backgroundColor: Colors.surface, borderRadius: 20, borderWidth: 1, borderColor: Colors.border },
  heading: { color: Colors.textPrimary, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  body: { color: Colors.textSecondary, fontSize: 16, lineHeight: 24 },
  input: { fontSize: 16, minHeight: 48, borderWidth: 1, borderColor: '#9AAFC6', borderRadius: 12, paddingHorizontal: 12, color: Colors.textPrimary },
  button: { minHeight: 48, backgroundColor: Colors.primaryDark, borderRadius: 12, alignItems: 'center', justifyContent: 'center', padding: 10 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  error: { color: '#991B1B', fontSize: 16 },
});
