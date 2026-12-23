import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import {
  fetchStudentExams,
  fetchStudentExamMarks,
  fetchCCEExamSchedule,
  type ExamScheduleItem,
  type StudentExamMarksSummary,
  type StudentExamScheduleRow,
  type CCEAttendanceInfo,
} from '../../api/studentPortal';
import type { AppScreenProps } from '../../navigation/types';
import { Fonts } from '../../theme';
import { ModuleHeader } from '../../components/ModuleHeader';

interface GroupTheme {
  bannerBg: string;
  bannerBorder: string;
  iconColor: string;
  badgeBg: string;
  badgeText: string;
  timelineLine: string;
  timelineDot: string;
}

const GROUP_THEMES: GroupTheme[] = [
  {
    bannerBg: '#F0F4FF',
    bannerBorder: '#E1E9FF',
    iconColor: '#3156C5',
    badgeBg: '#E1E9FF',
    badgeText: '#3156C5',
    timelineLine: '#BFDBFE',
    timelineDot: '#3156C5',
  },
  {
    bannerBg: '#ECFDF5',
    bannerBorder: '#A7F3D0',
    iconColor: '#059669',
    badgeBg: '#D1FAE5',
    badgeText: '#059669',
    timelineLine: '#A7F3D0',
    timelineDot: '#10B981',
  },
  {
    bannerBg: '#FAF5FF',
    bannerBorder: '#E9D5FF',
    iconColor: '#9333EA',
    badgeBg: '#F3E8FF',
    badgeText: '#9333EA',
    timelineLine: '#DDD6FE',
    timelineDot: '#8B5CF6',
  },
  {
    bannerBg: '#FFFBEB',
    bannerBorder: '#FDE68A',
    iconColor: '#D97706',
    badgeBg: '#FEF3C7',
    badgeText: '#D97706',
    timelineLine: '#FDE68A',
    timelineDot: '#F59E0B',
  },
];

