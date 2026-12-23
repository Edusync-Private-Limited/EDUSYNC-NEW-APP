import React, { useEffect, useState } from 'react';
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
import { getClasses, getSections, getStudentsForAttendance } from '../../api/attendance';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import type { Class } from '../../models/attendance';
import { ModuleHeader } from '../../components/ModuleHeader';

type Props = AppScreenProps<'AttendanceHome'>;

export function AttendanceHomeScreen({ navigation }: Props) {
  const store = useAttendanceStore();
  const [showClassPicker, setShowClassPicker] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);

  // Load classes on mount
  useEffect(() => {
    loadClasses();
    // Set today's date
    const d = new Date();
    store.setSelectedDate(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    );
  }, []);

  async function loadClasses() {
    try {
      store.setLoadingClasses(true);
      store.setLoadError(null);
      const classes = await getClasses();
      store.setClasses(classes);
    } catch (err: any) {
      store.setLoadError(err.message);
    } finally {
      store.setLoadingClasses(false);
    }
  }

  async function handleClassSelect(cls: Class) {
    store.setSelectedClass(cls);
    setShowClassPicker(false);
    try {
      store.setLoadingSections(true);
      const sections = await getSections(cls.class_id);
      store.setSections(sections);
    } catch (err: any) {
      Alert.alert('Error', 'Failed to load sections: ' + err.message);
    } finally {
      store.setLoadingSections(false);
    }
  }

  async function handleLoadStudents() {
    if (!store.selectedClass) {
      Alert.alert('Select Class', 'Please select a class first.');
      return;
    }
    if (!store.selectedSection) {
      Alert.alert('Select Section', 'Please select a section first.');
      return;
    }
    try {
      store.setLoadingStudents(true);
      store.setLoadError(null);
      const students = await getStudentsForAttendance(
        store.selectedClass.class_id,
        store.selectedSection.section_id,
        store.selectedDate
      );
      store.setStudents(students);
      navigation.navigate('AttendanceMark');
    } catch (err: any) {
      store.setLoadError(err.message);
    } finally {
      store.setLoadingStudents(false);
    }
  }

  const todayDisplay = (() => {
    const d = new Date();
    return d.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  })();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Mark Attendance"
        onBackPress={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Date card */}
        <View style={styles.dateCard}>
          <Ionicons name="calendar" size={20} color={Colors.primary} />
          <View style={styles.dateInfo}>
            <Text style={styles.dateLabel}>Date</Text>
            <Text style={styles.dateValue}>{todayDisplay}</Text>
          </View>
        </View>

        {/* Error */}
        {store.loadError && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning-outline" size={16} color={Colors.error} />
            <Text style={styles.errorText}>{store.loadError}</Text>
            <TouchableOpacity onPress={loadClasses}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Class selector */}
        <View style={styles.selectorSection}>
          <Text style={styles.selectorLabel}>Class</Text>
          <TouchableOpacity
            style={styles.selector}
            onPress={() => setShowClassPicker(!showClassPicker)}
            disabled={store.isLoadingClasses}
          >
            {store.isLoadingClasses ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Text
                  style={[
                    styles.selectorText,
                    !store.selectedClass && styles.selectorPlaceholder,
                  ]}
                >
                  {store.selectedClass?.class_name ?? 'Select Class'}
                </Text>
                <Ionicons
                  name={showClassPicker ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={Colors.textMuted}
                />
              </>
            )}
          </TouchableOpacity>

          {showClassPicker && store.classes.length > 0 && (
            <View style={styles.pickerDropdown}>
              {store.classes.map((cls) => (
                <TouchableOpacity
                  key={cls.class_id}
                  style={[
                    styles.pickerItem,
                    store.selectedClass?.class_id === cls.class_id && styles.pickerItemActive,
                  ]}
                  onPress={() => handleClassSelect(cls)}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      store.selectedClass?.class_id === cls.class_id && styles.pickerItemTextActive,
                    ]}
                  >
                    {cls.class_name}
                  </Text>
                  {store.selectedClass?.class_id === cls.class_id && (
                    <Ionicons name="checkmark" size={16} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}

          {showClassPicker && store.classes.length === 0 && !store.isLoadingClasses && (
            <View style={styles.emptyPicker}>
              <Text style={styles.emptyPickerText}>No classes available</Text>
            </View>
          )}
        </View>

        {/* Section selector */}
        <View style={styles.selectorSection}>
          <Text style={styles.selectorLabel}>Section</Text>
          <TouchableOpacity
            style={[styles.selector, !store.selectedClass && styles.selectorDisabled]}
            onPress={() => store.selectedClass && setShowSectionPicker(!showSectionPicker)}
            disabled={!store.selectedClass || store.isLoadingSections}
          >
            {store.isLoadingSections ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Text
                  style={[
                    styles.selectorText,
                    (!store.selectedSection || !store.selectedClass) && styles.selectorPlaceholder,
                  ]}
                >
                  {store.selectedSection?.section_name ?? 'Select Section'}
                </Text>
                <Ionicons
                  name={showSectionPicker ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={Colors.textMuted}
                />
              </>
            )}
          </TouchableOpacity>

          {showSectionPicker && store.sections.length > 0 && (
            <View style={styles.pickerDropdown}>
              {store.sections.map((sec) => (
                <TouchableOpacity
                  key={sec.section_id}
                  style={[
                    styles.pickerItem,
                    store.selectedSection?.section_id === sec.section_id && styles.pickerItemActive,
                  ]}
                  onPress={() => {
                    store.setSelectedSection(sec);
                    setShowSectionPicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      store.selectedSection?.section_id === sec.section_id && styles.pickerItemTextActive,
                    ]}
                  >
                    {sec.section_name}
                  </Text>
                  {store.selectedSection?.section_id === sec.section_id && (
                    <Ionicons name="checkmark" size={16} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Info card */}
        <View style={styles.infoCard}>
          <Ionicons name="information-circle-outline" size={18} color={Colors.info} />
          <Text style={styles.infoText}>
            Attendance for today will be pre-filled if already submitted.
          </Text>
        </View>

        {/* Load Students Button */}
        <TouchableOpacity
          style={[
            styles.loadButton,
            (!store.selectedClass || !store.selectedSection || store.isLoadingStudents) &&
              styles.loadButtonDisabled,
          ]}
          onPress={handleLoadStudents}
          disabled={!store.selectedClass || !store.selectedSection || store.isLoadingStudents}
          activeOpacity={0.85}
        >
          {store.isLoadingStudents ? (
            <ActivityIndicator color={Colors.textInverse} />
          ) : (
            <>
              <Ionicons name="people-outline" size={20} color={Colors.textInverse} />
              <Text style={styles.loadButtonText}>Load Students</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.base, paddingBottom: Spacing['3xl'] },

  // Date card
  dateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryUltraLight,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  dateInfo: { flex: 1 },
  dateLabel: { fontSize: Typography.size.xs, color: Colors.primary, fontWeight: '500', fontFamily: Fonts.medium },
  dateValue: { fontSize: Typography.size.base, color: Colors.textPrimary, fontWeight: '600', fontFamily: Fonts.semiBold },

  // Error
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.errorLight,
    borderRadius: Radius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  errorText: { flex: 1, fontSize: Typography.size.sm, color: Colors.error, fontFamily: Fonts.regular },
  retryText: { fontSize: Typography.size.sm, color: Colors.error, fontWeight: '700', fontFamily: Fonts.bold },

  // Selectors
  selectorSection: { marginBottom: Spacing.md },
  selectorLabel: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
    fontFamily: Fonts.semiBold,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: 52,
  },
  selectorDisabled: { opacity: 0.5 },
  selectorText: { fontSize: Typography.size.base, color: Colors.textPrimary, fontWeight: '500', fontFamily: Fonts.medium },
  selectorPlaceholder: { color: Colors.textMuted, fontWeight: '400', fontFamily: Fonts.regular },

  // Dropdown
  pickerDropdown: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.xs,
    ...Shadow.md,
    maxHeight: 240,
    overflow: 'hidden',
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pickerItemActive: { backgroundColor: Colors.primaryUltraLight },
  pickerItemText: { fontSize: Typography.size.base, color: Colors.textPrimary, fontFamily: Fonts.regular },
  pickerItemTextActive: { color: Colors.primary, fontWeight: '600', fontFamily: Fonts.semiBold },
  emptyPicker: { padding: Spacing.md, alignItems: 'center' },
  emptyPickerText: { fontSize: Typography.size.sm, color: Colors.textMuted, fontFamily: Fonts.regular },

  // Info
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.infoLight,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  infoText: {
    flex: 1,
    fontSize: Typography.size.sm,
    color: Colors.info,
    lineHeight: 18,
    fontFamily: Fonts.regular,
  },

  // Load button
  loadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    minHeight: 52,
    ...Shadow.md,
  },
  loadButtonDisabled: { opacity: 0.5 },
  loadButtonText: {
    fontSize: Typography.size.md,
    fontWeight: '600',
    color: Colors.textInverse,
    fontFamily: Fonts.semiBold,
  },
});
