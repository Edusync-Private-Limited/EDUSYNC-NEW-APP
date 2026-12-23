import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import {
  fetchStudentAttendance,
  fetchStudentFeeDues,
  fetchStudentExams,
  fetchStudentExamMarks,
  fetchPartnerAnalytics,
  StudentAttendanceSummary,
  StudentExamMarksSummary,
} from '../../api/studentPortal';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

export function AnalyticsScreen({ navigation }: AppScreenProps<'Analytics'>) {
  const { user } = useAuthStore();
  const isStudent = user?.role === 'student' || !user?.role;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Student analytics states
  const [attendanceSummary, setAttendanceSummary] = useState<StudentAttendanceSummary | null>(null);
  const [feeDueTotal, setFeeDueTotal] = useState<number>(0);
  const [feePaidTotal, setFeePaidTotal] = useState<number>(0);
  const [recentExamMarks, setRecentExamMarks] = useState<StudentExamMarksSummary | null>(null);

  // Staff / Partner analytics state
  const [partnerStats, setPartnerStats] = useState<any | null>(null);

  const loadAnalytics = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const today = new Date();
      const currentMonth = today.getMonth() + 1;
      const currentYear = today.getFullYear();

      if (isStudent) {
        // 1. Student Attendance Analytics
        try {
          const att = await fetchStudentAttendance(
            user.user_id,
            user.school_id,
            user.academic_year_id ?? '0',
            currentMonth,
            currentYear
          );
          setAttendanceSummary(att);
        } catch (_) {}

        // 2. Student Fee Analytics
        try {
          const admNo = user.admission_no || user.enrollment_no || user.user_id;
          const dues = await fetchStudentFeeDues(
            admNo,
            user.school_id,
            user.academic_year_id ?? '0',
            user.user_id
          );
          const totalPaid = dues.reduce((sum, d) => sum + (d.Paid || 0), 0);
          const totalDue = dues.reduce((sum, d) => sum + (d.Balance || 0), 0);
          setFeePaidTotal(totalPaid);
          setFeeDueTotal(totalDue);
        } catch (_) {}

        // 3. Student Exam Analytics
        try {
          const exams = await fetchStudentExams(
            user.school_id,
            user.academic_year_id ?? '0',
            user.class_id ?? '0',
            user.section_id ?? '0'
          );
          if (exams.length > 0) {
            const marks = await fetchStudentExamMarks(
              user.school_id,
              exams[0].ExamId,
              user.user_id
            );
            setRecentExamMarks(marks);
          }
        } catch (_) {}
      } else {
        // Staff / Partner Analytics
        try {
          const data = await fetchPartnerAnalytics(
            user.school_id,
            user.academic_year_id ?? '0'
          );
          setPartnerStats(data);
        } catch (_) {}
      }
    } catch (e) {
      console.error('Failed to load analytics:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setAttendanceSummary(null);
    setFeeDueTotal(0);
    setFeePaidTotal(0);
    setRecentExamMarks(null);
    loadAnalytics();
  }, [user?.user_id, user?.class_id, user?.section_id, user?.school_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAnalytics();
  };

  const studentName = user?.name || 'Student';
  const classDisplay = user?.class_name
    ? `${user.class_name}${user.section_name ? ' - ' + user.section_name : ''}`
    : 'N/A';
  const admNoDisplay = user?.admission_no || user?.enrollment_no || user?.user_id || 'N/A';

  const attPercent = Number(attendanceSummary?.percentage) || 0;
  const examPercent = Number(recentExamMarks?.percentage) || 0;
  const totalFees = feePaidTotal + feeDueTotal;
  const feePercent = totalFees > 0 ? Math.round((feePaidTotal / totalFees) * 100) : 100;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Performance Analytics"
        onBackPress={() => navigation?.goBack()}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Profile Summary Card */}
        <View style={styles.headerCard}>
          <View style={styles.headerTop}>
            <View style={styles.avatar}>
              <Ionicons name="stats-chart" size={24} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {studentName}
              </Text>
              <Text style={styles.headerSub}>
                Class: {classDisplay} · Adm: {admNoDisplay}
              </Text>
              <Text style={styles.schoolSub} numberOfLines={1}>
                {user?.school_name || 'UniCampus School'}
              </Text>
            </View>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Compiling performance analytics...</Text>
          </View>
        ) : isStudent ? (
          <>
            {/* Student KPIs */}
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <View style={[styles.kpiIcon, { backgroundColor: '#ECFDF5' }]}>
                  <Ionicons name="calendar" size={18} color="#059669" />
                </View>
                <Text style={styles.kpiVal}>{attPercent}%</Text>
                <Text style={styles.kpiLabel}>Attendance Rate</Text>
                <Text style={styles.kpiSub}>
                  {attendanceSummary?.presentDays ?? 0}/{attendanceSummary?.totalWorkingDays ?? 0} days
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <View style={[styles.kpiIcon, { backgroundColor: '#F0F4FF' }]}>
                  <Ionicons name="ribbon" size={18} color="#3156C5" />
                </View>
                <Text style={styles.kpiVal}>
                  {examPercent > 0 ? `${examPercent}%` : 'N/A'}
                </Text>
                <Text style={styles.kpiLabel}>Exam Score</Text>
                <Text style={styles.kpiSub}>
                  {recentExamMarks?.grade ? `Grade ${recentExamMarks.grade}` : 'Latest Assessment'}
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <View style={[styles.kpiIcon, { backgroundColor: '#FEF3C7' }]}>
                  <Ionicons name="card" size={18} color="#D97706" />
                </View>
                <Text style={styles.kpiVal}>{feePercent}%</Text>
                <Text style={styles.kpiLabel}>Fee Cleared</Text>
                <Text style={styles.kpiSub}>
                  {feeDueTotal > 0 ? `₹${feeDueTotal.toLocaleString()} Due` : 'All Cleared'}
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <View style={[styles.kpiIcon, { backgroundColor: '#FDF2F8' }]}>
                  <Ionicons name="school" size={18} color="#BE185D" />
                </View>
                <Text style={styles.kpiVal}>
                  {recentExamMarks?.rank || (attPercent >= 75 ? 'Eligible' : 'Review')}
                </Text>
                <Text style={styles.kpiLabel}>Academic Standing</Text>
                <Text style={styles.kpiSub}>Current Term</Text>
              </View>
            </View>

            {/* Attendance Analytics Breakdown */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="pie-chart-outline" size={18} color={Colors.primary} />
                <Text style={styles.sectionTitle}>Attendance Analytics</Text>
              </View>
              <View style={styles.progressRow}>
                <View style={styles.progressLabelRow}>
                  <Text style={styles.metricName}>Monthly Presence</Text>
                  <Text style={styles.metricValue}>{attPercent}%</Text>
                </View>
                <View style={styles.progressBarBg}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${Math.min(attPercent, 100)}%`,
                        backgroundColor: attPercent >= 75 ? '#10B981' : '#F59E0B',
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.statBreakdownRow}>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: '#16A34A' }]}>
                    {attendanceSummary?.presentDays ?? 0}
                  </Text>
                  <Text style={styles.statLabel}>Present</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: '#DC2626' }]}>
                    {attendanceSummary?.absentDays ?? 0}
                  </Text>
                  <Text style={styles.statLabel}>Absent</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: '#0284C7' }]}>
                    {attendanceSummary?.holidayDays ?? 0}
                  </Text>
                  <Text style={styles.statLabel}>Holidays</Text>
                </View>
              </View>
            </View>

            {/* Examination Analytics Breakdown */}
            {recentExamMarks && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="ribbon-outline" size={18} color="#EA580C" />
                  <Text style={styles.sectionTitle}>
                    {recentExamMarks.examName || 'Assessment Report'}
                  </Text>
                </View>

                <View style={styles.progressRow}>
                  <View style={styles.progressLabelRow}>
                    <Text style={styles.metricName}>Overall Aggregate</Text>
                    <Text style={styles.metricValue}>
                      {recentExamMarks.totalMarks}/{recentExamMarks.maxMarks} ({recentExamMarks.percentage}%)
                    </Text>
                  </View>
                  <View style={styles.progressBarBg}>
                    <View
                      style={[
                        styles.progressBarFill,
                        {
                          width: `${Math.min(Number(recentExamMarks.percentage) || 0, 100)}%`,
                          backgroundColor: '#EA580C',
                        },
                      ]}
                    />
                  </View>
                </View>

                {recentExamMarks.subjects.map((sub, idx) => (
                  <View key={idx} style={styles.subjectRow}>
                    <Text style={styles.subjectName}>{sub.subject}</Text>
                    <View style={styles.subMarksRow}>
                      <Text style={styles.subMarksText}>
                        {sub.marksObtained}/{sub.maxMarks}
                      </Text>
                      <View
                        style={[
                          styles.subGradeBadge,
                          sub.grade?.startsWith('A') && styles.gradeA,
                        ]}
                      >
                        <Text style={styles.subGradeText}>{sub.grade || 'P'}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Fee Analytics */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="card-outline" size={18} color="#0891B2" />
                <Text style={styles.sectionTitle}>Financial Account Status</Text>
              </View>
              <View style={styles.progressRow}>
                <View style={styles.progressLabelRow}>
                  <Text style={styles.metricName}>Fee Clearance Progress</Text>
                  <Text style={styles.metricValue}>{feePercent}%</Text>
                </View>
                <View style={styles.progressBarBg}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${feePercent}%`,
                        backgroundColor: '#0891B2',
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.statBreakdownRow}>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: '#16A34A' }]}>
                    ₹{feePaidTotal.toLocaleString()}
                  </Text>
                  <Text style={styles.statLabel}>Paid</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: feeDueTotal > 0 ? '#DC2626' : '#16A34A' }]}>
                    ₹{feeDueTotal.toLocaleString()}
                  </Text>
                  <Text style={styles.statLabel}>Balance Due</Text>
                </View>
              </View>
            </View>
          </>
        ) : (
          /* Staff view */
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Institutional Performance Metrics</Text>
            <Text style={[styles.metricName, { marginBottom: Spacing.md }]}>
              Connected to school administration live reporting system.
            </Text>
            {partnerStats && (
              <View style={styles.kpiGrid}>
                {partnerStats.totalStudents !== undefined && (
                  <View style={styles.kpiCard}>
                    <Text style={styles.statValue}>{partnerStats.totalStudents}</Text>
                    <Text style={styles.statLabel}>Total Students</Text>
                  </View>
                )}
                {partnerStats.totalStaff !== undefined && (
                  <View style={styles.kpiCard}>
                    <Text style={styles.statValue}>{partnerStats.totalStaff}</Text>
                    <Text style={styles.statLabel}>Total Staff</Text>
                  </View>
                )}
                {partnerStats.studentPresentPercent !== undefined && (
                  <View style={styles.kpiCard}>
                    <Text style={[styles.statValue, { color: '#16A34A' }]}>{partnerStats.studentPresentPercent}%</Text>
                    <Text style={styles.statLabel}>Student Attendance</Text>
                  </View>
                )}
                {partnerStats.feeDues !== undefined && (
                  <View style={styles.kpiCard}>
                    <Text style={[styles.statValue, { color: '#DC2626' }]}>₹{Number(partnerStats.feeDues).toLocaleString()}</Text>
                    <Text style={styles.statLabel}>Total Fee Dues</Text>
                  </View>
                )}
              </View>
            )}
          </View>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    paddingBottom: Spacing.xl * 2,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.base,
    marginBottom: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  headerSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  schoolSub: {
    fontSize: 11,
    color: Colors.primary,
    fontWeight: '600',
    marginTop: 2,
    fontFamily: Fonts.semiBold,
  },
  centerBox: {
    paddingVertical: Spacing.xl * 2,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    fontFamily: Fonts.regular,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.semiBold,
  },
  kpiSub: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.base,
    marginBottom: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  progressRow: {
    marginBottom: Spacing.sm,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  metricName: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  progressBarBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F0F3F9',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  statBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F6F8FC',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts.extraBold,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  subjectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F6F8FC',
  },
  subjectName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  subMarksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subMarksText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    fontFamily: Fonts.bold,
  },
  subGradeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    backgroundColor: '#F0F3F9',
  },
  gradeA: {
    backgroundColor: '#DCFCE7',
  },
  subGradeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
});
