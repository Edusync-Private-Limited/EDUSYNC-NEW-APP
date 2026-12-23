import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Alert,
  ActivityIndicator,
  Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useAuthStore } from '../../state/authStore';
import { logout } from '../../api/auth';
import { fetchUserProfile, uploadUserProfilePhoto, UserProfileDetails } from '../../api/profile';
import appConfig from '../../../app.json';
import { ModuleHeader } from '../../components/ModuleHeader';
import { InstitutionMark } from '../../components/InstitutionMark';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';

export function ProfileScreen({ navigation }: any = {}) {
  const { user, updateUser, clearSession } = useAuthStore();
  
  const [profileData, setProfileData] = useState<UserProfileDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [customPhotoUri, setCustomPhotoUri] = useState<string | null>(null);

  const [pushNotifs, setPushNotifs] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(true);

  useEffect(() => {
    async function loadProfile() {
      if (user) {
        try {
          setLoading(true);
          setProfileData(null);
          const data = await fetchUserProfile(
            user.user_id,
            user.school_id,
            user.academic_year_id ?? '0'
          );
          setProfileData(data.profile);
        } catch (e) {
          console.error("Failed to load profile", e);
        } finally {
          setLoading(false);
        }
      } else {
        setProfileData(null);
        setLoading(false);
      }
    }
    loadProfile();
  }, [user?.user_id, user?.school_id]);

  const handlePickProfilePicture = async () => {
    if (!user) return;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        setUploading(true);

        const uploadRes = await uploadUserProfilePhoto({
          userId: user.user_id,
          partnerId: user.school_id,
          academicYearId: user.academic_year_id,
          file: {
            uri: asset.uri,
            name: asset.name || 'profile.jpg',
            type: asset.mimeType || 'image/jpeg',
          },
        });

        const newUri = uploadRes.photoUrl || asset.uri;
        setCustomPhotoUri(newUri);
        updateUser({ profile_photo: newUri });
        setProfileData((prev) => (prev ? { ...prev, PhotoPath: newUri } : prev));
        
        Alert.alert('Success', 'Profile picture updated successfully.');
      }
    } catch (err: any) {
      console.error('Failed to pick or upload profile picture:', err);
      Alert.alert('Upload Failed', 'Could not upload profile picture. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of Edusync?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          clearSession();
        },
      },
    ]);
  };

  const displayName = profileData?.Name || user?.name || 'User';
  const initial = displayName.charAt(0).toUpperCase();
  const isTeacher = user?.role === 'teacher';
  
  // Clean up URL if there are duplicate slashes from API
  const photoUrl =
    customPhotoUri ||
    profileData?.PhotoPath?.replace('//images//', '/images/') ||
    user?.profile_photo?.replace('//images//', '/images/');

  const classStr = profileData?.ClassName || user?.class_name || '';
  const sectionStr = profileData?.SectionName || user?.section_name || '';
  
  let designation = 'Student';
  if (isTeacher) {
    designation = profileData?.RoleName || user?.role_name || 'Staff Member';
  } else if (classStr) {
    designation = `Class ${classStr}${sectionStr ? ` - ${sectionStr}` : ''}`;
  }

  const admNo = profileData?.EnrollNo || profileData?.AdmissionNo || user?.admission_no || user?.enrollment_no || user?.user_id;
  const empId = profileData?.EmployeeId || user?.employee_id || user?.user_id;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="My Profile"
        showBack={Boolean(navigation?.canGoBack && navigation.canGoBack())}
        onBackPress={() => navigation?.goBack()}
      />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header Profile Hero */}
        <View style={styles.heroSection}>
          <TouchableOpacity
            style={styles.avatarContainer}
            onPress={handlePickProfilePicture}
            activeOpacity={0.8}
            disabled={uploading}
            accessibilityLabel="Manage profile picture"
            accessibilityRole="button"
          >
            {uploading ? (
              <View style={[styles.avatarLarge, styles.avatarLoadingOverlay]}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : photoUrl ? (
              <Image source={{ uri: photoUrl }} style={styles.avatarLargeImage} />
            ) : (
              <View style={styles.avatarLarge}>
                <Text style={styles.avatarLargeText}>{initial}</Text>
              </View>
            )}
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={13} color="#FFFFFF" />
            </View>
          </TouchableOpacity>

          <Text style={styles.heroName}>{displayName}</Text>
          {user?.school_name ? (
            <View style={styles.institutionRow}>
              <InstitutionMark uri={user.institution_logo} size={28} />
              <Text style={styles.institutionRowText} numberOfLines={2}>{user.school_name}</Text>
            </View>
          ) : null}

          
          {loading ? (
             <ActivityIndicator style={{ marginTop: Spacing.sm }} color={Colors.primary} />
          ) : (
            <>
              <Text style={styles.heroSub}>{designation}</Text>
              <View style={styles.admTag}>
                <Text style={styles.admTagText}>
                  {isTeacher ? `Employee ID: ${empId}` : `Admission No: ${admNo}`}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Contact & Professional Details */}
        {!loading && (
          <View style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <Ionicons name={isTeacher ? "briefcase-outline" : "school-outline"} size={18} color="#0284C7" />
              <Text style={styles.cardHeaderTitle}>{isTeacher ? 'Employee Information' : 'Student Information'}</Text>
            </View>

            {profileData?.MobileNo && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Mobile</Text>
                <Text style={styles.infoValue}>{profileData.MobileNo}</Text>
              </View>
            )}

            {(profileData?.AcademicYear || user?.academic_year_id) && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Academic Year</Text>
                <Text style={styles.infoValue}>{profileData?.AcademicYear || user?.academic_year_id}</Text>
              </View>
            )}

            {(profileData?.SchoolName || user?.school_name) && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>School Name</Text>
                <Text style={styles.infoValue}>{profileData?.SchoolName || user?.school_name}</Text>
              </View>
            )}
          </View>
        )}

        {/* App Preferences */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="settings-outline" size={18} color="#8B5CF6" />
            <Text style={styles.cardHeaderTitle}>App Preferences</Text>
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelCol}>
              <Text style={styles.switchLabel}>Push Notifications</Text>
              <Text style={styles.switchSub}>Exam alerts, circulars, and messages</Text>
            </View>
            <Switch
              value={pushNotifs}
              onValueChange={setPushNotifs}
              trackColor={{ true: Colors.primary, false: '#CBD5E1' }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchLabelCol}>
              <Text style={styles.switchLabel}>SMS Alerts</Text>
              <Text style={styles.switchSub}>Urgent school security announcements</Text>
            </View>
            <Switch
              value={smsAlerts}
              onValueChange={setSmsAlerts}
              trackColor={{ true: Colors.primary, false: '#CBD5E1' }}
            />
          </View>
        </View>

        {/* Support & Legal */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="help-buoy-outline" size={18} color="#F59E0B" />
            <Text style={styles.cardHeaderTitle}>Support & About</Text>
          </View>

          <TouchableOpacity style={styles.menuRow} onPress={() => Alert.alert('Help & Support', 'Reach out to IT admin at support@edusync.in')}>
            <Text style={styles.menuText}>Help & Support</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuRow} accessibilityRole="button" onPress={() => navigation.navigate('ChangePassword')}>
            <Text style={styles.menuText}>Change Password</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.menuRow}>
            <Text style={styles.menuText}>App Version</Text>
            <Text style={styles.versionText}>v{appConfig.expo.version}</Text>
          </View>
        </View>

        {/* Sign Out Button */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>Sign Out of Account</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  institutionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
    maxWidth: '90%',
  },
  institutionRowText: {
    color: Colors.textSecondary,
    fontSize: 12,
    flexShrink: 1,
    fontFamily: Fonts.regular,
  },
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: Spacing.xxl },
  heroSection: {
    backgroundColor: Colors.surface,
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: Spacing.sm,
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#BFDBFE',
  },
  avatarLargeImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.border,
    borderWidth: 2,
    borderColor: '#BFDBFE',
  },
  avatarLoadingOverlay: {
    backgroundColor: '#F0F3F9',
    borderColor: Colors.primary,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: Colors.primary,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },

  avatarLargeText: { fontSize: 28, fontWeight: '800', color: Colors.primary, fontFamily: Fonts.extraBold },
  heroName: { fontSize: Typography.size.xl, fontWeight: '800', color: Colors.textPrimary, marginBottom: 4, textAlign: 'center', fontFamily: Fonts.extraBold },
  heroSub: { fontSize: Typography.size.sm, color: Colors.textSecondary, marginBottom: Spacing.xs, fontFamily: Fonts.regular },
  admTag: {
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginTop: 4,
  },
  admTagText: { fontSize: Typography.size.xs, fontWeight: '700', color: Colors.primary, fontFamily: Fonts.bold },
  sectionCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: Spacing.base,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingBottom: Spacing.xs,
  },
  cardHeaderTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  infoLabel: {
    fontSize: Typography.size.sm,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  infoValue: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    marginTop: Spacing.sm,
  },
  switchLabelCol: {
    flex: 1,
    paddingRight: Spacing.md,
  },
  switchLabel: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  switchSub: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuText: {
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  versionText: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginHorizontal: Spacing.base,
    marginTop: Spacing.xl,
    marginBottom: Spacing.md,
  },
  logoutText: { fontSize: Typography.size.base, fontWeight: '700', color: Colors.error, fontFamily: Fonts.bold },
});
