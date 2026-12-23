import React from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import { logout } from '../../api/auth';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { TeacherScreenProps, TeacherStackParamList } from '../../navigation/types';

type Props = TeacherScreenProps<'TeacherDashboard'>;


import { getTransportAccess, parseAccessModules, hasModuleAccess } from '../../utils/modulePermissions';
import { InstitutionMark } from '../../components/InstitutionMark';

interface TeacherModuleCard {
  id: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bgColor: string;
  screen: keyof TeacherStackParamList;
  keywords: string[];
  busHistory?: boolean;
}

const teacherModules: TeacherModuleCard[] = [
  { id: 'attendance', title: 'Daily Attendance', subtitle: 'Mark/manage', icon: 'calendar-outline', color: Colors.attendance, bgColor: Colors.attendanceLight, screen: 'AttendanceHome', keywords: ['Attendance'] },
  { id: 'students', title: 'Students Roster', subtitle: 'Enrolled students', icon: 'people-outline', color: '#0284C7', bgColor: '#E0F2FE', screen: 'Students', keywords: ['Student', 'Students'] },
  { id: 'homeWork', title: 'Home Work', subtitle: 'Create/manage', icon: 'book-outline', color: '#8B5CF6', bgColor: '#F5F3FF', screen: 'TeacherHomework', keywords: ['Home Work', 'Homework'] },
  { id: 'examination', title: 'CBSE Exams', subtitle: 'Schedule & papers', icon: 'document-text-outline', color: Colors.marks, bgColor: Colors.marksLight, screen: 'Examinations', keywords: ['Examination', 'Exams'] },
  { id: 'marks', title: 'Enter Marks', subtitle: 'Subject evaluations', icon: 'stats-chart-outline', color: '#EA580C', bgColor: '#FFF7ED', screen: 'Examinations', keywords: ['Examination', 'Marks', 'Exams'] },
  { id: 'timeTable', title: 'Teaching Timetable', subtitle: 'Class periods', icon: 'time-outline', color: Colors.timetable, bgColor: Colors.timetableLight, screen: 'Timetable', keywords: ['Time Table', 'Timetable'] },
  { id: 'leaveManagement', title: 'Staff Leave', subtitle: 'Apply & history', icon: 'calendar-clear-outline', color: Colors.leave, bgColor: Colors.leaveLight, screen: 'ApplyLeave', keywords: ['Leave', 'Staff Leave'] },
  { id: 'communication', title: 'Broadcasts', subtitle: 'Parent announcements', icon: 'chatbubbles-outline', color: Colors.messages, bgColor: Colors.messagesLight, screen: 'Messages', keywords: ['Messages', 'Feed Back', 'Feedback', 'Broadcasts'] },
  { id: 'notice', title: 'Circulars & Notices', subtitle: 'Staff notices', icon: 'document-outline', color: Colors.info, bgColor: Colors.infoLight, screen: 'Notifications', keywords: ['Notice', 'Notices', 'Alerts'] },
  { id: 'feeDetails', title: 'Fee Overview', subtitle: 'Student fee status', icon: 'card-outline', color: Colors.fees, bgColor: Colors.feesLight, screen: 'Fees', keywords: ['Fee Management', 'Fee Details', 'Fee'] },
  { id: 'busTracking', title: 'Bus Tracking', subtitle: 'School buses and locations', icon: 'bus-outline', color: Colors.transport, bgColor: Colors.transportLight, screen: 'BusMap', keywords: ['Transport', 'Bus Tracking', 'Track Bus', 'All Buses', 'Live Tracking'] },
  { id: 'busHistory', title: 'Bus History', subtitle: 'Past trip history', icon: 'time-outline', color: Colors.transport, bgColor: Colors.transportLight, screen: 'BusMap', keywords: ['Bus History'], busHistory: true },
  { id: 'profile', title: 'My Account', subtitle: 'Profile and account details', icon: 'person-outline', color: Colors.primary, bgColor: Colors.primaryUltraLight, screen: 'Profile', keywords: ['My Account'] },
];

