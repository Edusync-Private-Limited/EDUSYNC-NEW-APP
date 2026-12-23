import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import {
  fetchStudentAttendance,
  StudentAttendanceSummary,
} from '../../api/studentPortal';
import { ModuleHeader } from '../../components/ModuleHeader';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { recentFirst } from '../../utils/recentFirst';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StudentAttendanceScreen(props: AppScreenProps<'StudentAttendance'>) {
  const { user } = useAuthStore();

  const today = new Date();
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [attendance, setAttendance] = useState<StudentAttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);

  const loadAttendanceData = async (m: number, y: number) => {
    if (!user) return;
    try {
      setError(null);
      const data = await fetchStudentAttendance(
        user.user_id,
        user.school_id,
        user.academic_year_id ?? '0',
        m,
        y
      );
      setAttendance(data);
    } catch (e: any) {
      console.error('Failed to load attendance:', e);
      setError(e?.message || 'Unable to load attendance records.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    setAttendance(null);
    loadAttendanceData(selectedMonth, selectedYear);
  }, [selectedMonth, selectedYear, user?.user_id, user?.school_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAttendanceData(selectedMonth, selectedYear);
  };

  const studentName = user?.name || 'Student';
  const classDisplay = user?.class_name
    ? `${user.class_name}${user.section_name ? ' - ' + user.section_name : ''}`
    : 'N/A';
  const admNoDisplay = user?.admission_no || user?.enrollment_no || user?.user_id || 'N/A';

  const percent = attendance?.percentage ?? 0;
  const isEligible = percent >= 75;

  // Student Initials
  const getInitials = (name: string) => {
    if (!name) return 'ST';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Helper for Calendar Grid
  const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
  const firstDayOfWeek = new Date(selectedYear, selectedMonth - 1, 1).getDay();

  // Create calendar map for fast lookup
  const recordMap = new Map<number, any>();
  if (attendance?.records) {
    attendance.records.forEach((rec) => {
      let dayNum: number | null = null;
      if (rec.date) {
        const d = new Date(rec.date);
        if (!isNaN(d.getTime())) {
          dayNum = d.getDate();
        } else {
          const m = rec.date.match(/(\d{1,2})/);
          if (m) dayNum = parseInt(m[1], 10);
        }
      }
      if (dayNum) {
        recordMap.set(dayNum, rec);
      }
    });
  }

  // Format Date String nicely
  const formatDateDisplay = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        const dayStr = String(d.getDate()).padStart(2, '0');
        const monthShort = MONTH_NAMES[d.getMonth()].slice(0, 3);
        const yearFull = d.getFullYear();
        return `${dayStr} ${monthShort} ${yearFull}`;
      }
    } catch (_) {}
    return dateStr;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* 1. Top Header */}
      <ModuleHeader
        title="My Attendance"
        onBackPress={() => props.navigation?.goBack()}
        rightAction={
          <TouchableOpacity
            style={styles.monthPill}
            onPress={() => setShowMonthPicker(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
            <Text style={styles.monthPillText}>
              {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </Text>
            <Ionicons name="chevron-down" size={14} color={Colors.primary} />
          </TouchableOpacity>
        }
      />

      {/* Main Scrollable Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {/* 2. Student Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{getInitials(studentName)}</Text>
            </View>

            <View style={styles.studentInfoCol}>
              <Text style={styles.studentNameText} numberOfLines={1}>
                {studentName.toUpperCase()}
              </Text>
              <Text style={styles.studentSubText}>Class: {classDisplay}</Text>
              <Text style={styles.studentSubText}>Adm: {admNoDisplay}</Text>
            </View>

            <View style={styles.circleProgressContainer}>
              <View style={[styles.progressRing, !isEligible && styles.progressRingWarning]}>
                <Text style={styles.progressPercentText}>{percent}%</Text>
                <Text style={styles.progressLabelText}>Attendance</Text>
              </View>
              <View style={[styles.statusTag, isEligible ? styles.statusTagGood : styles.statusTagWarning]}>
                <Text style={[styles.statusTagText, isEligible ? styles.statusTagTextGood : styles.statusTagTextWarning]}>
                  {isEligible ? 'Good Standing' : 'Below 75%'}
                </Text>
              </View>
            </View>
          </View>

          {/* 3. Attendance Warning / Notice Banner */}
          <View style={[styles.warningBanner, isEligible ? styles.warningBannerGood : styles.warningBannerAlert]}>
            <View style={[styles.warningIconCircle, isEligible ? styles.warningIconGood : styles.warningIconAlert]}>
              <Ionicons name={isEligible ? 'checkmark' : 'alert'} size={14} color="#FFFFFF" />
            </View>
            <View style={styles.warningTextCol}>
              <Text style={[styles.warningTitle, isEligible ? styles.warningTitleGood : styles.warningTitleAlert]}>
                {isEligible ? 'Good Attendance (> 75%)' : "You're below the 75% requirement"}
              </Text>
              <Text style={[styles.warningSub, isEligible ? styles.warningSubGood : styles.warningSubAlert]}>
                {isEligible
                  ? 'Keep up the good attendance to remain eligible for examinations.'
                  : 'Attend upcoming classes consistently to improve your percentage.'}
              </Text>
            </View>
          </View>

          {/* 4. Four Statistics Cards */}
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: '#F0F7FF' }]}>
              <View style={[styles.statIconBadge, { backgroundColor: '#E1E9FF' }]}>
                <Ionicons name="calendar-outline" size={16} color="#3156C5" />
              </View>
              <Text style={styles.statValNum}>{attendance?.totalWorkingDays ?? 0}</Text>
              <Text style={styles.statValLabel}>Working Days</Text>
            </View>

            <View style={[styles.statCard, { backgroundColor: '#ECFDF5' }]}>
              <View style={[styles.statIconBadge, { backgroundColor: '#D1FAE5' }]}>
                <Ionicons name="person-outline" size={16} color="#10B981" />
              </View>
              <Text style={[styles.statValNum, { color: '#047857' }]}>{attendance?.presentDays ?? 0}</Text>
              <Text style={styles.statValLabel}>Present</Text>
            </View>

            <View style={[styles.statCard, { backgroundColor: '#FEF2F2' }]}>
              <View style={[styles.statIconBadge, { backgroundColor: '#FEE2E2' }]}>
                <Ionicons name="person-outline" size={16} color="#EF4444" />
              </View>
              <Text style={[styles.statValNum, { color: '#B91C1C' }]}>{attendance?.absentDays ?? 0}</Text>
              <Text style={styles.statValLabel}>Absent</Text>
            </View>

            <View style={[styles.statCard, { backgroundColor: '#F5F3FF' }]}>
              <View style={[styles.statIconBadge, { backgroundColor: '#DDD6FE' }]}>
                <Ionicons name="calendar-outline" size={16} color="#7C3AED" />
              </View>
              <Text style={[styles.statValNum, { color: '#6D28D9' }]}>{attendance?.holidayDays ?? 0}</Text>
              <Text style={styles.statValLabel}>Holidays</Text>
            </View>
          </View>
        </View>

        {/* 5. Monthly Calendar Section */}
        <View style={styles.calendarCard}>
          <View style={styles.calendarHeaderRow}>
            <Text style={styles.calendarHeaderTitle}>
              {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </Text>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekdayRow}>
            {WEEKDAY_NAMES.map((dayName, idx) => (
              <Text key={idx} style={styles.weekdayText}>
                {dayName}
              </Text>
            ))}
          </View>

          {/* Calendar Day Grid */}
          <View style={styles.calendarGrid}>
            {/* Blank slots before first day */}
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <View key={`blank-${idx}`} style={styles.dayCell} />
            ))}

            {/* Day slots */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const rec = recordMap.get(dayNum);

              const isPresent = rec?.status === 'Present';
              const isAbsent = rec?.status === 'Absent';
              const isHoliday = rec?.status === 'Holiday';

              return (
                <View key={`day-${dayNum}`} style={styles.dayCell}>
                  <View
                    style={[
                      styles.dayCircle,
                      isAbsent && styles.dayCircleAbsent,
                      isPresent && styles.dayCirclePresent,
                      isHoliday && styles.dayCircleHoliday,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumberText,
                        isAbsent && styles.dayTextAbsent,
                        isPresent && styles.dayTextPresent,
                        isHoliday && styles.dayTextHoliday,
                      ]}
                    >
                      {dayNum}
                    </Text>
                    {isAbsent && <View style={styles.dotAbsent} />}
                    {isPresent && <View style={styles.dotPresent} />}
                    {isHoliday && <View style={styles.dotHoliday} />}
                  </View>
                </View>
              );
            })}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.legendText}>Present</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
              <Text style={styles.legendText}>Absent</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#3B82F6' }]} />
              <Text style={styles.legendText}>Holiday</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#CBD5E1' }]} />
              <Text style={styles.legendText}>Non-working</Text>
            </View>
          </View>
        </View>

        {/* 6. Recent Attendance Section */}
        <View style={styles.recentCard}>
          <View style={styles.recentHeaderRow}>
            <Text style={styles.recentTitle}>Recent Attendance</Text>
            {attendance?.records && attendance.records.length > 5 && (
              <TouchableOpacity onPress={() => setShowAllRecent((prev) => !prev)}>
                <Text style={styles.viewFullText}>
                  {showAllRecent ? 'Show less ›' : `View all (${attendance.records.length}) ›`}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.loadingSubText}>Loading records...</Text>
            </View>
          ) : error ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="alert-circle-outline" size={36} color={Colors.error} />
              <Text style={styles.emptyTitle}>Error loading records</Text>
              <Text style={styles.emptySub}>{error}</Text>
            </View>
          ) : !attendance?.records || attendance.records.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={36} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>No Records Logged</Text>
              <Text style={styles.emptySub}>
                No attendance logs found for {MONTH_NAMES[selectedMonth - 1]} {selectedYear}.
              </Text>
            </View>
          ) : (
            <View style={styles.recordList}>
              {(showAllRecent ? recentFirst(attendance.records, (item) => item.date || item.Date) : recentFirst(attendance.records, (item) => item.date || item.Date).slice(0, 5)).map((item, index) => {
                const isPresent = item.status === 'Present';
                const isAbsent = item.status === 'Absent';
                const isHoliday = item.status === 'Holiday';

                return (
                  <View key={index} style={styles.recordRow}>
                    <View style={styles.recordLeftCol}>
                      <View
                        style={[
                          styles.recordIconBox,
                          isPresent && styles.iconBoxPresent,
                          isAbsent && styles.iconBoxAbsent,
                          isHoliday && styles.iconBoxHoliday,
                        ]}
                      >
                        <Ionicons
                          name={isPresent ? 'checkmark' : isAbsent ? 'close' : 'sparkles'}
                          size={15}
                          color={isPresent ? '#15803D' : isAbsent ? '#DC2626' : '#0284C7'}
                        />
                      </View>
                      <View>
                        <Text style={styles.recordDateText}>{formatDateDisplay(item.date)}</Text>
                        <Text style={styles.recordDayText}>{item.day || 'Recorded'}</Text>
                      </View>
                    </View>

                    <View style={styles.recordRightCol}>
                      <View
                        style={[
                          styles.recentStatusTag,
                          isPresent && styles.tagPresent,
                          isAbsent && styles.tagAbsent,
                          isHoliday && styles.tagHoliday,
                        ]}
                      >
                        <Text
                          style={[
                            styles.recentStatusText,
                            isPresent && styles.tagTextPresent,
                            isAbsent && styles.tagTextAbsent,
                            isHoliday && styles.tagTextHoliday,
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={14} color="#94A3B8" />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Month & Year Picker Modal */}
      <Modal visible={showMonthPicker} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowMonthPicker(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Month & Year</Text>
              <TouchableOpacity onPress={() => setShowMonthPicker(false)}>
                <Ionicons name="close" size={20} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Year Selector Row */}
            <View style={styles.yearRow}>
              <TouchableOpacity
                style={styles.yearBtn}
                onPress={() => setSelectedYear((y) => y - 1)}
              >
                <Ionicons name="chevron-back" size={18} color={Colors.primary} />
              </TouchableOpacity>
              <Text style={styles.yearText}>{selectedYear}</Text>
              <TouchableOpacity
                style={styles.yearBtn}
                onPress={() => setSelectedYear((y) => y + 1)}
              >
                <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
              </TouchableOpacity>
            </View>

            {/* Month Grid */}
            <View style={styles.monthGrid}>
              {MONTH_NAMES.map((mName, idx) => {
                const mNum = idx + 1;
                const isSel = selectedMonth === mNum;
                return (
                  <TouchableOpacity
                    key={mName}
                    style={[styles.monthItem, isSel && styles.monthItemSel]}
                    onPress={() => {
                      setSelectedMonth(mNum);
                      setShowMonthPicker(false);
                    }}
                  >
                    <Text style={[styles.monthItemText, isSel && styles.monthItemTextSel]}>
                      {mName.slice(0, 3)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F8FC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: '#3156C5',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
    fontFamily: Fonts.extraBold,
  },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  monthPillText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  scroll: {
    flex: 1,
    backgroundColor: '#F6F8FC',
  },
  scrollContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  // Summary Card
  summaryCard: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E1E9FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#AEC5FF',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#3156C5',
    fontFamily: Fonts.extraBold,
  },
  studentInfoCol: {
    flex: 1,
    marginLeft: Spacing.sm,
    marginRight: Spacing.xs,
  },
  studentNameText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#17243A',
    marginBottom: 2,
    fontFamily: Fonts.extraBold,
  },
  studentSubText: {
    fontSize: Typography.size.xs,
    color: '#526078',
    marginTop: 1,
    fontFamily: Fonts.regular,
  },
  circleProgressContainer: {
    alignItems: 'center',
  },
  progressRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F6F8FC',
    borderWidth: 3.5,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressRingWarning: {
    borderColor: '#EF4444',
  },
  progressPercentText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#17243A',
    fontFamily: Fonts.extraBold,
  },
  progressLabelText: {
    fontSize: 8,
    fontWeight: '600',
    color: '#526078',
    marginTop: -2,
    fontFamily: Fonts.semiBold,
  },
  statusTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    marginTop: 4,
  },
  statusTagGood: {
    backgroundColor: '#DCFCE7',
  },
  statusTagWarning: {
    backgroundColor: '#FEE2E2',
  },
  statusTagText: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: Fonts.extraBold,
  },
  statusTagTextGood: {
    color: '#15803D',
  },
  statusTagTextWarning: {
    color: '#B91C1C',
  },
  // Warning Banner
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.lg,
    padding: Spacing.sm,
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  warningBannerAlert: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  warningBannerGood: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  warningIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningIconAlert: {
    backgroundColor: '#EF4444',
  },
  warningIconGood: {
    backgroundColor: '#10B981',
  },
  warningTextCol: {
    flex: 1,
  },
  warningTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  warningTitleAlert: {
    color: '#991B1B',
  },
  warningTitleGood: {
    color: '#166534',
  },
  warningSub: {
    fontSize: 10,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  warningSubAlert: {
    color: '#B91C1C',
  },
  warningSubGood: {
    color: '#15803D',
  },
  // Stats Grid
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    gap: 8,
  },
  statCard: {
    flex: 1,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  statIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  statValNum: {
    fontSize: 16,
    fontWeight: '800',
    color: '#17243A',
    fontFamily: Fonts.extraBold,
  },
  statValLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: '#526078',
    marginTop: 2,
    textAlign: 'center',
    fontFamily: Fonts.semiBold,
  },
  // Calendar Card
  calendarCard: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  calendarHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  calendarHeaderTitle: {
    fontSize: Typography.size.base,
    fontWeight: '800',
    color: '#17243A',
    fontFamily: Fonts.extraBold,
  },
  viewFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  viewFullText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: '#3156C5',
    fontFamily: Fonts.bold,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F3F9',
    marginBottom: Spacing.xs,
  },
  weekdayText: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: '#526078',
    fontFamily: Fonts.semiBold,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  dayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dayCircleAbsent: {
    backgroundColor: '#FEE2E2',
  },
  dayCirclePresent: {
    backgroundColor: '#DCFCE7',
  },
  dayCircleHoliday: {
    backgroundColor: '#E0F2FE',
  },
  dayNumberText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: '#334155',
    fontFamily: Fonts.semiBold,
  },
  dayTextAbsent: {
    color: '#B91C1C',
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  dayTextPresent: {
    color: '#15803D',
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  dayTextHoliday: {
    color: '#0369A1',
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  dotAbsent: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EF4444',
    position: 'absolute',
    bottom: 2,
  },
  dotPresent: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#10B981',
    position: 'absolute',
    bottom: 2,
  },
  dotHoliday: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3B82F6',
    position: 'absolute',
    bottom: 2,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F0F3F9',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: Typography.size.xs,
    color: '#526078',
    fontFamily: Fonts.regular,
  },
  // Recent Attendance Card
  recentCard: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  recentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  recentTitle: {
    fontSize: Typography.size.base,
    fontWeight: '800',
    color: '#17243A',
    fontFamily: Fonts.extraBold,
  },
  loadingContainer: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
  },
  loadingSubText: {
    fontSize: Typography.size.xs,
    color: '#526078',
    marginTop: Spacing.xs,
    fontFamily: Fonts.regular,
  },
  emptyContainer: {
    paddingVertical: Spacing.lg,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: '#334155',
    marginTop: Spacing.xs,
    fontFamily: Fonts.bold,
  },
  emptySub: {
    fontSize: Typography.size.xs,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  recordList: {
    gap: Spacing.xs,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#F6F8FC',
  },
  recordLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  recordIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxPresent: {
    backgroundColor: '#DCFCE7',
  },
  iconBoxAbsent: {
    backgroundColor: '#FEE2E2',
  },
  iconBoxHoliday: {
    backgroundColor: '#E0F2FE',
  },
  recordDateText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: '#17243A',
    fontFamily: Fonts.bold,
  },
  recordDayText: {
    fontSize: 10,
    color: '#526078',
    marginTop: 1,
    fontFamily: Fonts.regular,
  },
  recordRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  recentStatusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  tagPresent: {
    backgroundColor: '#DCFCE7',
  },
  tagAbsent: {
    backgroundColor: '#FEE2E2',
  },
  tagHoliday: {
    backgroundColor: '#E0F2FE',
  },
  recentStatusText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  tagTextPresent: {
    color: '#15803D',
  },
  tagTextAbsent: {
    color: '#B91C1C',
  },
  tagTextHoliday: {
    color: '#0369A1',
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: Spacing.lg,
    ...Shadow.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  yearRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.md,
    padding: Spacing.xs,
    marginBottom: Spacing.md,
  },
  yearBtn: {
    padding: Spacing.xs,
  },
  yearText: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  monthItem: {
    width: '31%',
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: '#F0F3F9',
  },
  monthItemSel: {
    backgroundColor: Colors.primary,
  },
  monthItemText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  monthItemTextSel: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
});
