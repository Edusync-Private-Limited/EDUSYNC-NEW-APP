import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  RefreshControl,
  Animated,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import { Colors, Spacing, Radius, Shadow, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { logout } from '../../api/auth';
import { getTransportAccess, parseAccessModules, hasModuleAccess } from '../../utils/modulePermissions';
import { InstitutionMark } from '../../components/InstitutionMark';
import {
  checkForModuleUpdates,
  type ModuleUpdateNotification,
} from '../../services/notificationService';

type Props = AppScreenProps<'StudentDashboard'>;

interface ModuleCard {
  id: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bgColor: string;
  screen: string;
  keywords: string[];
}

const studentModules: ModuleCard[] = [
  {
    id: 'attendance',
    title: 'Attendance',
    subtitle: 'Daily logs & leaves',
    icon: 'checkmark-circle-outline',
    color: '#059669',
    bgColor: '#ECFDF5',
    screen: 'StudentAttendance',
    keywords: ['Attendance'],
  },
  {
    id: 'homework',
    title: 'Homework',
    subtitle: 'Tasks & submissions',
    icon: 'book-outline',
    color: '#2563EB',
    bgColor: '#EFF6FF',
    screen: 'StudentHomework',
    keywords: ['Home Work', 'Homework', 'Assignment', 'Task'],
  },
  {
    id: 'notices',
    title: 'Notices',
    subtitle: 'School circulars & files',
    icon: 'megaphone-outline',
    color: '#D97706',
    bgColor: '#FFFBEB',
    screen: 'StudentNotices',
    keywords: ['Alerts', 'Notice', 'Notices', 'Circular', 'Communication'],
  },
  {
    id: 'timeTable',
    title: 'Timetable',
    subtitle: 'Class schedule',
    icon: 'time-outline',
    color: '#2563EB',
    bgColor: '#EFF6FF',
    screen: 'Timetable',
    keywords: ['Time Table', 'Timetable'],
  },
  {
    id: 'examination',
    title: 'Examinations',
    subtitle: 'Marks & report card',
    icon: 'ribbon-outline',
    color: '#EA580C',
    bgColor: '#FFF7ED',
    screen: 'StudentMarks',
    keywords: ['Examination', 'Exams', 'Marks', 'CCE'],
  },
  {
    id: 'feeDetails',
    title: 'Fee Details',
    subtitle: 'Dues & payments',
    icon: 'card-outline',
    color: '#0891B2',
    bgColor: '#ECFEFF',
    screen: 'StudentFees',
    keywords: ['Fee Details', 'Fee', 'Fees', 'Fee Management'],
  },
  {
    id: 'parentRequests',
    title: 'Parent Requests',
    subtitle: 'Certificates & queries',
    icon: 'mail-outline',
    color: '#4F46E5',
    bgColor: '#EEF2FF',
    screen: 'StudentMessages',
    keywords: ['Feed Back', 'Feedback', 'Alerts', 'Messages', 'Communication'],
  },
  {
    id: 'siblings',
    title: 'Siblings & Profiles',
    subtitle: 'Switch student or teacher',
    icon: 'people-outline',
    color: '#BE185D',
    bgColor: '#FDF2F8',
    screen: 'Siblings',
    keywords: ['Siblings', 'Children', 'Childrens', 'Switch', 'Profiles', 'Teacher'],
  },
  {
    id: 'analytics',
    title: 'Analytics',
    subtitle: 'Academic performance',
    icon: 'pie-chart-outline',
    color: '#0EA5E9',
    bgColor: '#F0F9FF',
    screen: 'Analytics',
    keywords: ['Analytics', 'Report'],
  },
  {
    id: 'events',
    title: 'Events',
    subtitle: 'School activities',
    icon: 'calendar-number-outline',
    color: '#C026D3',
    bgColor: '#FDF4FF',
    screen: 'StudentEvents',
    keywords: ['Events', 'Event'],
  },
  {
    id: 'transport',
    title: 'Bus Tracking',
    subtitle: 'Live bus tracking',
    icon: 'bus-outline',
    color: '#E11D48',
    bgColor: '#FFF1F2',
    screen: 'BusMap',
    keywords: ['Transport', 'Bus'],
  },
  {
    id: 'busHistory',
    title: 'Bus History',
    subtitle: 'Past trip history',
    icon: 'time-outline',
    color: '#1D4ED8',
    bgColor: '#EFF6FF',
    screen: 'BusMap',
    keywords: ['Bus History'],
  },
  {
    id: 'leave',
    title: 'Leave Request',
    subtitle: 'Apply for leave',
    icon: 'document-text-outline',
    color: '#0284C7',
    bgColor: '#E0F2FE',
    screen: 'StudentLeave',
    keywords: ['Leave', 'Apply Leave', 'Attendance'],
  },
];

export function StudentDashboardScreen({ navigation }: Props) {
  const { user, clearSession, refreshUserAccess } = useAuthStore();
  const [refreshing, setRefreshing] = useState(false);

  // In-app Notification Banner for module updates
  const [activeBanner, setActiveBanner] = useState<ModuleUpdateNotification | null>(null);
  const bannerAnim = useRef(new Animated.Value(-100)).current;
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissBanner = useCallback(() => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    Animated.timing(bannerAnim, {
      toValue: -120,
      duration: 250,
      useNativeDriver: true,
    }).start(() => setActiveBanner(null));
  }, [bannerAnim]);

  const showBanner = useCallback((notif: ModuleUpdateNotification) => {
    setActiveBanner(notif);
    Animated.spring(bannerAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 60,
      friction: 8,
    }).start();

    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => {
      dismissBanner();
    }, 6000);
  }, [bannerAnim, dismissBanner]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  // Check for updates across enabled modules (Homework, Notices, Events)
  const isCheckingUpdates = useRef(false);
  const lastUpdateCheck = useRef(0);
  const checkUpdates = useCallback(async () => {
    if (isCheckingUpdates.current) return;
    if (Date.now() - lastUpdateCheck.current < 5 * 60_000) return;
    const currentUser = useAuthStore.getState().user;
    if (!currentUser) return;

    isCheckingUpdates.current = true;
    lastUpdateCheck.current = Date.now();
    try {
      const updates = await checkForModuleUpdates(currentUser);
      if (updates.length > 0) {
        showBanner(updates[0]);
      }
    } catch (_) {
    } finally {
      isCheckingUpdates.current = false;
    }
  }, [showBanner]);

  // Initial load and focus listeners: refreshes module access from server and checks updates
  useFocusEffect(
    useCallback(() => {
      refreshUserAccess().catch(() => {});
      const timer = setTimeout(() => checkUpdates().catch(() => {}), 30_000);
      return () => clearTimeout(timer);
    }, [refreshUserAccess, checkUpdates])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshUserAccess(true);
      await checkUpdates();
    } catch (_) {
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out from the student portal?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await logout();
          } catch (_) {}
          clearSession();
        },
      },
    ]);
  };

  // Dynamic Module access permissions matching web admin and legacy UniCampus Dashboard.java
  const parsedAccess = useMemo(() => parseAccessModules(user?.access_modules), [user?.access_modules]);

  const visibleModules = useMemo(() => {
    const transport = getTransportAccess(user?.access_modules, user?.school_name);
    return studentModules.filter((mod) => {
      if (mod.id === 'transport' || mod.id === 'busHistory') return transport.live || transport.history;
      if (mod.id === 'siblings') {
        const hasSwitchable =
          (user?.siblings && user.siblings.length > 0) ||
          (user?.teacher_profiles && user.teacher_profiles.length > 0);
        if (!hasSwitchable && parsedAccess.length > 0 && !hasModuleAccess(parsedAccess, mod.keywords)) {
          return false;
        }
      }
      return hasModuleAccess(parsedAccess, mod.keywords);
    });
  }, [parsedAccess, user?.access_modules, user?.school_name, user?.siblings, user?.teacher_profiles]);

  const institutionName =
    user?.school_name ||
    (user as any)?.campus_name ||
    (user as any)?.college_name ||
    'UniCampus';

  const classSectionDisplay = user?.class_name
    ? `${user.class_name}${
        user.section_name && !user.class_name.endsWith(user.section_name)
          ? (user.section_name.startsWith('-') ? user.section_name : '-' + user.section_name)
          : ''
      }`
    : 'N/A';

  const admNoDisplay = user?.admission_no || user?.enrollment_no || user?.user_id || 'N/A';

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Top safe area shares the header surface. */}
      <SafeAreaView style={styles.topSafeArea} edges={['top']}>
        {/* Top Student Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.headerLeft}
            onPress={() => navigation.navigate('StudentProfile')}
            activeOpacity={0.7}
          >
            <InstitutionMark uri={user?.institution_logo} size={44} />
            <View style={styles.headerInfo}>
              <Text style={styles.institutionName} numberOfLines={1}>
                {institutionName}
              </Text>
              <Text style={styles.headerMetaText} numberOfLines={1}>
                Student portal
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.headerActions}>
            {/* Logout Button */}
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={handleLogout}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>

      {/* In-app Notification Alert Banner for Module Updates */}
      {activeBanner && (
        <Animated.View
          style={[
            styles.bannerContainer,
            { transform: [{ translateY: bannerAnim }] },
          ]}
        >
          <TouchableOpacity
            style={[styles.bannerCard, { borderLeftColor: activeBanner.color }]}
            activeOpacity={0.9}
            onPress={() => {
              const target = activeBanner.screen;
              dismissBanner();
              navigation.navigate(target as any);
            }}
          >
            <View style={[styles.bannerIconWrap, { backgroundColor: activeBanner.bgColor }]}>
              <Ionicons
                name={
                  activeBanner.icon === 'book'
                    ? 'book-outline'
                    : activeBanner.icon === 'megaphone'
                    ? 'megaphone-outline'
                    : 'calendar-outline'
                }
                size={20}
                color={activeBanner.color}
              />
            </View>
            <View style={styles.bannerTextCol}>
              <Text style={styles.bannerTitle} numberOfLines={1}>
                {activeBanner.title}
              </Text>
              <Text style={styles.bannerMessage} numberOfLines={2}>
                {activeBanner.message}
              </Text>
            </View>
            <TouchableOpacity style={styles.bannerClose} onPress={dismissBanner}>
              <Ionicons name="close" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          </TouchableOpacity>
        </Animated.View>
      )}

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        <View style={styles.identityCard}>
          <Text style={styles.identityEyebrow}>STUDENT SPACE</Text>
          <Text style={styles.greeting} numberOfLines={2}>{user?.name || 'Student'}</Text>
          <Text style={styles.greetingMeta} numberOfLines={2}>Class {classSectionDisplay}  ·  Adm {admNoDisplay}</Text>
        </View>
        {/* Section Heading */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your modules</Text>
          </View>

        {/* Modules Grid */}
        <View style={styles.grid}>
          {visibleModules.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.card}
              activeOpacity={0.78}
              onPress={() => {
                if (item.id === 'notices') {
                  navigation.navigate('StudentNotices');
                } else if (item.id === 'busHistory') {
                  navigation.navigate('BusMap', { mode: 'history' });
                } else {
                  navigation.navigate(item.screen as any);
                }
              }}
            >
              <View style={[styles.iconWrapper, { backgroundColor: item.bgColor }]}>
                <Ionicons name={item.icon} size={22} color={item.color} />
              </View>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Footer School Info */}
        <View style={styles.schoolFooter}>
          <Ionicons name="shield-checkmark" size={16} color={Colors.textSecondary} />
          <Text style={styles.schoolFooterText}>
            {user?.school_name || 'Edusync School Management'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topSafeArea: {
    backgroundColor: Colors.surface,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  avatarText: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: Colors.textPrimary,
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
    color: '#FFFFFF',
    marginTop: 1,
  },
  headerMetaText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // In-app Notification Alert Banner
  bannerContainer: {
    position: 'absolute',
    top: 90,
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 9999,
  },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.sm,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadow.lg,
  },
  bannerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  bannerTextCol: {
    flex: 1,
  },
  bannerTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  bannerMessage: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  bannerClose: {
    padding: 6,
  },

  content: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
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
  sectionHeader: {
    marginBottom: Spacing.base,
  },
  sectionTitle: {
    fontFamily: Fonts.bold,
    fontSize: 19,
    color: Colors.textPrimary,
  },
  sectionSub: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48%',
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
  iconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 10,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.textPrimary,
    flex: 1,
  },
  cardSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  schoolFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.xl,
    paddingVertical: Spacing.base,
  },
  schoolFooterText: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
