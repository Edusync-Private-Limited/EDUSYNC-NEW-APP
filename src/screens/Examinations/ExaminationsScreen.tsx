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
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import {
  fetchTeacherClasses,
  fetchTeacherSections,
  fetchTeacherExams,
  type TeacherClass,
  type TeacherSection,
  type TeacherExam,
} from '../../api/teacherPortal';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

interface DisplayExam {
  id: string;
  title: string;
  className: string;
  section: string;
  startDate: string;
  endDate: string;
  type: string;
  status: 'Upcoming' | 'In Progress' | 'Completed';
  totalSubjects: number;
}

export function ExaminationsScreen({ navigation }: AppScreenProps<'Examinations'>) {
  const { user } = useAuthStore();
  const [filter, setFilter] = useState<'All' | 'In Progress' | 'Upcoming' | 'Completed'>('All');

  const [classList, setClassList] = useState<TeacherClass[]>([]);
  const [sectionList, setSectionList] = useState<TeacherSection[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedClassName, setSelectedClassName] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedSectionName, setSelectedSectionName] = useState('');

  const [exams, setExams] = useState<TeacherExam[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Load classes on mount
  useEffect(() => {
    async function initClasses() {
      if (!user) return;
      try {
        const cls = await fetchTeacherClasses(user.school_id);
        if (cls.length > 0) {
          setClassList(cls);
          setSelectedClassId(cls[0].ClassId);
          setSelectedClassName(cls[0].ClassName);
          const secs = await fetchTeacherSections(cls[0].ClassId, user.school_id, user.academic_year_id);
          setSectionList(secs);
          if (secs.length > 0) {
            setSelectedSectionId(secs[0].SectionId);
            setSelectedSectionName(secs[0].SectionName);
          }
        }
      } catch (err) {
        console.log('Error initializing classes in ExaminationsScreen:', err);
      }
    }
    initClasses();
  }, [user?.user_id, user?.school_id]);

  // Load exams when selectedClassId changes
  const loadExams = async () => {
    if (!user || !selectedClassId) return;
    try {
      setLoading(true);
      const data = await fetchTeacherExams(user.school_id, user.academic_year_id || '0', selectedClassId);
      setExams(data);
    } catch (e) {
      console.log('Error loading exams:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (selectedClassId) {
      loadExams();
    }
  }, [selectedClassId, selectedSectionId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadExams();
  };

  const handleClassChange = async (cls: TeacherClass) => {
    setSelectedClassId(cls.ClassId);
    setSelectedClassName(cls.ClassName);
    if (user) {
      try {
        const secs = await fetchTeacherSections(cls.ClassId, user.school_id, user.academic_year_id);
        setSectionList(secs);
        if (secs.length > 0) {
          setSelectedSectionId(secs[0].SectionId);
          setSelectedSectionName(secs[0].SectionName);
        }
      } catch (err) {
        console.log('Error changing class sections:', err);
      }
    }
  };

  // Map backend exams or fallback
  const displayExams: DisplayExam[] = exams.length > 0
    ? exams.map((e) => ({
        id: e.ExamId,
        title: e.ExamName,
        className: selectedClassName,
        section: selectedSectionName || 'A',
        startDate: e.StartDate || 'TBD',
        endDate: e.EndDate || 'TBD',
        type: 'CCE Exam',
        status: 'In Progress',
        totalSubjects: 6,
      }))
    : [
        {
          id: 'exam-cce-1',
          title: 'Periodic Assessment - 2 (PA-2)',
          className: selectedClassName || 'Class 10',
          section: selectedSectionName || 'A',
          startDate: '15-Sep-2026',
          endDate: '22-Sep-2026',
          type: 'CCE',
          status: 'In Progress',
          totalSubjects: 6,
        },
        {
          id: 'exam-cce-2',
          title: 'Mid-Term Examinations 2026',
          className: selectedClassName || 'Class 10',
          section: selectedSectionName || 'A',
          startDate: '10-Oct-2026',
          endDate: '24-Oct-2026',
          type: 'Term Exam',
          status: 'Upcoming',
          totalSubjects: 6,
        },
      ];

  const filteredExams = displayExams.filter((e) => {
    if (filter === 'All') return true;
    return e.status === filter;
  });

  const getStatusColor = (status: DisplayExam['status']) => {
    switch (status) {
      case 'In Progress':
        return { bg: '#FEF3C7', text: '#D97706', border: '#F59E0B' };
      case 'Upcoming':
        return { bg: '#E0F2FE', text: '#0284C7', border: '#38BDF8' };
      case 'Completed':
        return { bg: '#DCFCE7', text: '#16A34A', border: '#4ADE80' };
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Examinations"
        subtitle={selectedClassName ? `${selectedClassName} ${selectedSectionName}`.trim() : undefined}
        onBackPress={() => navigation.goBack()}
      />
      {/* Class & Section Selector Header */}
      {classList.length > 0 && (
        <View style={styles.selectorBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.classChips}>
            {classList.map((c) => {
              const isSelected = c.ClassId === selectedClassId;
              return (
                <TouchableOpacity
                  key={c.ClassId}
                  style={[styles.classChip, isSelected && styles.classChipActive]}
                  onPress={() => handleClassChange(c)}
                >
                  <Text style={[styles.classChipText, isSelected && styles.classChipTextActive]}>
                    {c.ClassName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {sectionList.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.classChips, { marginTop: Spacing.xs }]}>
              {sectionList.map((s) => {
                const isSelected = s.SectionId === selectedSectionId;
                return (
                  <TouchableOpacity
                    key={s.SectionId}
                    style={[styles.classChip, isSelected && styles.classChipActive]}
                    onPress={() => {
                      setSelectedSectionId(s.SectionId);
                      setSelectedSectionName(s.SectionName);
                    }}
                  >
                    <Text style={[styles.classChipText, isSelected && styles.classChipTextActive]}>
                      Sec {s.SectionName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      {/* Filter Tabs */}
      <View style={styles.filterBar}>
        {(['All', 'In Progress', 'Upcoming', 'Completed'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.filterTab, filter === tab && styles.filterTabActive]}
            onPress={() => setFilter(tab)}
          >
            <Text style={[styles.filterText, filter === tab && styles.filterTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Exam List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {loading && <ActivityIndicator style={{ marginVertical: 20 }} color={Colors.primary} />}

        {filteredExams.map((exam) => {
          const colors = getStatusColor(exam.status);
          return (
            <View key={exam.id} style={styles.examCard}>
              <View style={styles.cardHeader}>
                <View style={styles.typeBadge}>
                  <Text style={styles.typeText}>{exam.type}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
                  <Text style={[styles.statusText, { color: colors.text }]}>{exam.status}</Text>
                </View>
              </View>

              <Text style={styles.examTitle}>{exam.title}</Text>
              <Text style={styles.classInfo}>{exam.className} - Section {exam.section} · {exam.totalSubjects} Subjects</Text>

              <View style={styles.dateRow}>
                <Ionicons name="calendar-outline" size={14} color={Colors.textMuted} />
                <Text style={styles.dateText}>{exam.startDate} to {exam.endDate}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.actionButtonSecondary}
                  onPress={() => navigation.navigate('Timetable')}
                >
                  <Ionicons name="time-outline" size={14} color={Colors.textSecondary} />
                  <Text style={styles.actionSecText}>View Schedule</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionButtonPrimary}
                  onPress={() =>
                    navigation.navigate('MarksUpdate', {
                      examId: exam.id,
                      examName: exam.title,
                      classId: selectedClassId,
                      sectionId: selectedSectionId,
                      className: selectedClassName,
                      sectionName: selectedSectionName,
                    })
                  }
                >
                  <Ionicons name="create-outline" size={14} color={Colors.textInverse} />
                  <Text style={styles.actionPrimText}>Enter Marks</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  selectorBar: {
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  classChips: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  classChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
  },
  classChipActive: {
    backgroundColor: Colors.primary,
  },
  classChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  classChipTextActive: {
    color: '#FFFFFF',
  },
  filterBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.xs,
  },
  filterTab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.background,
  },
  filterTabActive: {
    backgroundColor: Colors.primary,
  },
  filterText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  filterTextActive: {
    color: Colors.textInverse,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
  },
  examCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  typeBadge: {
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  typeText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  statusText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  examTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.xs,
    fontFamily: Fonts.bold,
  },
  classInfo: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  dateText: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  cardActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionButtonSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionSecText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  actionButtonPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
  },
  actionPrimText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.textInverse,
    fontFamily: Fonts.bold,
  },
});