function formatExamDateDisplay(dateStr?: string): string {
  if (!dateStr) return 'Schedule';
  const clean = dateStr.trim();
  if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(clean)) {
    return clean;
  }
  const parts = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (parts) {
    const day = parseInt(parts[1], 10);
    const month = parseInt(parts[2], 10) - 1;
    const year = parseInt(parts[3].length === 2 ? '20' + parts[3] : parts[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${day} ${months[month]} ${year}`;
    }
  }
  const d = new Date(clean);
  if (!isNaN(d.getTime())) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }
  return clean;
}

function formatExamTimeDisplay(row: StudentExamScheduleRow): string {
  if (row.FromTime && row.ToTime) {
    return `${row.FromTime} - ${row.ToTime}`;
  }
  if (row.Time) {
    return row.Time;
  }
  if (row.FromTime) {
    return row.FromTime;
  }
  return 'Time TBD';
}

function getSubjectIconConfig(subjectName: string = ''): {
  icon: keyof typeof Ionicons.glyphMap;
  bgColor: string;
  iconColor: string;
} {
  const s = subjectName.toLowerCase();
  if (s.includes('civic') || s.includes('social') || s.includes('history') || s.includes('politi')) {
    return { icon: 'business-outline', bgColor: '#E0F2FE', iconColor: '#0284C7' };
  }
  if (s.includes('account') || s.includes('math') || s.includes('calcul')) {
    return { icon: 'calculator-outline', bgColor: '#F3E8FF', iconColor: '#9333EA' };
  }
  if (s.includes('economic') || s.includes('finance') || s.includes('market')) {
    return { icon: 'trending-up-outline', bgColor: '#FFE4E6', iconColor: '#E11D48' };
  }
  if (s.includes('commerce') || s.includes('business') || s.includes('stat')) {
    return { icon: 'stats-chart-outline', bgColor: '#FEF3C7', iconColor: '#D97706' };
  }
  if (s.includes('science') || s.includes('physic') || s.includes('chem') || s.includes('bio')) {
    return { icon: 'flask-outline', bgColor: '#D1FAE5', iconColor: '#059669' };
  }
  if (s.includes('english') || s.includes('hindi') || s.includes('telugu') || s.includes('lang') || s.includes('liter')) {
    return { icon: 'book-outline', bgColor: '#EEF2FF', iconColor: '#4F46E5' };
  }
  if (s.includes('computer') || s.includes('it') || s.includes('tech') || s.includes('code')) {
    return { icon: 'laptop-outline', bgColor: '#CFFAFE', iconColor: '#0891B2' };
  }
  return { icon: 'school-outline', bgColor: '#F0F4FF', iconColor: '#3156C5' };
}

export function StudentMarksScreen({ navigation }: AppScreenProps<'StudentMarks'>) {
  const { user } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'Schedule' | 'Marks'>('Schedule');

  // Exam selection state
  const [exams, setExams] = useState<ExamScheduleItem[]>([]);
  const [selectedExam, setSelectedExam] = useState<ExamScheduleItem | null>(null);

  // Data state
  const [examSchedule, setExamSchedule] = useState<StudentExamScheduleRow[]>([]);
  const [examMarks, setExamMarks] = useState<StudentExamMarksSummary | null>(null);

  // Loading & Modal state
  const [loadingExams, setLoadingExams] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [examDropdownOpen, setExamDropdownOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const schoolId = user?.partner_id || user?.school_id || '0';
  const academicYearId = user?.academic_year_id || '0';
  const classId = user?.class_id || user?.class_name || '0';
  const sectionId = user?.section_id || user?.section_name || '0';
  const userId = user?.user_id || '';

  // Load exams on mount / credential change
  const loadExams = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      setLoadingExams(true);
      const list = await fetchStudentExams(schoolId, academicYearId, classId, sectionId);
      setExams(list);
      if (list.length > 0 && !selectedExam) {
        setSelectedExam(list[0]);
      }
    } catch (e: any) {
      console.error('Failed to load exams:', e);
      setError(e?.message || 'Unable to load scheduled exams.');
    } finally {
      setLoadingExams(false);
      setRefreshing(false);
    }
  }, [user, schoolId, academicYearId, classId, sectionId, selectedExam]);

  useEffect(() => {
    setExams([]);
    setSelectedExam(null);
    setExamSchedule([]);
    setExamMarks(null);
    loadExams();
  }, [user?.user_id, classId, sectionId, schoolId, academicYearId]);

  // Load data for active tab whenever exam or tab changes
  useEffect(() => {
    if (!user) return;

    async function loadTabData() {
      setLoadingData(true);
      setError(null);

      const effectiveSection = selectedExam?.Section || sectionId;

      try {
        if (!selectedExam) {
          setExamSchedule([]);
          setExamMarks(null);
          setLoadingData(false);
          return;
        }

        if (activeTab === 'Schedule') {
          const schedule = await fetchCCEExamSchedule(
            schoolId,
            academicYearId,
            classId,
            effectiveSection,
            selectedExam.ExamId,
            selectedExam.ExamName
          );
          setExamSchedule(schedule);
        } else if (activeTab === 'Marks') {
          const marksSummary = await fetchStudentExamMarks(
            userId,
            classId,
            effectiveSection,
            schoolId,
            selectedExam.ExamId,
            academicYearId
          );
          setExamMarks(marksSummary);
        }
      } catch (e: any) {
        console.error('Failed to load tab data:', e);
        setError(e?.message || 'Could not load examination data.');
      } finally {
        setLoadingData(false);
      }
    }

    loadTabData();
  }, [
    user,
    activeTab,
    selectedExam,
    schoolId,
    academicYearId,
    classId,
    sectionId,
    userId,
  ]);

  const onRefresh = () => {
    setRefreshing(true);
    loadExams();
  };

  // Group examSchedule rows date-wise
  const dateGroups = useMemo(() => {
    const map: Record<string, StudentExamScheduleRow[]> = {};
    examSchedule.forEach((row) => {
      const rawDate = row.ExamDate || row.Date || '';
      const formatted = formatExamDateDisplay(rawDate);
      if (!map[formatted]) {
        map[formatted] = [];
      }
      map[formatted].push(row);
    });

    return Object.keys(map).map((dateKey) => ({
      date: dateKey,
      rows: map[dateKey],
    }));
  }, [examSchedule]);

  // ─── TOP TABS (EXAM SCHEDULE / MARKS) ──────────────────────────────────────
  const renderTabs = () => (
    <View style={styles.tabContainer}>
      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => setActiveTab('Schedule')}
        activeOpacity={0.8}
      >
        <Ionicons
          name="calendar-outline"
          size={18}
          color={activeTab === 'Schedule' ? '#3156C5' : '#526078'}
        />
        <Text style={[styles.tabText, activeTab === 'Schedule' && styles.tabTextActive]}>
          EXAM SCHEDULE
        </Text>
        {activeTab === 'Schedule' && <View style={styles.activeTabIndicator} />}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => setActiveTab('Marks')}
        activeOpacity={0.8}
      >
        <Ionicons
          name="school-outline"
          size={19}
          color={activeTab === 'Marks' ? '#3156C5' : '#526078'}
        />
        <Text style={[styles.tabText, activeTab === 'Marks' && styles.tabTextActive]}>
          MARKS / RESULTS
        </Text>
        {activeTab === 'Marks' && <View style={styles.activeTabIndicator} />}
      </TouchableOpacity>
    </View>
  );

  // ─── DROPDOWN SELECTOR (EXAMINATION) ───────────────────────────────────────
  const renderSelector = () => {
    return (
      <View style={styles.selectorWrapper}>
        <Text style={styles.selectorLabel}>Select Examination</Text>
        <TouchableOpacity
          style={styles.dropdownCard}
          onPress={() => setExamDropdownOpen(true)}
          activeOpacity={0.8}
        >
          <View style={styles.dropdownIconTile}>
            <Ionicons name="calendar" size={18} color="#3156C5" />
          </View>
          <Text style={styles.dropdownExamTitle} numberOfLines={1}>
            {selectedExam ? selectedExam.ExamName : 'Select Examination'}
          </Text>
          <Ionicons name="chevron-down" size={20} color="#526078" />
        </TouchableOpacity>
      </View>
    );
  };

  // ─── ATTENDANCE SUMMARY CARD ───────────────────────────────────────────────
  const renderAttendanceCard = (attendance?: CCEAttendanceInfo) => {
    if (!attendance || (!attendance.NoOfDaysWorking && !attendance.NoDaysPresent && !attendance.AbsentDays)) {
      return null;
    }
    return (
      <View style={styles.attendanceCard}>
        <View style={styles.attendanceHeader}>
          <Ionicons name="calendar" size={18} color="#3156C5" />
          <Text style={styles.attendanceTitle}>Attendance Summary</Text>
        </View>
        <View style={styles.attendanceGrid}>
          <View style={styles.attCol}>
            <Text style={styles.attValue}>{attendance.NoOfDaysWorking || '0'}</Text>
            <Text style={styles.attLabel}>Working Days</Text>
          </View>
          <View style={styles.attDivider} />
          <View style={styles.attCol}>
            <Text style={[styles.attValue, { color: '#059669' }]}>{attendance.NoDaysPresent || '0'}</Text>
            <Text style={styles.attLabel}>Present</Text>
          </View>
          <View style={styles.attDivider} />
          <View style={styles.attCol}>
            <Text style={[styles.attValue, { color: '#DC2626' }]}>{attendance.AbsentDays || '0'}</Text>
            <Text style={styles.attLabel}>Absent</Text>
          </View>
        </View>
      </View>
    );
  };

  // ─── EXAM SCHEDULE TAB: DATE-WISE TIMELINE & SUBJECT CARDS ─────────────────
  const renderSchedule = () => {
    if (loadingData) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#3156C5" />
          <Text style={styles.loadingText}>Loading exam timetable...</Text>
        </View>
      );
    }

    if (examSchedule.length === 0) {
      return (
        <View style={styles.emptyBox}>
          <Ionicons name="calendar-clear-outline" size={48} color="#94A3B8" />
          <Text style={styles.emptyTitle}>No Schedule Found</Text>
          <Text style={styles.emptySub}>
            The timetable for {selectedExam?.ExamName || 'this exam'} has not been published yet.
          </Text>
        </View>
      );
    }

    const totalSubjects = examSchedule.length;

    return (
      <View style={styles.scheduleContainer}>
        {/* Section Header */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleCol}>
            <Text style={styles.sectionMainTitle}>Exam Schedule</Text>
            <Text style={styles.sectionSubTitle}>Your upcoming examinations and timings</Text>
          </View>
          <View style={styles.totalSubjectsBadge}>
            <Ionicons name="document-text-outline" size={15} color="#3156C5" />
            <Text style={styles.totalSubjectsBadgeText}>
              {totalSubjects} {totalSubjects === 1 ? 'Subject' : 'Subjects'}
            </Text>
          </View>
        </View>

        {/* Date-wise Exam Groups */}
        {dateGroups.map((group, groupIdx) => {
          const theme = GROUP_THEMES[groupIdx % GROUP_THEMES.length];
          const groupCount = group.rows.length;

          return (
            <View key={group.date || groupIdx} style={styles.dateGroupContainer}>
              {/* Date Header Banner */}
              <View style={[styles.dateHeaderBanner, { backgroundColor: theme.bannerBg }]}>
                <View style={styles.dateBannerLeft}>
                  <Ionicons name="calendar" size={18} color={theme.iconColor} />
                  <Text style={styles.dateBannerText}>{group.date}</Text>
                </View>
                <View style={[styles.dateSubjectBadge, { backgroundColor: theme.badgeBg }]}>
                  <Text style={[styles.dateSubjectBadgeText, { color: theme.badgeText }]}>
                    {groupCount} {groupCount === 1 ? 'Subject' : 'Subjects'}
                  </Text>
                </View>
              </View>

              {/* Vertical Timeline & Cards */}
              <View style={styles.timelineGroupWrapper}>
                {group.rows.map((row, rowIdx) => {
                  const isFirst = rowIdx === 0;
                  const isLast = rowIdx === group.rows.length - 1;
                  const timeDisplay = formatExamTimeDisplay(row);
                  const dateDisplay = group.date;
                  const iconConfig = getSubjectIconConfig(row.SubjectName);
                  const marksDisplay = row.Marks || '20';

                  return (
                    <View key={rowIdx} style={styles.timelineCardRow}>
                      {/* Timeline Connector on the left */}
                      <View style={styles.timelineCol}>
                        {/* Connecting Line */}
                        <View
                          style={[
                            styles.timelineLine,
                            { backgroundColor: theme.timelineLine },
                            isFirst && styles.timelineLineFirst,
                            isLast && styles.timelineLineLast,
                            group.rows.length === 1 && styles.timelineLineSingle,
                          ]}
                        />
                        {/* Circular Timeline Dot */}
                        <View style={[styles.timelineDot, { borderColor: theme.timelineDot }]} />
                      </View>

                      {/* Subject Card on the right */}
                      <View style={styles.subjectCard}>
                        {/* Colored Subject Icon Tile */}
                        <View style={[styles.subjectIconTile, { backgroundColor: iconConfig.bgColor }]}>
                          <Ionicons name={iconConfig.icon} size={24} color={iconConfig.iconColor} />
                        </View>

                        {/* Subject Details */}
                        <View style={styles.subjectDetailsCol}>
                          <Text style={styles.subjectNameText} numberOfLines={1}>
                            {row.SubjectName}
                          </Text>

                          <View style={styles.timePill}>
                            <Ionicons name="time-outline" size={13} color="#3156C5" />
                            <Text style={styles.timePillText}>{timeDisplay}</Text>
                          </View>

                          <View style={styles.datePill}>
                            <Ionicons name="document-text-outline" size={13} color="#526078" />
                            <Text style={styles.datePillText}>{dateDisplay}</Text>
                          </View>
                        </View>

                        {/* Marks Box */}
                        <View style={styles.marksBox}>
                          <Text style={styles.marksValueText}>{marksDisplay}</Text>
                          <Text style={styles.marksLabelText}>Marks</Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  // ─── MARKS / RESULTS TAB ───────────────────────────────────────────────────
  const renderMarks = () => {
    if (loadingData) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#3156C5" />
          <Text style={styles.loadingText}>Loading marks and results...</Text>
        </View>
      );
    }

    if (!examMarks || examMarks.subjects.length === 0) {
      return (
        <View style={styles.emptyBox}>
          <Ionicons name="clipboard-outline" size={48} color="#94A3B8" />
          <Text style={styles.emptyTitle}>Marks Not Published</Text>
          <Text style={styles.emptySub}>
            Marks for {selectedExam?.ExamName || 'this exam'} have not yet been published.
          </Text>
        </View>
      );
    }

    const isPass = (examMarks.result || '').toUpperCase() === 'PASS';

    return (
      <View style={styles.marksTabContainer}>
        {/* Results Summary Card */}
        <View style={styles.resultSummaryCard}>
          <View style={styles.resultSummaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.resultExamName} numberOfLines={1}>
                {selectedExam?.ExamName || examMarks.examName}
              </Text>
              <Text style={styles.resultScoreText}>
                Total Score: <Text style={styles.resultScoreBold}>{examMarks.totalMarks}</Text> / {examMarks.maxMarks}
              </Text>
            </View>
            {examMarks.result ? (
              <View style={[styles.passBadge, isPass ? styles.passBadgeSuccess : styles.passBadgeDanger]}>
                <Ionicons
                  name={isPass ? 'checkmark-circle' : 'close-circle'}
                  size={14}
                  color={isPass ? '#059669' : '#DC2626'}
                />
                <Text style={[styles.passBadgeText, isPass ? styles.passTextSuccess : styles.passTextDanger]}>
                  {examMarks.result}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Metrics Row */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{examMarks.percentage}%</Text>
              <Text style={styles.metricLbl}>Percentage</Text>
            </View>
            <View style={styles.metricSep} />
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{examMarks.grade || '-'}</Text>
              <Text style={styles.metricLbl}>Grade</Text>
            </View>
            {examMarks.gpa ? (
              <>
                <View style={styles.metricSep} />
                <View style={styles.metricItem}>
                  <Text style={styles.metricVal}>{examMarks.gpa}</Text>
                  <Text style={styles.metricLbl}>GPA</Text>
                </View>
              </>
            ) : null}
            {examMarks.rank && examMarks.rank !== '-1' ? (
              <>
                <View style={styles.metricSep} />
                <View style={styles.metricItem}>
                  <Text style={styles.metricVal}>{examMarks.rank}</Text>
                  <Text style={styles.metricLbl}>Rank</Text>
                </View>
              </>
            ) : null}
          </View>
        </View>

        {/* Section Header */}
        <View style={styles.marksSectionHeader}>
          <Text style={styles.marksSectionTitle}>Subject-wise Results</Text>
          <Text style={styles.marksSectionCount}>{examMarks.subjects.length} Subjects</Text>
        </View>

        {/* Subject Result Cards */}
        {examMarks.subjects.map((sub, idx) => {
          const iconConfig = getSubjectIconConfig(sub.SubjectName || sub.subject);
          const isAbsent = sub.isAbsent || sub.marksObtained === 'AB';

          return (
            <View key={idx} style={styles.subjectResultCard}>
              <View style={[styles.subjectIconTile, { backgroundColor: iconConfig.bgColor }]}>
                <Ionicons name={iconConfig.icon} size={24} color={iconConfig.iconColor} />
              </View>

              <View style={styles.subjectDetailsCol}>
                <Text style={styles.subjectNameText} numberOfLines={1}>
                  {sub.SubjectName || sub.subject}
                </Text>
                <View style={styles.marksPillRow}>
                  <View style={styles.obtainedPill}>
                    <Text style={isAbsent ? styles.absentText : styles.obtainedPillText}>
                      Scored: {sub.marksObtained} / {sub.maxMarks}
                    </Text>
                  </View>
                  {sub.gpa || sub.GradePoint ? (
                    <View style={styles.gpaPill}>
                      <Text style={styles.gpaPillText}>GPA: {sub.gpa || sub.GradePoint}</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <View style={styles.gradeBox}>
                <Text style={styles.gradeBoxVal}>{sub.grade || sub.Grade || '-'}</Text>
                <Text style={styles.gradeBoxLbl}>Grade</Text>
              </View>
            </View>
          );
        })}

        {/* Attendance card */}
        {renderAttendanceCard(examMarks.attendance)}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      {/* Top Header */}
      <ModuleHeader
        title="Examinations"
        rightAction={
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="View term reports"
            onPress={() => navigation.navigate('TermReport')}
            style={{ minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="document-text-outline" size={24} color="#3156C5" />
          </TouchableOpacity>
        }
        onBackPress={() => navigation.goBack()}
      />

      {/* Tab Navigation */}
      {renderTabs()}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#3156C5']} />}
      >
        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadExams} activeOpacity={0.8}>
              <Ionicons name="refresh-outline" size={16} color="#FFFFFF" />
              <Text style={styles.retryBtnText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : loadingExams ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#3156C5" />
            <Text style={styles.loadingText}>Loading examinations...</Text>
          </View>
        ) : exams.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="folder-open-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Exams Found</Text>
            <Text style={styles.emptySub}>There are no examinations scheduled for your class.</Text>
          </View>
        ) : (
          <>
            {renderSelector()}
            {activeTab === 'Schedule' ? renderSchedule() : renderMarks()}
          </>
        )}
      </ScrollView>

      {/* Exam Selection Bottom Sheet Modal */}
      <Modal visible={examDropdownOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setExamDropdownOpen(false)}
          />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Examination</Text>
              <TouchableOpacity onPress={() => setExamDropdownOpen(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={24} color="#17243A" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {exams.map((ex) => (
                <TouchableOpacity
                  key={ex.ExamId}
                  style={[
                    styles.modalOption,
                    selectedExam?.ExamId === ex.ExamId && styles.modalOptionActive,
                  ]}
                  onPress={() => {
                    setSelectedExam(ex);
                    setExamDropdownOpen(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      selectedExam?.ExamId === ex.ExamId && styles.modalOptionTextActive,
                    ]}
                  >
                    {ex.ExamName}
                  </Text>
                  {selectedExam?.ExamId === ex.ExamId && (
                    <Ionicons name="checkmark-circle" size={20} color="#3156C5" />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    padding: 4,
    marginRight: 12,
  },
  headerTitle: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: '#17243A',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E8F0',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
    position: 'relative',
  },
  tabText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: '#526078',
    letterSpacing: 0.3,
  },
  tabTextActive: {
    fontFamily: Fonts.bold,
    color: '#3156C5',
  },
  activeTabIndicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#3156C5',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
    backgroundColor: '#F6F8FC',
    flexGrow: 1,
  },
  selectorWrapper: {
    marginBottom: 20,
  },
  selectorLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: '#334155',
    marginBottom: 8,
  },
  dropdownCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E3E8F0',
    paddingHorizontal: 14,
    paddingVertical: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  dropdownIconTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdownExamTitle: {
    flex: 1,
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: '#17243A',
    marginLeft: 12,
  },
  scheduleContainer: {
    marginBottom: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionTitleCol: {
    flex: 1,
    marginRight: 8,
  },
  sectionMainTitle: {
    fontFamily: Fonts.bold,
    fontSize: 22,
    color: '#17243A',
    letterSpacing: -0.3,
  },
  sectionSubTitle: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: '#526078',
    marginTop: 2,
  },
  totalSubjectsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F4FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  totalSubjectsBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: '#3156C5',
  },
  dateGroupContainer: {
    marginBottom: 20,
  },
  dateHeaderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  dateBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateBannerText: {
    fontFamily: Fonts.semiBold,
    fontSize: 16,
    color: '#17243A',
  },
  dateSubjectBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dateSubjectBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
  },
  timelineGroupWrapper: {
    paddingLeft: 4,
  },
  timelineCardRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 12,
  },
  timelineCol: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginRight: 8,
  },
  timelineLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
  },
  timelineLineFirst: {
    top: 0,
  },
  timelineLineLast: {
    bottom: '50%',
  },
  timelineLineSingle: {
    top: 0,
    bottom: '50%',
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    zIndex: 2,
  },
  subjectCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  subjectIconTile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectDetailsCol: {
    flex: 1,
    marginLeft: 12,
  },
  subjectNameText: {
    fontFamily: Fonts.semiBold,
    fontSize: 16,
    color: '#17243A',
  },
  timePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0F3F9',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  timePillText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#475569',
  },
  datePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0F3F9',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  datePillText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#475569',
  },
  marksBox: {
    backgroundColor: '#F0F4FF',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  marksValueText: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: '#3156C5',
  },
  marksLabelText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#526078',
    marginTop: 1,
  },
  marksTabContainer: {
    marginTop: 4,
  },
  resultSummaryCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    marginBottom: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  resultSummaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  resultExamName: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: '#17243A',
  },
  resultScoreText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: '#526078',
    marginTop: 3,
  },
  resultScoreBold: {
    fontFamily: Fonts.bold,
    color: '#3156C5',
  },
  passBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  passBadgeSuccess: {
    backgroundColor: '#ECFDF5',
  },
  passBadgeDanger: {
    backgroundColor: '#FEF2F2',
  },
  passBadgeText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
  },
  passTextSuccess: {
    color: '#059669',
  },
  passTextDanger: {
    color: '#DC2626',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F6F8FC',
    borderRadius: 12,
    paddingVertical: 12,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricVal: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: '#17243A',
  },
  metricLbl: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#526078',
    marginTop: 2,
  },
  metricSep: {
    width: 1,
    height: 24,
    backgroundColor: '#E3E8F0',
  },
  marksSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  marksSectionTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: '#17243A',
  },
  marksSectionCount: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: '#526078',
  },
  subjectResultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  marksPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  obtainedPill: {
    backgroundColor: '#F0F3F9',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  obtainedPillText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#334155',
  },
  absentText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: '#DC2626',
  },
  gpaPill: {
    backgroundColor: '#F0F4FF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  gpaPillText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#3156C5',
  },
  gradeBox: {
    backgroundColor: '#F0F4FF',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    minWidth: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  gradeBoxVal: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: '#3156C5',
  },
  gradeBoxLbl: {
    fontFamily: Fonts.medium,
    fontSize: 10,
    color: '#526078',
    marginTop: 1,
  },
  attendanceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginTop: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  attendanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  attendanceTitle: {
    fontFamily: Fonts.bold,
    fontSize: 15,
    color: '#17243A',
  },
  attendanceGrid: {
    flexDirection: 'row',
    backgroundColor: '#F6F8FC',
    borderRadius: 12,
    paddingVertical: 12,
  },
  attCol: {
    flex: 1,
    alignItems: 'center',
  },
  attValue: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: '#17243A',
  },
  attLabel: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: '#526078',
    marginTop: 2,
  },
  attDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E3E8F0',
    alignSelf: 'center',
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: '#526078',
    marginTop: 12,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  emptyTitle: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: '#17243A',
    marginTop: 12,
  },
  emptySub: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: '#526078',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: 20,
  },
  errorText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: '#DC2626',
    textAlign: 'center',
    marginTop: 8,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#3156C5',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 12,
  },
  retryBtnText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    flex: 1,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '75%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F3F9',
  },
  modalTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: '#17243A',
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F6F8FC',
  },
  modalOptionActive: {
    backgroundColor: '#F0F4FF',
  },
  modalOptionText: {
    fontFamily: Fonts.medium,
    fontSize: 15,
    color: '#334155',
  },
  modalOptionTextActive: {
    fontFamily: Fonts.bold,
    color: '#3156C5',
  },
});

