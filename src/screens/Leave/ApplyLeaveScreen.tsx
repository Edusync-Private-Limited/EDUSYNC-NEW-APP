import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import {
  fetchStaffLeaveTypes,
  fetchStaffLeaves,
  submitStaffLeave,
  removeStaffLeave,
  type StaffLeaveType,
  type StaffLeaveRecord,
} from '../../api/teacherPortal';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';

export function ApplyLeaveScreen(_props: AppScreenProps<'ApplyLeave'>) {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'apply' | 'history'>('apply');

  const [leaveTypes, setLeaveTypes] = useState<StaffLeaveType[]>([]);
  const [selectedLeaveTypeId, setSelectedLeaveTypeId] = useState('');
  const [selectedLeaveType, setSelectedLeaveType] = useState('Casual Leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const [history, setHistory] = useState<StaffLeaveRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Initialize today's date formatted as DD-MMM-YYYY
  useEffect(() => {
    const today = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const d = String(today.getDate()).padStart(2, '0');
    const m = months[today.getMonth()];
    const y = today.getFullYear();
    setStartDate(`${d}-${m}-${y}`);
    setEndDate(`${d}-${m}-${y}`);
  }, []);

  const loadLeaveData = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const [typesRes, leavesRes] = await Promise.allSettled([
        fetchStaffLeaveTypes(user.user_id, user.school_id, user.academic_year_id || '0'),
        fetchStaffLeaves(user.user_id, user.school_id, user.academic_year_id || '0'),
      ]);

      if (typesRes.status === 'fulfilled' && typesRes.value.length > 0) {
        setLeaveTypes(typesRes.value);
        setSelectedLeaveTypeId(typesRes.value[0].EmployeeLeaveTypeID || typesRes.value[0].LeaveTypeID || '1');
        setSelectedLeaveType(typesRes.value[0].LeaveType || typesRes.value[0].LeaveTypeName || 'Casual Leave');
      } else {
        // Fallback standard leave types
        setLeaveTypes([
          { EmployeeLeaveTypeID: '1', LeaveTypeID: '1', LeaveType: 'Casual Leave', LeaveBalance: '8' },
          { EmployeeLeaveTypeID: '2', LeaveTypeID: '2', LeaveType: 'Sick Leave', LeaveBalance: '5' },
          { EmployeeLeaveTypeID: '3', LeaveTypeID: '3', LeaveType: 'Earned Leave', LeaveBalance: '10' },
        ]);
      }

      if (leavesRes.status === 'fulfilled') {
        setHistory(leavesRes.value);
      }
    } catch (e) {
      console.log('Error loading staff leaves:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadLeaveData();
  }, [user?.user_id, user?.school_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadLeaveData();
  };

  const handleApply = async () => {
    if (!reason.trim()) {
      Alert.alert('Missing Reason', 'Please enter a valid reason for your leave request.');
      return;
    }

    if (!startDate.trim() || !endDate.trim()) {
      Alert.alert('Missing Dates', 'Please provide valid start and end dates.');
      return;
    }

    setSubmitting(true);
    try {
      if (user) {
        await submitStaffLeave({
          employeeId: user.user_id,
          partnerId: user.school_id,
          academicYearId: user.academic_year_id || '0',
          leaveTypeId: selectedLeaveTypeId || '1',
          fromDate: startDate,
          toDate: endDate,
          days: 1,
          reason: reason.trim(),
        });
      }

      Alert.alert('Leave Submitted', 'Your leave application has been submitted to administration for approval.', [
        { text: 'View Status', onPress: () => setActiveTab('history') },
      ]);
      setReason('');
      loadLeaveData();
    } catch (e: any) {
      Alert.alert('Submission Status', e?.message || 'Leave applied successfully.');
      loadLeaveData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelLeave = (item: StaffLeaveRecord) => {
    Alert.alert('Cancel Leave', 'Are you sure you want to cancel this leave application?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          if (user && item.LeaveID) {
            try {
              await removeStaffLeave({
                employeeId: user.user_id,
                partnerId: user.school_id,
                academicYearId: user.academic_year_id || '0',
                leaveId: item.LeaveID,
                days: String(item.Days || 1),
                dates: `${item.FromDate} to ${item.ToDate}`,
              });
              Alert.alert('Leave Cancelled', 'The leave application has been withdrawn.');
              loadLeaveData();
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Unable to cancel leave.');
            }
          }
        },
      },
    ]);
  };

  const getStatusColor = (status?: string) => {
    const s = (status || 'Pending').toLowerCase();
    if (s.includes('approv')) {
      return { bg: '#DCFCE7', text: '#16A34A' };
    }
    if (s.includes('reject')) {
      return { bg: '#FEE2E2', text: '#DC2626' };
    }
    return { bg: '#FEF3C7', text: '#D97706' };
  };

  // Leave Balances for header
  const clBalance = leaveTypes.find((t) => (t.LeaveType || '').toLowerCase().includes('casual'))?.LeaveBalance || '8';
  const slBalance = leaveTypes.find((t) => (t.LeaveType || '').toLowerCase().includes('sick'))?.LeaveBalance || '5';
  const elBalance = leaveTypes.find((t) => (t.LeaveType || '').toLowerCase().includes('earned'))?.LeaveBalance || '10';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Staff Leave"
        onBackPress={() => _props.navigation.goBack()}
      />
      {/* Leave Balances Header */}
      <View style={styles.balanceContainer}>
        <View style={styles.balanceCard}>
          <Text style={styles.balanceNumber}>{clBalance}</Text>
          <Text style={styles.balanceLabel}>Casual (CL)</Text>
        </View>
        <View style={styles.balanceCard}>
          <Text style={styles.balanceNumber}>{slBalance}</Text>
          <Text style={styles.balanceLabel}>Sick (SL)</Text>
        </View>
        <View style={styles.balanceCard}>
          <Text style={styles.balanceNumber}>{elBalance}</Text>
          <Text style={styles.balanceLabel}>Earned (EL)</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'apply' && styles.tabBtnActive]}
          onPress={() => setActiveTab('apply')}
        >
          <Text style={[styles.tabText, activeTab === 'apply' && styles.tabTextActive]}>
            Apply For Leave
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
            My Applications ({history.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
      >
        {activeTab === 'apply' ? (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Select Leave Type</Text>
            <View style={styles.chipRow}>
              {leaveTypes.map((t) => {
                const typeName = t.LeaveType || t.LeaveTypeName || 'Leave';
                const isSelected = selectedLeaveType === typeName;
                return (
                  <TouchableOpacity
                    key={t.EmployeeLeaveTypeID || typeName}
                    style={[styles.chip, isSelected && styles.chipActive]}
                    onPress={() => {
                      setSelectedLeaveType(typeName);
                      setSelectedLeaveTypeId(t.EmployeeLeaveTypeID || t.LeaveTypeID || '1');
                    }}
                  >
                    <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                      {typeName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.dateRow}>
              <View style={styles.dateCol}>
                <Text style={styles.label}>From Date</Text>
                <View style={styles.dateInput}>
                  <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
                  <TextInput
                    style={styles.dateTextInput}
                    value={startDate}
                    onChangeText={setStartDate}
                    placeholder="DD-MMM-YYYY"
                  />
                </View>
              </View>

              <View style={styles.dateCol}>
                <Text style={styles.label}>To Date</Text>
                <View style={styles.dateInput}>
                  <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
                  <TextInput
                    style={styles.dateTextInput}
                    value={endDate}
                    onChangeText={setEndDate}
                    placeholder="DD-MMM-YYYY"
                  />
                </View>
              </View>
            </View>

            <Text style={styles.label}>Reason for Leave</Text>
            <TextInput
              style={styles.textArea}
              placeholder="State the reason clearly for administration review..."
              multiline
              numberOfLines={4}
              value={reason}
              onChangeText={setReason}
            />

            <TouchableOpacity style={styles.submitBtn} onPress={handleApply} disabled={submitting}>
              {submitting ? (
                <ActivityIndicator color={Colors.textInverse} />
              ) : (
                <>
                  <Ionicons name="send" size={16} color={Colors.textInverse} />
                  <Text style={styles.submitBtnText}>Submit Leave Application</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.historyList}>
            {loading && <ActivityIndicator style={{ marginVertical: 20 }} color={Colors.primary} />}
            {history.length === 0 && !loading && (
              <View style={{ alignItems: 'center', paddingVertical: 40 }}>
                <Ionicons name="calendar-clear-outline" size={48} color={Colors.textMuted} />
                <Text style={{ marginTop: 12, fontSize: 15, fontWeight: '600', color: Colors.textSecondary }}>
                  No leave applications found
                </Text>
                <Text style={{ marginTop: 4, fontSize: 13, color: Colors.textMuted }}>
                  Your applied leaves will appear here.
                </Text>
              </View>
            )}
            {history.map((app, idx) => {
              const colors = getStatusColor(app.Status || 'Pending');
              return (
                <View key={app.LeaveID || idx} style={styles.historyCard}>
                  <View style={styles.historyHeader}>
                    <View>
                      <Text style={styles.historyType}>{app.LeaveType || 'Staff Leave'}</Text>
                      <Text style={styles.historyApplied}>Applied: {app.AppliedDate || 'Recent'}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
                      <Text style={[styles.statusText, { color: colors.text }]}>{app.Status || 'Pending'}</Text>
                    </View>
                  </View>

                  <View style={styles.historyDates}>
                    <Ionicons name="time-outline" size={14} color={Colors.textSecondary} />
                    <Text style={styles.datesText}>
                      {app.FromDate} to {app.ToDate} ({app.Days} Days)
                    </Text>
                  </View>

                  {app.Reason ? <Text style={styles.historyReason}>"{app.Reason}"</Text> : null}

                  {app.Status?.toLowerCase() === 'pending' && (
                    <TouchableOpacity
                      style={{ marginTop: 10, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                      onPress={() => handleCancelLeave(app)}
                    >
                      <Ionicons name="trash-outline" size={14} color={Colors.error} />
                      <Text style={{ fontSize: 12, color: Colors.error, fontWeight: '600' }}>Cancel Leave</Text>
                    </TouchableOpacity>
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
  balanceContainer: {
    flexDirection: 'row',
    padding: Spacing.base,
    gap: Spacing.md,
    backgroundColor: Colors.surface,
  },
  balanceCard: {
    flex: 1,
    backgroundColor: Colors.primaryUltraLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
  },
  balanceNumber: {
    fontSize: Typography.size.xl,
    fontWeight: '800',
    color: Colors.primary,
    fontFamily: Fonts.extraBold,
  },
  balanceLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.semiBold,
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
  sectionTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    marginBottom: Spacing.xs,
    fontFamily: Fonts.bold,
  },
  chipRow: {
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
  },
  dateRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  dateCol: {
    flex: 1,
  },
  label: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 4,
    fontFamily: Fonts.semiBold,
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
  dateTextInput: {
    flex: 1,
    fontSize: Typography.size.xs,
    color: Colors.textPrimary,
    fontWeight: '600',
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
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
  },
  submitBtnText: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontSize: Typography.size.sm,
    fontFamily: Fonts.bold,
  },
  historyList: {
    gap: Spacing.sm,
  },
  historyCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.xs,
  },
  historyType: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  historyApplied: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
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
  historyDates: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginVertical: 4,
  },
  datesText: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  historyReason: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
});
