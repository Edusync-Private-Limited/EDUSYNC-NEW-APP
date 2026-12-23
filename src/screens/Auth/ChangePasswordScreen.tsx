import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { changeAccountPassword } from '../../api/auth';
import { ModuleHeader } from '../../components/ModuleHeader';
import { useAuthStore } from '../../state/authStore';
import { Colors } from '../../theme';

export function ChangePasswordScreen({ navigation }: { navigation: { goBack(): void } }) {
  const user = useAuthStore(state => state.user);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);

  async function save() {
    if (!user || pending) return;
    if (!current || !next || next !== confirmation) {
      setMessage('Enter your current password and confirm the new password.');
      return;
    }
    setPending(true);
    setMessage('');
    try {
      await changeAccountPassword(user, current, next);
      setCurrent('');
      setNext('');
      setConfirmation('');
      setSuccess(true);
      setMessage('Your password has been updated.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not change your password.');
    } finally {
      setPending(false);
    }
  }

  const inputs = [
    { label: 'Current password', value: current, setter: setCurrent, autoComplete: 'current-password' },
    { label: 'New password', value: next, setter: setNext, autoComplete: 'new-password' },
    { label: 'Confirm new password', value: confirmation, setter: setConfirmation, autoComplete: 'off' },
  ] as const;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ModuleHeader title="Change password" onBackPress={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!success && inputs.map(field => (
          <TextInput key={field.label} style={styles.input} secureTextEntry editable={!pending}
            accessibilityLabel={field.label} placeholder={field.label} placeholderTextColor={Colors.textSecondary}
            autoComplete={field.autoComplete} value={field.value} onChangeText={field.setter} />
        ))}
        {message ? <Text accessibilityLiveRegion="polite" style={success ? styles.body : styles.error}>{message}</Text> : null}
        <Pressable accessibilityRole="button" style={styles.button} disabled={pending} onPress={success ? navigation.goBack : save}>
          {pending ? <ActivityIndicator color="#FFFFFF" accessibilityLabel="Saving password" />
            : <Text style={styles.buttonText}>{success ? 'Done' : 'Save new password'}</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 14 },
  input: { color: Colors.textPrimary, backgroundColor: Colors.surface, fontSize: 16, minHeight: 48, borderWidth: 1, borderColor: '#9AAFC6', borderRadius: 12, paddingHorizontal: 12 },
  body: { color: Colors.textPrimary, fontSize: 16, lineHeight: 23 },
  error: { color: '#991B1B', fontSize: 16, lineHeight: 23 },
  button: { minHeight: 48, backgroundColor: Colors.primaryDark, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
});
