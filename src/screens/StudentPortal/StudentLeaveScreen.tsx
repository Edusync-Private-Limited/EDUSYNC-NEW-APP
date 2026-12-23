import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

interface StudentLeaveApp {
  id: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  category: string;
  status: 'Approved' | 'Pending' | 'Rejected';
  approverRemarks?: string;
}

const LEAVE_HISTORY: StudentLeaveApp[] = [
  {
    id: '1',
    startDate: '27-Aug-2026',
    endDate: '27-Aug-2026',
    days: 1,
    reason: 'Mild viral fever and doctor recommended 1 day home rest.',
    category: 'Medical / Sickness',
    status: 'Approved',
    approverRemarks: 'Approved by Class Teacher K. S. Rao. Please collect notes from roll #02.',
  },
  {
    id: '2',
    startDate: '12-Jul-2026',
    endDate: '13-Jul-2026',
    days: 2,
    reason: 'Attending cousin sister wedding ceremony in Vijayawada.',
    category: 'Family Function',
    status: 'Approved',
    approverRemarks: 'Approved by K. S. Rao.',
  },
];

export function StudentLeaveScreen({ navigation }: AppScreenProps<'StudentLeave'>) {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'apply' | 'history'>('apply');
  const [history, setHistory] = useState<StudentLeaveApp[]>(LEAVE_HISTORY);

  // Form State
  const [category, setCategory] = useState('Medical / Sickness');
  const [startDate, setStartDate] = useState('08-Sep-2026');
  const [endDate, setEndDate] = useState('08-Sep-2026');
  const [reason, setReason] = useState('');

  const categories = ['Medical / Sickness', 'Family Function', 'Urgent Travel', 'Other'];

  const handleApply = () => {
    if (!reason.trim()) {
      Alert.alert('Reason Required', 'Please enter a valid reason for the leave application.');
      return;
    }

    const newApp: StudentLeaveApp = {
      id: `app-${Date.now()}`,
      startDate,
      endDate,
      days: 1,
      reason: reason.trim(),
      category,
      status: 'Pending',
    };

    setHistory([newApp, ...history]);
    setActiveTab('history');
    Alert.alert('Application Submitted', 'Your leave letter has been dispatched to your class teacher.', [
      { text: 'OK' },
    ]);
    setReason('');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Leave Applications"
        onBackPress={() => navigation.goBack()}
      />
      {/* Teacher Addressee Card */}
      <View style={styles.headerInfo}>
        <View style={styles.teacherBadge}>
          <Ionicons name="school-outline" size={18} color={Colors.primary} />
          <Text style={styles.teacherText}>Class: {user?.class_name ? `Class ${user.class_name} - ${user.section_name || ''}` : 'School'}</Text>
        </View>
        <Text style={styles.studentLabel}>Student: {user?.name || 'Student'} (Adm: {user?.admission_no || user?.enrollment_no || user?.user_id || 'N/A'})</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'apply' && styles.tabBtnActive]}
          onPress={() => setActiveTab('apply')}
        >
          <Text style={[styles.tabText, activeTab === 'apply' && styles.tabTextActive]}>
            New Leave Letter
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
            Leave History ({history.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'apply' ? (
          <View style={styles.formCard}>
            <Text style={styles.inputLabel}>Reason Category</Text>
            <View style={styles.chipsWrap}>
              {categories.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[styles.chip, category === c && styles.chipActive]}
                  onPress={() => setCategory(c)}
                >
                  <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.dateRow}>
              <View style={styles.dateCol}>
                <Text style={styles.inputLabel}>From Date</Text>
                <View style={styles.dateInput}>
                  <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
                  <TextInput
                    style={styles.dateText}
                    value={startDate}
                    onChangeText={setStartDate}
                  />
                </View>
              </View>

              <View style={styles.dateCol}>
                <Text style={styles.inputLabel}>To Date</Text>
                <View style={styles.dateInput}>
                  <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
                  <TextInput
                    style={styles.dateText}
                    value={endDate}
                    onChangeText={setEndDate}
                  />
                </View>
              </View>
            </View>

            <Text style={styles.inputLabel}>Reason / Application Details</Text>
            <TextInput
              style={styles.textArea}
              placeholder="Explain reason to class teacher (e.g. suffering from fever, attending wedding)..."
              multiline
              numberOfLines={4}
              value={reason}
              onChangeText={setReason}
            />

            <TouchableOpacity style={styles.submitBtn} onPress={handleApply}>
              <Ionicons name="send" size={16} color={Colors.textInverse} />
              <Text style={styles.submitBtnText}>Send to Class Teacher</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.historyWrap}>
            {history.map((item) => {
              const isApproved = item.status === 'Approved';
              const isPending = item.status === 'Pending';
              return (
                <View key={item.id} style={styles.historyCard}>
                  <View style={styles.historyTop}>
                    <Text style={styles.historyCat}>{item.category}</Text>
                    <View
                      style={[
                        styles.badge,
                        isApproved ? styles.badgeApproved : isPending ? styles.badgePending : styles.badgeRejected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          isApproved ? styles.textApproved : isPending ? styles.textPending : styles.textRejected,
                        ]}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.historyDates}>
                    {item.startDate} to {item.endDate} ({item.days} Day)
                  </Text>

                  <Text style={styles.historyReason}>"{item.reason}"</Text>

                  {item.approverRemarks && (
                    <View style={styles.remarksBox}>
                      <Ionicons name="chatbox-ellipses-outline" size={14} color={Colors.primary} />
                      <Text style={styles.remarksText}>{item.approverRemarks}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerInfo: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    marginHorizontal: Spacing.base,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  teacherBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  teacherText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  studentLabel: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.sm,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderRadius: Radius.md,
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  tabTextActive: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
  },
  formCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  inputLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
    marginTop: Spacing.xs,
    fontFamily: Fonts.bold,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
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
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  chipText: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  chipTextActive: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  dateRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  dateCol: {
    flex: 1,
  },
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  dateText: {
    flex: 1,
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  textArea: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    height: 90,
    textAlignVertical: 'top',
    marginBottom: Spacing.lg,
    fontFamily: Fonts.regular,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: '#0284C7',
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
  },
  submitBtnText: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontSize: Typography.size.sm,
    fontFamily: Fonts.bold,
  },
  historyWrap: {
    gap: Spacing.sm,
  },
  historyCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  historyCat: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  badgeApproved: { backgroundColor: '#DCFCE7' },
  badgePending: { backgroundColor: '#FEF3C7' },
  badgeRejected: { backgroundColor: '#FEE2E2' },
  badgeText: { fontSize: Typography.size.xs, fontWeight: '700', fontFamily: Fonts.bold },
  textApproved: { color: '#16A34A' },
  textPending: { color: '#D97706' },
  textRejected: { color: '#DC2626' },
  historyDates: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginBottom: 4,
    fontFamily: Fonts.regular,
  },
  historyReason: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    marginBottom: Spacing.xs,
    fontFamily: Fonts.regular,
  },
  remarksBox: {
    flexDirection: 'row',
    gap: Spacing.xs,
    backgroundColor: Colors.primaryUltraLight,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    marginTop: Spacing.xs,
  },
  remarksText: {
    fontSize: Typography.size.xs,
    color: Colors.primary,
    flex: 1,
    fontFamily: Fonts.regular,
  },
});
