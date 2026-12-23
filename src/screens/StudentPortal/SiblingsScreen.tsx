import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { SiblingAccount } from '../../models/auth';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

export function SiblingsScreen({ navigation }: AppScreenProps<'Siblings'>) {
  const { user, switchActiveStudent } = useAuthStore();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'sibling' | 'teacher'>('sibling');

  const isCurrentTeacher = user?.role === 'teacher';
  const currentUserId = user?.user_id?.trim().toLowerCase();

  // Authentic student accounts (siblings and children) from user session
  const allStudentProfiles: SiblingAccount[] = [
    ...(user?.siblings || []),
    ...(user?.children || []),
  ];

  const switchableSiblings = allStudentProfiles.filter(
    (item, index, self) =>
      item.userid &&
      item.userid.trim().toLowerCase() !== currentUserId &&
      item.role !== 'teacher' &&
      self.findIndex((s) => s.userid.trim().toLowerCase() === item.userid.trim().toLowerCase()) === index
  );

  // Authentic teacher accounts from user session
  const allTeacherProfiles: SiblingAccount[] = [
    ...(user?.teacher_profiles || []),
  ];

  const switchableTeachers = allTeacherProfiles.filter(
    (item, index, self) =>
      item.userid &&
      item.userid.trim().toLowerCase() !== currentUserId &&
      self.findIndex((t) => t.userid.trim().toLowerCase() === item.userid.trim().toLowerCase()) === index
  );

  const handleSwitch = async (account: SiblingAccount) => {
    if (account.userid.trim().toLowerCase() === currentUserId) {
      Alert.alert(
        'Active Profile',
        `You are already viewing this ${account.role === 'teacher' ? 'teacher' : 'student'} profile.`
      );
      return;
    }

    try {
      setSwitchingId(account.userid);
      await switchActiveStudent(account);
    } catch (e: any) {
      Alert.alert(
        'Switch Failed',
        e?.message || 'Unable to switch profile at this time.'
      );
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Switch Accounts"
        onBackPress={() => navigation?.goBack()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Section 1: Current Active Account */}
        <View style={styles.sectionHeader}>
          <Ionicons name="person-circle" size={20} color={Colors.primary} />
          <Text style={styles.sectionTitle}>CURRENT ACTIVE ACCOUNT</Text>
        </View>

        <View style={[styles.card, styles.activeCard]}>
          <View style={[styles.avatarWrap, styles.activeAvatarWrap]}>
            <Ionicons
              name="school"
              size={28}
              color={Colors.primary}
            />
          </View>
          <View style={styles.infoWrap}>
            <View style={styles.rowBetween}>
              <Text style={styles.nameText}>{user?.name || user?.user_id || ''}</Text>
              <View style={[styles.activeBadge, isCurrentTeacher && styles.teacherActiveBadge]}>
                <Ionicons name="checkmark-circle" size={12} color={Colors.white} />
                <Text style={styles.activeBadgeText}>
                  {isCurrentTeacher ? 'ACTIVE (TEACHER)' : 'ACTIVE'}
                </Text>
              </View>
            </View>

            {isCurrentTeacher ? (
              <>
                <Text style={styles.subText}>
                  Staff ID: <Text style={styles.boldText}>{user?.employee_id || user?.user_id || 'N/A'}</Text>
                </Text>
                {user?.role_name ? (
                  <Text style={styles.subText}>
                    Role: <Text style={styles.boldText}>{user.role_name}</Text>
                  </Text>
                ) : null}
                {user?.teaching_class_names ? (
                  <Text style={styles.subText}>
                    Assigned: {user.teaching_class_names}
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.subText}>
                  Student ID: <Text style={styles.boldText}>{user?.user_id || 'N/A'}</Text>
                </Text>
                {user?.admission_no || user?.enrollment_no ? (
                  <Text style={styles.subText}>
                    Admission No: {user?.admission_no || user?.enrollment_no}
                  </Text>
                ) : null}
                {user?.class_name ? (
                  <Text style={styles.subText}>
                    Class: {user.class_name}{user.section_name ? ` - ${user.section_name}` : ''}
                  </Text>
                ) : null}
              </>
            )}

            {user?.school_name ? (
              <Text style={styles.schoolText} numberOfLines={1}>
                {user.school_name}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Section 2: Switch Options (Sibling / Teacher) */}
        <View style={[styles.sectionHeader, { marginTop: Spacing.xl }]}>
          <Ionicons name="swap-horizontal" size={20} color={Colors.primary} />
          <Text style={styles.sectionTitle}>SWITCH ACCOUNT & PROFILES</Text>
        </View>

        {/* Switch Option Tabs: Sibling | Teacher */}
        <View style={styles.segmentContainer}>
          <TouchableOpacity
            style={[styles.segmentBtn, activeTab === 'sibling' && styles.segmentBtnActive]}
            onPress={() => setActiveTab('sibling')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="people"
              size={16}
              color={activeTab === 'sibling' ? Colors.white : Colors.textSecondary}
            />
            <Text style={[styles.segmentText, activeTab === 'sibling' && styles.segmentTextActive]}>
              Siblings {switchableSiblings.length > 0 ? `(${switchableSiblings.length})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segmentBtn, activeTab === 'teacher' && styles.segmentBtnActive]}
            onPress={() => setActiveTab('teacher')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="school"
              size={16}
              color={activeTab === 'teacher' ? Colors.white : Colors.textSecondary}
            />
            <Text style={[styles.segmentText, activeTab === 'teacher' && styles.segmentTextActive]}>
              Teacher {switchableTeachers.length > 0 ? `(${switchableTeachers.length})` : ''}
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'sibling' ? (
          /* SIBLINGS LIST */
          switchableSiblings.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={40} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>No Other Siblings Found</Text>
              <Text style={styles.emptySub}>
                There are no other sibling accounts linked to this account in school records.
              </Text>
            </View>
          ) : (
            switchableSiblings.map((sibling, idx) => {
              const isSwitching = switchingId === sibling.userid;
              const classDisplay = sibling.class_name
                ? `${sibling.class_name}${sibling.section_name ? ' - ' + sibling.section_name : ''}`
                : null;

              return (
                <View key={`sibling_${sibling.userid}_${idx}`} style={styles.card}>
                  <View style={styles.avatarWrap}>
                    <Ionicons name="person" size={24} color={Colors.textSecondary} />
                  </View>
                  <View style={styles.infoWrap}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.nameText}>{sibling.Fname || sibling.userid}</Text>
                    </View>
                    <Text style={styles.subText}>
                      Student ID: <Text style={styles.boldText}>{sibling.userid}</Text>
                    </Text>
                    {sibling.admission_no && sibling.admission_no !== sibling.userid ? (
                      <Text style={styles.subText}>Admission No: {sibling.admission_no}</Text>
                    ) : null}
                    {classDisplay ? (
                      <Text style={styles.subText}>Class: {classDisplay}</Text>
                    ) : null}
                    {sibling.school_name ? (
                      <Text style={styles.schoolText} numberOfLines={1}>
                        {sibling.school_name}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      style={styles.switchButton}
                      disabled={isSwitching}
                      onPress={() => handleSwitch(sibling)}
                      activeOpacity={0.8}
                    >
                      {isSwitching ? (
                        <ActivityIndicator size="small" color={Colors.white} />
                      ) : (
                        <>
                          <Ionicons name="swap-horizontal" size={16} color={Colors.white} />
                          <Text style={styles.switchButtonText}>Switch to this Student</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )
        ) : (
          /* TEACHER PROFILES LIST */
          switchableTeachers.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="school-outline" size={40} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>No Teacher Profile Found</Text>
              <Text style={styles.emptySub}>
                No linked teacher or staff accounts were found.
              </Text>
            </View>
          ) : (
            switchableTeachers.map((teacher, idx) => {
              const isSwitching = switchingId === teacher.userid;

              return (
                <View key={`teacher_${teacher.userid}_${idx}`} style={styles.card}>
                  <View style={[styles.avatarWrap, styles.teacherAvatarWrap]}>
                    <Ionicons name="school" size={24} color={Colors.primary} />
                  </View>
                  <View style={styles.infoWrap}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.nameText}>{teacher.Fname || teacher.userid}</Text>
                      <View style={styles.teacherBadge}>
                        <Text style={styles.teacherBadgeText}>TEACHER</Text>
                      </View>
                    </View>
                    <Text style={styles.subText}>
                      Staff ID: <Text style={styles.boldText}>{teacher.employee_id || teacher.userid}</Text>
                    </Text>
                    {teacher.role_name ? (
                      <Text style={styles.subText}>
                        Role: <Text style={styles.boldText}>{teacher.role_name}</Text>
                      </Text>
                    ) : null}
                    {teacher.teaching_class_names ? (
                      <Text style={styles.subText}>
                        Assigned: {teacher.teaching_class_names}
                      </Text>
                    ) : null}
                    {teacher.school_name ? (
                      <Text style={styles.schoolText} numberOfLines={1}>
                        {teacher.school_name}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      style={[styles.switchButton, styles.teacherSwitchButton]}
                      disabled={isSwitching}
                      onPress={() => handleSwitch(teacher)}
                      activeOpacity={0.8}
                    >
                      {isSwitching ? (
                        <ActivityIndicator size="small" color={Colors.white} />
                      ) : (
                        <>
                          <Ionicons name="swap-horizontal" size={16} color={Colors.white} />
                          <Text style={styles.switchButtonText}>Switch to Teacher Profile</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.caption,
    fontFamily: Fonts.bold,
    color: Colors.textSecondary,
    letterSpacing: 0.8,
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: '#E3E8F0',
    borderRadius: Radius.lg,
    padding: 4,
    marginBottom: Spacing.md,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  segmentBtnActive: {
    backgroundColor: Colors.primary,
  },
  segmentText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.medium,
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  activeCard: {
    borderColor: Colors.primary,
    backgroundColor: '#F4F7FE',
    borderWidth: 1.5,
  },
  avatarWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F0F3F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  activeAvatarWrap: {
    backgroundColor: '#EEF2FF',
  },
  teacherAvatarWrap: {
    backgroundColor: '#F0F4FF',
  },
  infoWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  nameText: {
    ...Typography.bodyLarge,
    fontFamily: Fonts.bold,
    color: Colors.textPrimary,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  teacherActiveBadge: {
    backgroundColor: '#4338CA',
  },
  activeBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    color: Colors.white,
    letterSpacing: 0.5,
  },
  teacherBadge: {
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  teacherBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  subText: {
    ...Typography.bodySmall,
    fontFamily: Fonts.regular,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  boldText: {
    fontFamily: Fonts.semiBold,
    color: Colors.textPrimary,
  },
  schoolText: {
    ...Typography.caption,
    fontFamily: Fonts.medium,
    color: Colors.primary,
    marginTop: 4,
  },
  switchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: Radius.md,
    marginTop: Spacing.sm,
    alignSelf: 'flex-start',
  },
  teacherSwitchButton: {
    backgroundColor: '#3156C5',
  },
  switchButtonText: {
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.xs,
  },
  emptyTitle: {
    ...Typography.bodyLarge,
    fontFamily: Fonts.bold,
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  emptySub: {
    ...Typography.bodySmall,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: Spacing.xs,
    lineHeight: 18,
  },
});
