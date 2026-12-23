import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { useAuthStore } from '../../state/authStore';
import {
  fetchTeacherClasses,
  fetchTeacherSections,
  fetchTeacherStudents,
  TeacherClass,
  TeacherSection,
  TeacherStudent,
} from '../../api/teacherPortal';

export function StudentListScreen({ navigation }: AppScreenProps<'Students'>) {
  const { user } = useAuthStore();

  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [sections, setSections] = useState<TeacherSection[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');

  const [students, setStudents] = useState<TeacherStudent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingStudents, setLoadingStudents] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const partnerId = user?.partner_id || user?.school_id || '0';
  const academicYearId = user?.academic_year_id || '0';

  // Load classes initially
  const loadClasses = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      let classList: TeacherClass[] = [];
      if (user?.teaching_class_ids && user?.teaching_class_names) {
        const ids = user.teaching_class_ids.split(',').map((s: string) => s.trim());
        const names = user.teaching_class_names.split(',').map((s: string) => s.trim());
        classList = ids.map((id: string, idx: number) => ({
          ClassId: id,
          ClassName: names[idx] || `Class ${id}`,
        }));
      }

      if (classList.length === 0) {
        classList = await fetchTeacherClasses(partnerId);
      }

      setClasses(classList);

      if (classList.length > 0) {
        setSelectedClassId(classList[0].ClassId);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load classes.');
    } finally {
      setLoading(false);
    }
  }, [user?.teaching_class_ids, user?.teaching_class_names, partnerId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  // Load sections whenever selectedClassId changes
  useEffect(() => {
    if (!selectedClassId) return;

    let isMounted = true;
    async function loadSections() {
      try {
        const secList = await fetchTeacherSections(selectedClassId, partnerId, academicYearId);
        if (isMounted) {
          setSections(secList);
          if (secList.length > 0) {
            setSelectedSectionId(secList[0].SectionId);
          } else {
            setSelectedSectionId('');
          }
        }
      } catch {
        if (isMounted) {
          setSections([]);
          setSelectedSectionId('');
        }
      }
    }

    loadSections();
    return () => {
      isMounted = false;
    };
  }, [selectedClassId, partnerId, academicYearId]);

  // Load students whenever class or section changes
  const loadStudents = useCallback(async () => {
    if (!selectedClassId || !selectedSectionId) {
      setStudents([]);
      return;
    }

    try {
      setLoadingStudents(true);
      setErrorMsg(null);
      const list = await fetchTeacherStudents(
        selectedClassId,
        selectedSectionId,
        partnerId,
        academicYearId
      );
      setStudents(list);
    } catch (err: any) {
      setStudents([]);
      setErrorMsg(err.message || 'Failed to load students.');
    } finally {
      setLoadingStudents(false);
      setRefreshing(false);
    }
  }, [selectedClassId, selectedSectionId, partnerId, academicYearId]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const onRefresh = () => {
    setRefreshing(true);
    loadStudents();
  };

  const currentClassName =
    classes.find((c) => c.ClassId === selectedClassId)?.ClassName || '';
  const currentSectionName =
    sections.find((s) => s.SectionId === selectedSectionId)?.SectionName || '';

  const filteredStudents = students.filter((s) => {
    const q = search.toLowerCase();
    const nameMatch = (s.StudentName || '').toLowerCase().includes(q);
    const rollMatch = (s.RollNo || '').includes(q);
    const admMatch = (s.AdmissionNo || s.EnrollNo || '').toLowerCase().includes(q);
    return nameMatch || rollMatch || admMatch;
  });

  const renderStudentItem = ({ item }: { item: TeacherStudent }) => {
    const initial = (item.StudentName || 'S').trim().charAt(0).toUpperCase();

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.7}
        onPress={() =>
          navigation.navigate('StudentProfile', {
            studentId: item.UserID,
            studentData: {
              ...item,
              className: currentClassName,
              section: currentSectionName,
            },
          })
        }
      >
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.headerInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.nameText} numberOfLines={1}>
                {item.StudentName}
              </Text>
              {item.RollNo ? (
                <View style={styles.rollBadge}>
                  <Text style={styles.rollText}>Roll #{item.RollNo}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.subText}>
              {currentClassName}
              {currentSectionName ? ` - Sec ${currentSectionName}` : ''}
              {item.AdmissionNo || item.EnrollNo ? ` · ${item.AdmissionNo || item.EnrollNo}` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textDisabled} />
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer} edges={['bottom']}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading student roster...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Student Directory"
        onBackPress={() => navigation.goBack()}
      />
      {/* Class Selector Bar */}
      <View style={styles.filterSection}>
        <Text style={styles.filterLabel}>Select Class:</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {classes.map((cls) => {
            const isSelected = cls.ClassId === selectedClassId;
            return (
              <TouchableOpacity
                key={cls.ClassId}
                style={[styles.chip, isSelected && styles.chipActive]}
                onPress={() => setSelectedClassId(cls.ClassId)}
              >
                <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                  {cls.ClassName}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {sections.length > 1 && (
          <>
            <Text style={[styles.filterLabel, { marginTop: Spacing.xs }]}>Select Section:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {sections.map((sec) => {
                const isSelected = sec.SectionId === selectedSectionId;
                return (
                  <TouchableOpacity
                    key={sec.SectionId}
                    style={[styles.chip, isSelected && styles.chipActive]}
                    onPress={() => setSelectedSectionId(sec.SectionId)}
                  >
                    <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                      Sec {sec.SectionName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by student name or roll #..."
            placeholderTextColor={Colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.countText}>
          {filteredStudents.length} {filteredStudents.length === 1 ? 'Student' : 'Students'}
        </Text>
      </View>

      {/* List */}
      {loadingStudents && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching enrolled students...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={(item, index) => item.UserID || `${index}`}
          renderItem={renderStudentItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={48} color={Colors.textDisabled} />
              <Text style={styles.emptyTitle}>
                {errorMsg ? 'Unable to load students' : 'No students found'}
              </Text>
              <Text style={styles.emptySub}>
                {errorMsg
                  ? errorMsg
                  : search
                  ? 'No students match your search query.'
                  : 'No students enrolled in this class and section.'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.sm,
    fontSize: Typography.size.sm,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  filterSection: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filterLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
    fontFamily: Fonts.semiBold,
  },
  chipRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  chipTextActive: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  searchContainer: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    padding: 0,
    fontFamily: Fonts.regular,
  },
  countText: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  listContent: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  card: {
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  headerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  nameText: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
    fontFamily: Fonts.bold,
  },
  rollBadge: {
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  rollText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  subText: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing['3xl'],
  },
  emptyTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    fontFamily: Fonts.bold,
  },
  emptySub: {
    fontSize: Typography.size.sm,
    color: Colors.textMuted,
    marginTop: Spacing.xs,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
    fontFamily: Fonts.regular,
  },
});
