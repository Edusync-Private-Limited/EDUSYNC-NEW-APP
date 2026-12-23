import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAttendanceStore } from '../../state/attendanceStore';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import type { AttendanceStudent, AttendanceStatus } from '../../models/attendance';
import { ModuleHeader } from '../../components/ModuleHeader';

type Props = AppScreenProps<'AttendanceMark'>;

function StudentRow({
  student,
  onMark,
}: {
  student: AttendanceStudent;
  onMark: (id: string, status: AttendanceStatus) => void;
}) {
  return (
    <View style={styles.studentRow}>
      {/* Avatar */}
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {student.student_name.charAt(0).toUpperCase()}
        </Text>
      </View>

      {/* Name / Roll */}
      <View style={styles.studentInfo}>
        <Text style={styles.studentName} numberOfLines={1}>
          {student.student_name}
        </Text>
        <Text style={styles.rollNumber}>Roll: {student.roll_number}</Text>
      </View>

      {/* Present / Absent toggle */}
      <View style={styles.statusButtons}>
        <TouchableOpacity
          style={[
            styles.statusBtn,
            styles.presentBtn,
            student.status === 'present' && styles.presentBtnActive,
          ]}
          onPress={() => onMark(student.student_id, 'present')}
          activeOpacity={0.75}
        >
          <Ionicons
            name={student.status === 'present' ? 'checkmark-circle' : 'checkmark-circle-outline'}
            size={18}
            color={student.status === 'present' ? Colors.textInverse : Colors.present}
          />
          <Text
            style={[
              styles.statusBtnText,
              student.status === 'present' && styles.statusBtnTextActive,
            ]}
          >
            P
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.statusBtn,
            styles.absentBtn,
            student.status === 'absent' && styles.absentBtnActive,
          ]}
          onPress={() => onMark(student.student_id, 'absent')}
          activeOpacity={0.75}
        >
          <Ionicons
            name={student.status === 'absent' ? 'close-circle' : 'close-circle-outline'}
            size={18}
            color={student.status === 'absent' ? Colors.textInverse : Colors.absent}
          />
          <Text
            style={[
              styles.statusBtnText,
              styles.absentText,
              student.status === 'absent' && styles.statusBtnTextActive,
            ]}
          >
            A
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function AttendanceMarkScreen({ navigation }: Props) {
  const store = useAttendanceStore();
  const [search, setSearch] = useState('');

  const summary = store.getSummary();

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return store.students;
    const q = search.toLowerCase().trim();
    return store.students.filter(
      (s) =>
        s.student_name.toLowerCase().includes(q) ||
        s.roll_number.toLowerCase().includes(q)
    );
  }, [store.students, search]);

  const handleMarkAll = (status: AttendanceStatus) => {
    Alert.alert(
      `Mark All ${status === 'present' ? 'Present' : 'Absent'}?`,
      `This will mark all ${store.students.length} students as ${status}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: () => store.markAll(status) },
      ]
    );
  };

  const handleReview = () => {
    const { unmarked } = store.getSummary();
    if (unmarked > 0) {
      Alert.alert(
        'Unmarked Students',
        `${unmarked} student(s) are still unmarked. Do you want to continue to review?`,
        [
          { text: 'Go Back', style: 'cancel' },
          { text: 'Continue', onPress: () => navigation.navigate('AttendanceReview') },
        ]
      );
    } else {
      navigation.navigate('AttendanceReview');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Mark Attendance"
        subtitle={`${store.selectedClass?.class_name || ''} - ${store.selectedSection?.section_name || ''} (${store.selectedDate})`}
        onBackPress={() => navigation.goBack()}
      />

      {/* Summary bar */}
      <View style={styles.summaryBar}>
        <View style={[styles.summaryItem, { borderRightWidth: 1, borderColor: Colors.border }]}>
          <Text style={[styles.summaryCount, { color: Colors.present }]}>{summary.present}</Text>
          <Text style={styles.summaryLabel}>Present</Text>
        </View>
        <View style={[styles.summaryItem, { borderRightWidth: 1, borderColor: Colors.border }]}>
          <Text style={[styles.summaryCount, { color: Colors.absent }]}>{summary.absent}</Text>
          <Text style={styles.summaryLabel}>Absent</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryCount, { color: Colors.unmarked }]}>{summary.unmarked}</Text>
          <Text style={styles.summaryLabel}>Unmarked</Text>
        </View>
      </View>

      {/* Bulk actions */}
      <View style={styles.bulkActions}>
        <TouchableOpacity
          style={styles.bulkBtn}
          onPress={() => handleMarkAll('present')}
          activeOpacity={0.8}
        >
          <Ionicons name="checkmark-circle-outline" size={16} color={Colors.present} />
          <Text style={[styles.bulkBtnText, { color: Colors.present }]}>All Present</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.bulkBtn}
          onPress={() => handleMarkAll('absent')}
          activeOpacity={0.8}
        >
          <Ionicons name="close-circle-outline" size={16} color={Colors.absent} />
          <Text style={[styles.bulkBtnText, { color: Colors.absent }]}>All Absent</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.bulkBtn}
          onPress={() => store.resetMarks()}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh-outline" size={16} color={Colors.textSecondary} />
          <Text style={[styles.bulkBtnText, { color: Colors.textSecondary }]}>Reset</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or roll number..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
          clearButtonMode="while-editing"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Student list */}
      <FlatList
        data={filteredStudents}
        keyExtractor={(item) => item.student_id}
        renderItem={({ item }) => (
          <StudentRow student={item} onMark={store.markStudent} />
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={48} color={Colors.textDisabled} />
            <Text style={styles.emptyStateText}>No students found</Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />

      {/* Review button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.reviewButton}
          onPress={handleReview}
          activeOpacity={0.85}
        >
          <Text style={styles.reviewButtonText}>Review & Submit</Text>
          <Ionicons name="arrow-forward" size={20} color={Colors.textInverse} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },

  // Context bar
  contextBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primaryUltraLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.primaryLight,
  },
  contextClass: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  contextDate: {
    fontSize: Typography.size.xs,
    color: Colors.primary,
    fontFamily: Fonts.regular,
  },

  // Summary
  summaryBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  summaryCount: {
    fontSize: Typography.size.xl,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  summaryLabel: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },

  // Bulk actions
  bulkActions: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  bulkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.background,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bulkBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },

  // Search
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    marginHorizontal: Spacing.base,
    marginVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    ...Shadow.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.size.base,
    color: Colors.textPrimary,
    paddingVertical: Spacing.md,
    fontFamily: Fonts.regular,
  },

  // List
  listContent: { paddingHorizontal: Spacing.base, paddingBottom: 100 },
  separator: { height: 1, backgroundColor: Colors.borderLight },

  // Student row
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  studentInfo: { flex: 1 },
  studentName: {
    fontSize: Typography.size.base,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  rollNumber: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  statusButtons: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
  presentBtn: {
    borderColor: Colors.present,
    backgroundColor: Colors.surface,
  },
  presentBtnActive: {
    backgroundColor: Colors.present,
    borderColor: Colors.present,
  },
  absentBtn: {
    borderColor: Colors.absent,
    backgroundColor: Colors.surface,
  },
  absentBtnActive: {
    backgroundColor: Colors.absent,
    borderColor: Colors.absent,
  },
  statusBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.present,
    fontFamily: Fonts.bold,
  },
  absentText: { color: Colors.absent },
  statusBtnTextActive: { color: Colors.textInverse },

  // Empty state
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing['3xl'],
    gap: Spacing.md,
  },
  emptyStateText: {
    fontSize: Typography.size.base,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: Spacing.base,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    ...Shadow.lg,
  },
  reviewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    ...Shadow.md,
  },
  reviewButtonText: {
    fontSize: Typography.size.md,
    fontWeight: '600',
    color: Colors.textInverse,
    fontFamily: Fonts.semiBold,
  },
});
