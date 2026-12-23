import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import { fetchStudentTimetable, StudentTimetableDay, StudentTimetablePeriod } from '../../api/studentPortal';
import { fetchUserProfile } from '../../api/profile';
import { fetchAcademicYear } from '../../api/auth';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_DAY_MAP: Record<string, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
};

function formatToDDMMYY(d: Date): string {
  const dd = d.getDate().toString().padStart(2, '0');
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  const yy = d.getFullYear().toString().slice(-2);
  return `${dd}/${mm}/${yy}`;
}

const PERIOD_COLORS = [
  '#3B82F6',
  '#10B981',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#14B8A6',
  '#F97316',
];

export function TimetableScreen(props: AppScreenProps<'Timetable'>) {
  const { user } = useAuthStore();

  const currentDayIndex = new Date().getDay(); // 0 is Sunday
  const defaultDay = currentDayIndex >= 1 && currentDayIndex <= 6 ? DAYS[currentDayIndex - 1] : 'Mon';
  const [selectedDay, setSelectedDay] = useState(defaultDay);

  const [timetableDays, setTimetableDays] = useState<StudentTimetableDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTimetable = async () => {
    if (!user) return;
    try {
      setError(null);
      setLoading(true);
      const isTeacher = user.role === 'teacher';
      let classId = isTeacher
        ? (user.class_id || (user.teaching_class_ids ? user.teaching_class_ids.split(',')[0].trim() : '0'))
        : (user.class_id || '0');
      let sectionId = isTeacher
        ? (user.section_id || (user.teaching_sections ? user.teaching_sections.split(',')[0].trim() : '0'))
        : (user.section_id || '0');
      const partnerId = user.partner_id || user.school_id;
      let academicYearId = user.academic_year_id || '0';

      // Fallback: If student classId or sectionId is missing/0, fetch profile details
      if (!isTeacher && (!classId || classId === '0' || !sectionId || sectionId === '0') && user.user_id) {
        try {
          const profileData = await fetchUserProfile(user.user_id, partnerId, academicYearId);
          if (profileData?.profile) {
            if (profileData.profile.ClassId) classId = profileData.profile.ClassId;
            if (profileData.profile.SectionId) sectionId = profileData.profile.SectionId;
          }
        } catch (_) {}
      }

      if ((!academicYearId || academicYearId === '0') && partnerId) {
        try {
          const ay = await fetchAcademicYear(partnerId);
          if (ay?.AcademicYearID) academicYearId = String(ay.AcademicYearID);
        } catch (_) {}
      }

      const formattedDate = formatToDDMMYY(new Date());

      const days = await fetchStudentTimetable(
        partnerId,
        classId,
        sectionId,
        academicYearId,
        formattedDate
      );
      setTimetableDays(days);
    } catch (e: any) {
      console.error('Failed to load timetable:', e);
      setError(e?.message || 'Unable to load timetable.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setTimetableDays([]);
    loadTimetable();
  }, [user?.user_id, user?.class_id, user?.section_id, user?.school_id, user?.teaching_class_ids]);

  const onRefresh = () => {
    setRefreshing(true);
    loadTimetable();
  };

  // Find periods for selectedDay
  const targetFullDay = FULL_DAY_MAP[selectedDay] || 'Monday';
  const currentDayData = timetableDays.find(
    (d) =>
      d.dayName.toLowerCase().startsWith(selectedDay.toLowerCase()) ||
      d.dayName.toLowerCase() === targetFullDay.toLowerCase()
  );
  const periods: StudentTimetablePeriod[] = currentDayData?.periods || [];

  const classDisplay = user?.role === 'teacher'
    ? (user?.teaching_class_names ? `Class ${user.teaching_class_names.split(',')[0]}` : 'Faculty Timetable')
    : (user?.class_name
        ? `Class ${user.class_name}${user.section_name ? ' - ' + user.section_name : ''}`
        : 'Class Schedule');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Class Timetable"
        subtitle={classDisplay}
        onBackPress={() => props.navigation?.goBack()}
      />
      {/* Class indicator header */}
      <View style={styles.classHeader}>
        <View style={styles.classHeaderLeft}>
          <View style={styles.iconCircle}>
            <Ionicons name="calendar" size={20} color={Colors.primary} />
          </View>
          <View>
            <Text style={styles.className}>{classDisplay}</Text>
            <Text style={styles.classMeta}>
              {user?.school_name || 'Academic Weekly Timetable'}
            </Text>
          </View>
        </View>
        <View style={styles.periodCountBadge}>
          <Text style={styles.periodCountText}>
            {periods.length} {periods.length === 1 ? 'Period' : 'Periods'}
          </Text>
        </View>
      </View>

      {/* Day Selector Tabs */}
      <View style={styles.daySelectorContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.daySelectorContent}
        >
          {DAYS.map((day) => {
            const isSelected = selectedDay === day;
            const isToday = DAYS[currentDayIndex - 1] === day;

            return (
              <TouchableOpacity
                key={day}
                style={[
                  styles.dayTab,
                  isSelected && styles.dayTabActive,
                  isToday && !isSelected && styles.dayTabToday,
                ]}
                onPress={() => setSelectedDay(day)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dayText, isSelected && styles.dayTextActive]}>
                  {day}
                </Text>
                {isToday && (
                  <View style={[styles.todayDot, isSelected && styles.todayDotActive]} />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Periods list */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading class schedule...</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyBox}>
            <Ionicons name="alert-circle-outline" size={44} color={Colors.error} />
            <Text style={styles.emptyTitle}>Unable to load timetable</Text>
            <Text style={styles.emptySub}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadTimetable} activeOpacity={0.8}>
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : periods.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="sunny-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No Classes Scheduled</Text>
            <Text style={styles.emptySub}>
              There are no classes or periods scheduled for {targetFullDay}. Enjoy your day!
            </Text>
          </View>
        ) : (
          periods.map((item, index) => {
            const color = PERIOD_COLORS[index % PERIOD_COLORS.length];

            return (
              <View key={`${item.period}_${index}`} style={styles.periodCard}>
                <View style={[styles.colorStripe, { backgroundColor: color }]} />
                <View style={styles.periodContent}>
                  <View style={styles.periodHeader}>
                    <View style={styles.periodBadge}>
                      <Text style={[styles.periodBadgeText, { color }]}>
                        Period {item.period || index + 1}
                      </Text>
                    </View>
                    {item.time ? (
                      <View style={styles.timeBadge}>
                        <Ionicons name="time-outline" size={12} color={Colors.textSecondary} />
                        <Text style={styles.timeText}>{item.time}</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.subjectText}>{item.subject}</Text>

                  <View style={styles.detailsRow}>
                    {item.teacher ? (
                      <View style={styles.detailItem}>
                        <Ionicons name="person-outline" size={13} color={Colors.textSecondary} />
                        <Text style={styles.detailText}>{item.teacher}</Text>
                      </View>
                    ) : null}
                    {item.room ? (
                      <View style={styles.detailItem}>
                        <Ionicons name="location-outline" size={13} color={Colors.textSecondary} />
                        <Text style={styles.detailText}>{item.room}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F8FC',
  },
  classHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#E3E8F0',
  },
  classHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  className: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  classMeta: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  periodCountBadge: {
    backgroundColor: '#F0F3F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  periodCountText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  daySelectorContainer: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E8F0',
    paddingVertical: Spacing.xs,
  },
  daySelectorContent: {
    paddingHorizontal: Spacing.base,
    gap: 8,
  },
  dayTab: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: Radius.md,
    backgroundColor: '#F0F3F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayTabActive: {
    backgroundColor: Colors.primary,
  },
  dayTabToday: {
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  dayText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  dayTextActive: {
    color: Colors.white,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
    marginTop: 3,
  },
  todayDotActive: {
    backgroundColor: Colors.white,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    paddingBottom: Spacing.xl * 2,
  },
  centerBox: {
    paddingVertical: Spacing.xl * 2,
    alignItems: 'center',
  },
  loadingText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3E8F0',
    marginTop: Spacing.md,
  },
  emptyTitle: {
    fontFamily: Fonts.bold,
    fontSize: 15,
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  emptySub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  retryButton: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
  },
  retryButtonText: {
    fontFamily: Fonts.semiBold,
    color: '#FFFFFF',
    fontSize: 14,
  },
  periodCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginBottom: Spacing.sm,
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  colorStripe: {
    width: 6,
  },
  periodContent: {
    flex: 1,
    padding: Spacing.md,
  },
  periodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  periodBadge: {
    paddingVertical: 2,
  },
  periodBadgeText: {
    fontFamily: Fonts.bold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F6F8FC',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  timeText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  subjectText: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailText: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
});
