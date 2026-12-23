import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

import { useAuthStore } from '../../state/authStore';
import { fetchClassWiseFeeDues, ClassFeeDueRecord } from '../../api/teacherPortal';

export type StudentFeeRecord = ClassFeeDueRecord;

export function FeesScreen({ navigation }: AppScreenProps<'Fees'>) {
  const { user } = useAuthStore();
  const [filter, setFilter] = useState<'All' | 'Overdue' | 'Partial' | 'Paid'>('All');
  const [loading, setLoading] = useState(true);
  const [feeList, setFeeList] = useState<StudentFeeRecord[]>([]);

  const loadFees = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const partnerId = user.school_id || user.partner_id || '0';
      const classId = user.class_id || '0';
      const sectionId = user.section_id || '0';
      const acYearId = user.academic_year_id || '0';

      const data = await fetchClassWiseFeeDues(partnerId, classId, sectionId, acYearId);
      setFeeList(data);
    } catch (e) {
      console.warn('[FeesScreen] Failed to load fee dues:', e);
      setFeeList([]);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadFees();
  }, [user?.school_id, user?.class_id, user?.section_id, user?.academic_year_id]);

  const filtered = feeList.filter((f) => {
    if (filter === 'All') return true;
    return f.status === filter;
  });

  const totalCollected = feeList.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0);
  const totalDues = feeList.reduce((acc, curr) => acc + (curr.dueAmount || 0), 0);
  const pendingCount = feeList.filter((f) => f.dueAmount > 0).length;

  const sendReminder = (student: StudentFeeRecord) => {
    Alert.alert(
      'Send Fee Reminder',
      `Send fee due reminder for ₹${student.dueAmount.toLocaleString()} to ${student.name}'s parent via SMS and WhatsApp?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send Reminder', onPress: () => Alert.alert('Sent', 'Reminder sent successfully!') },
      ]
    );
  };

  const getBadgeStyle = (status: StudentFeeRecord['status']) => {
    switch (status) {
      case 'Paid':
        return { bg: '#DCFCE7', text: '#16A34A' };
      case 'Partial':
        return { bg: '#FEF3C7', text: '#D97706' };
      case 'Overdue':
        return { bg: '#FEE2E2', text: '#DC2626' };
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Fees Management"
        onBackPress={() => navigation.goBack()}
      />
      {/* Overview Cards */}
      <View style={styles.overviewContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total Collected</Text>
          <Text style={[styles.statValue, { color: '#16A34A' }]}>
            ₹{(totalCollected / 100000).toFixed(2)}L
          </Text>
          <Text style={styles.statSub}>Class Collection</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Pending Dues</Text>
          <Text style={[styles.statValue, { color: '#DC2626' }]}>
            ₹{(totalDues / 100000).toFixed(2)}L
          </Text>
          <Text style={styles.statSub}>{pendingCount} Students Pending</Text>
        </View>
      </View>

      {/* Action Bar */}
      <View style={styles.actionBar}>
        <TouchableOpacity
          style={styles.historyButton}
          onPress={() => navigation.navigate('PaymentHistory')}
        >
          <Ionicons name="receipt-outline" size={16} color={Colors.primary} />
          <Text style={styles.historyBtnText}>View Receipt History</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterBar}>
        {(['All', 'Overdue', 'Partial', 'Paid'] as const).map((tab) => (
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

      {/* Student Fees List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={{ marginTop: 12, color: Colors.textSecondary, fontSize: 13 }}>
              Loading fee dues from server...
            </Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <Ionicons name="folder-open-outline" size={44} color={Colors.textMuted} />
            <Text style={{ marginTop: 12, color: Colors.textSecondary, fontSize: 15, fontWeight: '600' }}>
              No Fee Records Found
            </Text>
            <Text style={{ marginTop: 4, color: Colors.textMuted, fontSize: 12, textAlign: 'center' }}>
              {filter === 'All'
                ? 'No fee due records configured for this class/section.'
                : `No records found matching filter "${filter}".`}
            </Text>
          </View>
        ) : (
          filtered.map((item) => {
          const badge = getBadgeStyle(item.status);
          return (
            <View key={item.id} style={styles.feeCard}>
              <View style={styles.cardHeader}>
                <View style={styles.studentInfo}>
                  <Text style={styles.studentName}>{item.name}</Text>
                  <Text style={styles.studentRoll}>Roll #{item.rollNo} · Due: {item.dueDate}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.statusText, { color: badge.text }]}>{item.status}</Text>
                </View>
              </View>

              <View style={styles.feeNumbersRow}>
                <View style={styles.feeCol}>
                  <Text style={styles.feeColLabel}>Total Fee</Text>
                  <Text style={styles.feeColVal}>₹{item.totalFee.toLocaleString()}</Text>
                </View>
                <View style={styles.feeCol}>
                  <Text style={styles.feeColLabel}>Paid</Text>
                  <Text style={[styles.feeColVal, { color: '#16A34A' }]}>₹{item.paidAmount.toLocaleString()}</Text>
                </View>
                <View style={styles.feeCol}>
                  <Text style={styles.feeColLabel}>Due</Text>
                  <Text style={[styles.feeColVal, { color: item.dueAmount > 0 ? '#DC2626' : Colors.textPrimary, fontWeight: '700' }]}>
                    ₹{item.dueAmount.toLocaleString()}
                  </Text>
                </View>
              </View>

              {item.dueAmount > 0 && (
                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.reminderBtn}
                    onPress={() => sendReminder(item)}
                  >
                    <Ionicons name="notifications-outline" size={14} color={Colors.primary} />
                    <Text style={styles.reminderBtnText}>Send Reminder</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        }))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  overviewContainer: {
    flexDirection: 'row',
    padding: Spacing.base,
    gap: Spacing.md,
    backgroundColor: Colors.surface,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statLabel: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  statValue: {
    fontSize: Typography.size.xl,
    fontWeight: '800',
    marginVertical: 2,
    fontFamily: Fonts.extraBold,
  },
  statSub: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  actionBar: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.surface,
  },
  historyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.primaryUltraLight,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
  },
  historyBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  filterBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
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
  feeCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.sm,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  studentRoll: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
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
  feeNumbersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  feeCol: {
    flex: 1,
    alignItems: 'center',
  },
  feeColLabel: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  feeColVal: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginTop: 2,
    fontFamily: Fonts.semiBold,
  },
  cardActions: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  reminderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
  },
  reminderBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
});
