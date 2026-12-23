import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAttendanceStore } from '../../state/attendanceStore';
import { submitAttendance } from '../../api/attendance';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

type Props = AppScreenProps<'AttendanceReview'>;

export function AttendanceReviewScreen({ navigation }: Props) {
  const store = useAttendanceStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const summary = store.getSummary();
  const absentStudents = store.students.filter((s) => s.status === 'absent');
  const unmarkedStudents = store.students.filter((s) => s.status === 'unmarked');

  const handleSubmit = async () => {
    if (unmarkedStudents.length > 0) {
      Alert.alert(
        'Unmarked Students',
        `${unmarkedStudents.length} student(s) are still unmarked. Please mark them before submitting.`,
        [{ text: 'OK' }]
      );
      return;
    }

    Alert.alert(
      'Confirm Submission',
      `Submit attendance for ${store.selectedClass?.class_name} — ${store.selectedSection?.section_name}?\n\nPresent: ${summary.present}  |  Absent: ${summary.absent}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          style: 'default',
          onPress: async () => {
            try {
              setIsSubmitting(true);
              setSubmitError(null);

              // Build payload — VERIFY all field names with backend
              const payload = {
                class_id: store.selectedClass!.class_id,
                section_id: store.selectedSection!.section_id,
                date: store.selectedDate,
                records: store.students.map((s) => ({
                  student_id: s.student_id,
                  status: s.status,
                })),
              };

              await submitAttendance(payload);

              Alert.alert(
                '✅ Attendance Submitted',
                `Attendance for ${store.selectedClass?.class_name} has been saved successfully.`,
                [
                  {
                    text: 'Done',
                    onPress: () => {
                      store.resetAttendanceSession();
                      navigation.navigate('TeacherDashboard' as any);
                    },
                  },
                ]
              );
            } catch (err: any) {
              setSubmitError(err.message || 'Failed to submit attendance. Please try again.');
            } finally {
              setIsSubmitting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Review & Submit"
        subtitle={`${store.selectedClass?.class_name || ''} - ${store.selectedSection?.section_name || ''}`}
        onBackPress={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Context */}
        <View style={styles.contextCard}>
          <View style={styles.contextRow}>
            <Ionicons name="school-outline" size={18} color={Colors.primary} />
            <Text style={styles.contextText}>
              {store.selectedClass?.class_name} — {store.selectedSection?.section_name}
            </Text>
          </View>
          <View style={styles.contextRow}>
            <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
            <Text style={styles.contextText}>{store.selectedDate}</Text>
          </View>
        </View>

        {/* Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <View style={styles.summaryGrid}>
            <View style={[styles.summaryBox, { backgroundColor: Colors.presentLight }]}>
              <Ionicons name="checkmark-circle" size={28} color={Colors.present} />
              <Text style={[styles.summaryCount, { color: Colors.present }]}>
                {summary.present}
              </Text>
              <Text style={styles.summaryLabel}>Present</Text>
            </View>
            <View style={[styles.summaryBox, { backgroundColor: Colors.absentLight }]}>
              <Ionicons name="close-circle" size={28} color={Colors.absent} />
              <Text style={[styles.summaryCount, { color: Colors.absent }]}>
                {summary.absent}
              </Text>
              <Text style={styles.summaryLabel}>Absent</Text>
            </View>
            {summary.unmarked > 0 && (
              <View style={[styles.summaryBox, { backgroundColor: Colors.unmarkedLight }]}>
                <Ionicons name="help-circle" size={28} color={Colors.unmarked} />
                <Text style={[styles.summaryCount, { color: Colors.unmarked }]}>
                  {summary.unmarked}
                </Text>
                <Text style={styles.summaryLabel}>Unmarked</Text>
              </View>
            )}
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Students</Text>
            <Text style={styles.totalValue}>{summary.total}</Text>
          </View>
        </View>

        {/* Absent list */}
        {absentStudents.length > 0 && (
          <View style={styles.listCard}>
            <View style={styles.listCardHeader}>
              <Ionicons name="close-circle" size={18} color={Colors.absent} />
              <Text style={[styles.sectionTitle, { color: Colors.absent }]}>
                Absent ({absentStudents.length})
              </Text>
            </View>
            {absentStudents.map((s) => (
              <View key={s.student_id} style={styles.studentListItem}>
                <View style={[styles.statusDot, { backgroundColor: Colors.absent }]} />
                <Text style={styles.studentListName}>{s.student_name}</Text>
                <Text style={styles.studentListRoll}>Roll: {s.roll_number}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Unmarked warning */}
        {unmarkedStudents.length > 0 && (
          <View style={styles.warningCard}>
            <View style={styles.listCardHeader}>
              <Ionicons name="warning" size={18} color={Colors.warning} />
              <Text style={[styles.sectionTitle, { color: Colors.warning }]}>
                Unmarked ({unmarkedStudents.length}) — Cannot Submit
              </Text>
            </View>
            {unmarkedStudents.map((s) => (
              <View key={s.student_id} style={styles.studentListItem}>
                <View style={[styles.statusDot, { backgroundColor: Colors.unmarked }]} />
                <Text style={styles.studentListName}>{s.student_name}</Text>
                <Text style={styles.studentListRoll}>Roll: {s.roll_number}</Text>
              </View>
            ))}
            <TouchableOpacity
              style={styles.goBackBtn}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={16} color={Colors.warning} />
              <Text style={styles.goBackText}>Go back and mark these students</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Submit error */}
        {submitError && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color={Colors.error} />
            <Text style={styles.errorText}>{submitError}</Text>
          </View>
        )}
      </ScrollView>

      {/* Footer buttons */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => navigation.goBack()}
          disabled={isSubmitting}
        >
          <Ionicons name="pencil-outline" size={18} color={Colors.primary} />
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.submitButton,
            (isSubmitting || unmarkedStudents.length > 0) && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={isSubmitting || unmarkedStudents.length > 0}
          activeOpacity={0.85}
        >
          {isSubmitting ? (
            <ActivityIndicator color={Colors.textInverse} />
          ) : (
            <>
              <Ionicons name="cloud-upload-outline" size={20} color={Colors.textInverse} />
              <Text style={styles.submitButtonText}>Confirm & Submit</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.base, paddingBottom: 100 },

  // Context card
  contextCard: {
    backgroundColor: Colors.primaryUltraLight,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  contextText: {
    fontSize: Typography.size.sm,
    color: Colors.primary,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },

  // Summary card
  summaryCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  sectionTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
    fontFamily: Fonts.bold,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  summaryBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    gap: Spacing.xs,
  },
  summaryCount: {
    fontSize: Typography.size.xl,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  summaryLabel: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  totalLabel: {
    fontSize: Typography.size.sm,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  totalValue: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },

  // List cards
  listCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  warningCard: {
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  listCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  studentListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: Spacing.sm,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  studentListName: {
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    flex: 1,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  studentListRoll: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  goBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.warning,
  },
  goBackText: {
    fontSize: Typography.size.sm,
    color: Colors.warning,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },

  // Error
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.errorLight,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  errorText: { flex: 1, fontSize: Typography.size.sm, color: Colors.error, fontFamily: Fonts.regular },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.base,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    ...Shadow.lg,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xs,
  },
  editButtonText: {
    fontSize: Typography.size.base,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  submitButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    ...Shadow.md,
  },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: {
    fontSize: Typography.size.base,
    fontWeight: '600',
    color: Colors.textInverse,
    fontFamily: Fonts.semiBold,
  },
});