export function TeacherDashboardScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const cardWidth = (width - Spacing.base * 2 - Spacing.md) / 2;
  const { user, clearSession, refreshUserAccess } = useAuthStore();
  const [refreshing, setRefreshing] = React.useState(false);

  useFocusEffect(React.useCallback(() => {
    refreshUserAccess().catch(() => {});
  }, [refreshUserAccess]));

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshUserAccess(true);
    } finally {
      setRefreshing(false);
    }
  };

  const staffInitials = user?.name
    ? user.name
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'ST';

  const handleLogout = async () => {
    await logout();
    clearSession();
  };

  const parsedAccess = React.useMemo(() => parseAccessModules(user?.access_modules), [user?.access_modules]);
  const visibleModules = React.useMemo(() => {
    const transport = getTransportAccess(user?.access_modules, user?.school_name);
    // Dashboard.initialize in the APK always exposes these cards for teacher module 6.
    const teacherDefaults = user?.module_id === 6 ? ['homeWork', 'notice', 'leaveManagement', 'profile'] : ['profile'];
    return teacherModules.filter(mod => mod.screen === 'BusMap'
      ? (mod.busHistory ? transport.history : transport.live)
      : teacherDefaults.includes(mod.id) || hasModuleAccess(parsedAccess, mod.keywords));
  }, [parsedAccess, user?.access_modules, user?.school_name, user?.module_id]);

  const institutionName =
    user?.school_name ||
    (user as any)?.campus_name ||
    (user as any)?.college_name ||
    'UniCampus';

  const teacherRole = user?.role_name || 'Teacher';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.headerLeft}
          onPress={() => navigation.navigate('Profile')}
          activeOpacity={0.7}
        >
          <InstitutionMark uri={user?.institution_logo} size={44} />
          <View style={styles.headerInfo}>
            <Text style={styles.institutionName} numberOfLines={1}>
              {institutionName}
            </Text>
            <Text style={styles.headerMetaText} numberOfLines={1}>
              {teacherRole} portal
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Sign out">
          <Ionicons name="log-out-outline" size={22} color={Colors.textSecondary} />
          <Text style={styles.headerMetaText}>Sign out</Text>
        </TouchableOpacity>
      </View>

      {/* Teacher Modules Grid */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        <View style={styles.identityCard}>
          <Text style={styles.identityEyebrow}>STAFF SPACE</Text>
          <Text style={styles.greeting} numberOfLines={2}>{user?.name || 'Staff member'}</Text>
          <Text style={styles.greetingMeta} numberOfLines={1}>{teacherRole}</Text>
        </View>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Your modules</Text>
        </View>

        <View style={styles.grid}>
          {visibleModules.map((mod) => (
            <TouchableOpacity
              key={mod.id}
              style={[styles.moduleCard, { width: cardWidth }]}
              onPress={() => (mod.busHistory ? navigation.navigate('BusMap', { mode: 'history' }) : navigation.navigate(mod.screen as any))}
              activeOpacity={0.82}
            >
              <View style={[styles.moduleIconContainer, { backgroundColor: mod.bgColor }]}>
                <Ionicons name={mod.icon} size={22} color={mod.color} />
              </View>
              <Text style={styles.moduleTitle} numberOfLines={2}>
                {mod.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    marginRight: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  logoMark: {
    flexShrink: 0,
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.bold,
    fontSize: Typography.size.base,
    color: Colors.primary,
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  institutionName: {
    fontFamily: Fonts.bold,
    fontSize: 15,
    color: Colors.textPrimary,
    letterSpacing: 0.2,
  },
  userName: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.textPrimary,
    marginTop: 1,
  },
  headerMetaText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  logoutButton: {
    minWidth: 56,
    minHeight: 48,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
  },
  quickActionSection: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
  },
  quickAttendanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    padding: Spacing.base,
    ...Shadow.md,
  },
  quickAttendanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  quickAttendanceIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAttendanceTitle: {
    ...Typography.titleSmall,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  quickAttendanceSubtitle: {
    ...Typography.caption,
    fontFamily: Fonts.regular,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  greeting: {
    fontFamily: Fonts.bold,
    fontSize: 22,
    color: Colors.white,
    marginTop: 8,
  },
  greetingMeta: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: '#E4EBFF',
    marginTop: 8,
  },
  identityCard: {
    backgroundColor: Colors.primaryDark,
    borderRadius: Radius.lg,
    padding: Spacing.base,
    marginBottom: Spacing.xl,
  },
  identityEyebrow: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: '#AEC5FF',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.titleSmall,
    fontFamily: Fonts.bold,
    color: Colors.textPrimary,
  },
  sectionBadge: {
    ...Typography.caption,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  moduleCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    padding: Spacing.md,
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  moduleIconContainer: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleTitle: {
    ...Typography.labelMedium,
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.textPrimary,
    flex: 1,
  },
  moduleSubtitle: {
    ...Typography.caption,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    marginTop: 2,
  },
});
