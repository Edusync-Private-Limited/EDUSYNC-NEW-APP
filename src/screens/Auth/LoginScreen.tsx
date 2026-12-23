import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AuthScreenProps } from '../../navigation/types';
import { fetchUserProfiles, fetchAcademicYear, generateOTP, signInWithPassword, validateOTPAndLogin } from '../../api/auth';
import type { UniCampusProfile } from '../../models/auth';
import { InstitutionMark } from '../../components/InstitutionMark';

type Props = AuthScreenProps<'Login'>;

export function LoginScreen({ navigation }: Props) {
  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [method, setMethod] = useState<'otp' | 'password'>('otp');
  const [step, setStep] = useState<'mobile' | 'profile' | 'otp' | 'password'>('mobile');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<UniCampusProfile[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<UniCampusProfile | null>(null);
  const [academicYearId, setAcademicYearId] = useState('');
  const [requestId, setRequestId] = useState('');

  const { setSession } = useAuthStore();

  const findProfiles = async (signInMethod: 'otp' | 'password') => {
    if (!mobileNumber || mobileNumber.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    try {
      setError(null);
      setIsLoading(true);

      setMethod(signInMethod);
      const foundProfiles = await fetchUserProfiles(mobileNumber);
      setProfiles(foundProfiles);
      if (foundProfiles.length === 0) {
        setError('No users exist with this number.');
        setIsLoading(false);
        return;
      }

      if (foundProfiles.length > 1) {
        setStep('profile');
        setIsLoading(false);
      } else {
        await proceedWithProfile(foundProfiles[0], signInMethod);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to connect. Please try again.');
      setIsLoading(false);
    }
  };

  const handleSelectProfile = async (profile: UniCampusProfile) => {
    try {
      setError(null);
      setIsLoading(true);
      await proceedWithProfile(profile);
    } catch (err: any) {
      setError(err.message || 'Failed to proceed. Please try again.');
      setIsLoading(false);
    }
  };

  const proceedWithProfile = async (profile: UniCampusProfile, signInMethod = method) => {
    setSelectedProfile(profile);

    // Fetch Academic Year
    const acYear = await fetchAcademicYear(profile.Partnerid);
    let acId = '';
    if (acYear) acId = acYear.AcademicYearID;
    setAcademicYearId(acId);
    if (signInMethod === 'password') {
      setStep('password');
      setIsLoading(false);
      return;
    }

    // Generate OTP
    const otpRes = await generateOTP(profile.UserID, profile.Partnerid, profile.PartnerName, acId);
    setRequestId(otpRes.RequestId);
    setStep('otp');
    setIsLoading(false);
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.length < 4) {
      setError('Please enter a valid OTP.');
      return;
    }
    if (!selectedProfile) {
       setError('Session invalid. Please restart login.');
       return;
    }

    try {
      setError(null);
      setIsLoading(true);

      const session = await validateOTPAndLogin({
        userid: selectedProfile.UserID,
        PartnerId: selectedProfile.Partnerid,
        RequestId: requestId,
        OTPPassWord: otp
      }, academicYearId, selectedProfile, profiles);

      setSession(session);
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordLogin = async () => {
    if (!selectedProfile || !password) {
      setError('Enter your account password.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const session = await signInWithPassword(password, academicYearId, selectedProfile, profiles);
      setPassword('');
      setSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password sign-in failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const resetFlow = () => {
    setStep('mobile');
    setOtp('');
    setPassword('');
    setRequestId('');
    setError(null);
    setProfiles([]);
    setSelectedProfile(null);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header / Logo area */}
          <View style={styles.headerSection}>
            <View style={styles.logoContainer}>
              <Image
                source={require('../../../assets/login-logo.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.appName}>Edusync</Text>
            <Text style={styles.appTagline}>Your school day, in one place</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.welcomeTitle}>
              Sign in
            </Text>
            <Text style={styles.welcomeSubtitle}>
              {step === 'mobile' ? 'Enter your mobile number to sign in' :
               step === 'profile' ? 'Select your profile' :
               step === 'password' ? 'Enter the password for ' + selectedProfile?.Name :
               'Verify your mobile number'}
            </Text>

            {/* Error Banner */}
            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={Colors.error} />
                <Text accessibilityLiveRegion="polite" style={styles.errorText}>{error}</Text>
              </View>
            )}

            {step === 'mobile' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Mobile Number</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="call-outline" size={20} color={Colors.textMuted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="Mobile number"
                      autoComplete="tel"
                      placeholder="Enter mobile number"
                      placeholderTextColor={Colors.textMuted}
                      value={mobileNumber}
                      onChangeText={(t) => { setMobileNumber(t); setError(null); }}
                      keyboardType="phone-pad"
                      maxLength={15}
                      returnKeyType="done"
                      editable={!isLoading}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
                  accessibilityRole="button"
                  onPress={() => void findProfiles('otp')}
                  disabled={isLoading}
                  activeOpacity={0.85}
                >
                  {isLoading ? (
                    <ActivityIndicator color={Colors.textInverse} />
                  ) : (
                    <Text style={styles.loginButtonText}>Send one-time code</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={isLoading}
                  onPress={() => void findProfiles('password')}>
                  <Text style={styles.secondaryText}>Sign in with password</Text>
                </TouchableOpacity>
              </>
            )}

            {step === 'profile' && (
              <View>
                 {profiles.map((p, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={styles.profileCard}
                      onPress={() => handleSelectProfile(p)}
                      disabled={isLoading}
                    >
                      <InstitutionMark uri={p.WebSiteHeaderLogo} size={36} />
                      <View style={{flex: 1}}>
                        <Text style={styles.profileName}>{p.Name}</Text>
                        <Text style={styles.profileSchool}>{p.PartnerName}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={Colors.border} />
                    </TouchableOpacity>
                 ))}

                 {isLoading && <ActivityIndicator color={Colors.primary} style={{marginTop: 16}} />}

                <TouchableOpacity
                  style={{ alignSelf: 'center', marginTop: 24 }}
                  onPress={resetFlow}
                  disabled={isLoading}
                >
                  <Text style={{ color: Colors.primary, fontWeight: '600' }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}

            {step === 'password' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Password</Text>
                  <View style={styles.inputWrapper}>
                    <TextInput
                      style={styles.input}
                      value={password}
                      onChangeText={setPassword}
                      accessibilityLabel="Account password"
                      autoCapitalize="none"
                      autoComplete="current-password"
                      secureTextEntry
                      editable={!isLoading}
                      onSubmitEditing={handlePasswordLogin}
                    />
                  </View>
                </View>
                <TouchableOpacity style={styles.loginButton} accessibilityRole="button" onPress={handlePasswordLogin} disabled={isLoading}>
                  {isLoading ? <ActivityIndicator color={Colors.textInverse} /> : <Text style={styles.loginButtonText}>Sign in</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={isLoading || !selectedProfile}
                  onPress={() => {
                    if (!selectedProfile) return;
                    setPassword('');
                    navigation.navigate('ForgotPassword', { profile: selectedProfile, academicYearId });
                  }}>
                  <Text style={styles.secondaryText}>Reset password</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" onPress={resetFlow} disabled={isLoading}>
                  <Text style={styles.secondaryText}>Back to account lookup</Text>
                </TouchableOpacity>
              </>
            )}

            {step === 'otp' && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Enter OTP sent to {mobileNumber}</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="lock-closed-outline" size={20} color={Colors.textMuted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      accessibilityLabel="One-time code"
                      autoComplete="one-time-code"
                      placeholder="Enter code"
                      placeholderTextColor={Colors.textMuted}
                      value={otp}
                      onChangeText={(t) => { setOtp(t); setError(null); }}
                      keyboardType="default"
                      returnKeyType="done"
                      editable={!isLoading}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
                  onPress={handleVerifyOtp}
                  disabled={isLoading}
                  activeOpacity={0.85}
                >
                  {isLoading ? (
                    <ActivityIndicator color={Colors.textInverse} />
                  ) : (
                    <Text style={styles.loginButtonText}>Verify & Login</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ alignSelf: 'center', marginTop: 16 }}
                  onPress={resetFlow}
                  disabled={isLoading}
                >
                  <Text style={{ color: Colors.primary, fontWeight: '600' }}>Change Mobile Number</Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* Footer */}
          <Text style={styles.footer}>
            Powered by Edusync · Edusync School Mobile
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.lg,
    justifyContent: 'center',
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoContainer: {
    marginBottom: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 96,
    height: 72,
  },
  appName: {
    fontFamily: Fonts.bold,
    fontSize: Typography.size.xl,
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  appTagline: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  welcomeTitle: {
    fontFamily: Fonts.bold,
    fontSize: Typography.size.lg,
    color: Colors.textPrimary,
    marginBottom: 2,
    textAlign: 'left',
  },
  welcomeSubtitle: {
    fontSize: 16,
    lineHeight: 24,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
    textAlign: 'left',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.errorLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  errorText: {
    fontFamily: Fonts.regular,
    fontSize: Typography.size.xs,
    color: Colors.error,
    flex: 1,
  },
  inputGroup: {
    marginBottom: Spacing.lg,
  },
  label: {
    fontFamily: Fonts.semiBold,
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  inputIcon: {
    marginRight: Spacing.sm,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 16,
    minHeight: 48,
    color: Colors.textPrimary,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
  },
  loginButton: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    ...Shadow.sm,
  },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  secondaryText: { fontSize: 16, fontWeight: '600', color: Colors.primaryDark, textAlign: 'center' },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    fontFamily: Fonts.bold,
    color: Colors.textInverse,
    fontSize: Typography.size.sm,
    letterSpacing: 0.2,
  },
  quickLoginDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
    gap: Spacing.xs,
  },
  divLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  divText: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  demoLoginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
  },
  studentDemoBtn: {
    backgroundColor: '#E0F2FE',
    borderColor: '#BAE6FD',
    marginBottom: Spacing.sm,
  },
  studentDemoText: {
    fontFamily: Fonts.semiBold,
    fontSize: Typography.size.xs,
    color: '#0369A1',
  },
  teacherDemoBtn: {
    backgroundColor: Colors.primaryUltraLight,
    borderColor: Colors.border,
  },
  demoLoginText: {
    fontFamily: Fonts.semiBold,
    fontSize: Typography.size.xs,
    color: Colors.primary,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  profileName: {
    fontFamily: Fonts.semiBold,
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
  },
  profileSchool: {
    fontFamily: Fonts.regular,
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  footer: {
    fontFamily: Fonts.regular,
    textAlign: 'center',
    fontSize: 11,
    color: Colors.textDisabled,
    marginTop: Spacing.xl,
  },
});
