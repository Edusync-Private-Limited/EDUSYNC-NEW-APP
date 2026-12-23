import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../state/authStore';
import {
  fetchParentRequests,
  submitParentRequest,
  ParentRequestItem,
} from '../../api/studentPortal';
import { Colors, Spacing, Radius, Shadow, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { recentFirst } from '../../utils/recentFirst';

const REQUEST_TYPES = [
  'Bonafide Certificate',
  'Study Certificate',
  'Transfer Certificate',
  'IncomeTax Certificate',
  'Feed Back',
];

interface CategoryStyle {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  border: string;
}

const CATEGORY_MAP: Record<string, CategoryStyle> = {
  'Bonafide Certificate': {
    label: 'Bonafide Certificate',
    icon: 'ribbon-outline',
    color: '#0284C7',
    bg: '#F0F9FF',
    border: '#BAE6FD',
  },
  'Study Certificate': {
    label: 'Study Certificate',
    icon: 'school-outline',
    color: '#7C3AED',
    bg: '#F5F3FF',
    border: '#DDD6FE',
  },
  'Transfer Certificate': {
    label: 'Transfer Certificate (TC)',
    icon: 'document-text-outline',
    color: '#D97706',
    bg: '#FFFBEB',
    border: '#FDE68A',
  },
  'IncomeTax Certificate': {
    label: 'Income Tax Certificate',
    icon: 'receipt-outline',
    color: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
  },
  'Feed Back': {
    label: 'Feed Back / Inquiry',
    icon: 'chatbubbles-outline',
    color: '#4F46E5',
    bg: '#EEF2FF',
    border: '#C7D2FE',
  },
};

function getCategoryStyle(type?: string): CategoryStyle {
  if (!type) {
    return {
      label: 'Feed Back / Inquiry',
      icon: 'chatbubbles-outline',
      color: '#4F46E5',
      bg: '#EEF2FF',
      border: '#C7D2FE',
    };
  }

  if (CATEGORY_MAP[type]) {
    return CATEGORY_MAP[type];
  }

  const lower = type.toLowerCase();
  if (lower.includes('bonafide')) return CATEGORY_MAP['Bonafide Certificate'];
  if (lower.includes('study')) return CATEGORY_MAP['Study Certificate'];
  if (lower.includes('transfer') || lower.includes('tc')) return CATEGORY_MAP['Transfer Certificate'];
  if (lower.includes('tax') || lower.includes('income')) return CATEGORY_MAP['IncomeTax Certificate'];

  return {
    label: type,
    icon: 'help-circle-outline',
    color: '#0D9488',
    bg: '#F0FDFA',
    border: '#99F6E4',
  };
}

export function StudentMessagesScreen({ navigation }: AppScreenProps<'StudentMessages'>) {
  const { user } = useAuthStore();

  const [requests, setRequests] = useState<ParentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New Request Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedType, setSelectedType] = useState(REQUEST_TYPES[0]);
  const [requestTitle, setRequestTitle] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = async () => {
    if (!user) return;
    try {
      setError(null);
      const data = await fetchParentRequests(user.school_id, user.user_id, user.academic_year_id);
      setRequests(data);
    } catch (e: any) {
      console.error('Failed to load parent requests:', e);
      setError(e?.message || 'Unable to load requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setRequests([]);
    loadRequests();
  }, [user?.user_id, user?.school_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadRequests();
  };

  const handleSubmitRequest = async () => {
    if (!requestTitle.trim() || !requestMessage.trim()) {
      Alert.alert('Required Fields', 'Please enter both a title and details for your request.');
      return;
    }
    if (!user) return;

    const titleClean = requestTitle.trim();
    const messageClean = requestMessage.trim();
    const categorySelected = selectedType;

    try {
      setSubmitting(true);
      await submitParentRequest({
        partnerId: user.school_id,
        userId: user.user_id,
        rollNo: user.enrollment_no || user.admission_no || user.user_id,
        feedbackType: categorySelected,
        feedback: messageClean,
        title: titleClean,
        name: user.name,
        academicYearId: user.academic_year_id,
      });

      // Instant optimistic UI update so user immediately sees what was asked
      const optimisticItem: ParentRequestItem = {
        id: `local-${Date.now()}`,
        ID: `local-${Date.now()}`,
        Title: titleClean,
        Subject: titleClean,
        Feedback: messageClean,
        Description: messageClean,
        FeedbackType: categorySelected,
        Category: categorySelected,
        FeedBackDate: new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        Status: 'Pending',
        Reply: '',
      };

      setRequests((prev) => [optimisticItem, ...prev]);

      Alert.alert(
        'Request Submitted',
        `Your request for "${categorySelected}" has been successfully submitted to school administration.`
      );
      setModalVisible(false);
      setRequestTitle('');
      setRequestMessage('');

      // Background re-sync with database
      setTimeout(() => {
        loadRequests();
      }, 1500);
    } catch (e: any) {
      Alert.alert('Submission Error', e?.message || 'Failed to submit request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const studentNameDisplay = user?.name || 'Student';
  const studentMetaDisplay = `Class: ${user?.class_name || ''}${user?.section_name ? ' - ' + user.section_name : ''} · Adm: ${user?.admission_no || user?.enrollment_no || user?.user_id || 'N/A'}`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Parent Requests"
        subtitle={`${studentNameDisplay} · ${studentMetaDisplay}`}
        onBackPress={() => navigation?.goBack()}
        rightAction={
          <TouchableOpacity
            style={styles.newBtn}
            onPress={() => setModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.newBtnText}>New</Text>
          </TouchableOpacity>
        }
      />

      {/* Requests List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Fetching requests from school server...</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyBox}>
            <Ionicons name="alert-circle-outline" size={44} color={Colors.error} />
            <Text style={styles.emptyTitle}>Unable to Load Requests</Text>
            <Text style={styles.emptySub}>{error}</Text>
          </View>
        ) : requests.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="mail-unread-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No Requests Submitted Yet</Text>
            <Text style={styles.emptySub}>
              Tap the "+ New Request" button above to request certificates (Bonafide, Study, TC) or submit inquiries directly to school authorities.
            </Text>
          </View>
        ) : (
          recentFirst(requests, (item) => item.FeedBackDate || item.Date).map((item, idx) => {
            const hasReply = !!item.Reply && item.Reply.trim().length > 0;
            const catStyle = getCategoryStyle(item.FeedbackType || item.Category);
            const reqTitle = item.Title || item.Subject || catStyle.label;
            const reqDetails = item.Feedback || item.Description || reqTitle;
            const dateDisplay = item.FeedBackDate || item.Date || 'Recent';

            return (
              <View key={item.id || idx} style={styles.card}>
                {/* Header Row: Exact Category Badge + Status Badge */}
                <View style={styles.cardHeaderRow}>
                  <View style={[styles.categoryBadge, { backgroundColor: catStyle.bg, borderColor: catStyle.border }]}>
                    <Ionicons name={catStyle.icon} size={14} color={catStyle.color} />
                    <Text style={[styles.categoryBadgeText, { color: catStyle.color }]}>
                      {catStyle.label}
                    </Text>
                  </View>

                  <View style={[styles.statusBadge, hasReply ? styles.statusBadgeReplied : styles.statusBadgePending]}>
                    <Ionicons
                      name={hasReply ? 'checkmark-circle' : 'time-outline'}
                      size={12}
                      color={hasReply ? '#16A34A' : '#D97706'}
                    />
                    <Text style={[styles.statusBadgeText, hasReply ? styles.statusTextReplied : styles.statusTextPending]}>
                      {hasReply ? 'Responded' : 'Under Review'}
                    </Text>
                  </View>
                </View>

                {/* What was asked (Request Title / Subject) */}
                <View style={styles.titleSection}>
                  <Text style={styles.reqTitle}>{reqTitle}</Text>
                  <Text style={styles.dateText}>
                    {item.ID && !item.ID.startsWith('local-') ? `Ref #${item.ID} · ` : ''}
                    {dateDisplay}
                  </Text>
                </View>

                {/* Details of what was asked */}
                <View style={styles.detailsBox}>
                  <Text style={styles.detailsLabel}>REQUEST DETAILS:</Text>
                  <Text style={styles.reqBody}>{reqDetails}</Text>
                </View>

                {/* School Administration Response */}
                {hasReply ? (
                  <View style={styles.replyBox}>
                    <View style={styles.replyHeader}>
                      <Ionicons name="checkmark-done-circle" size={16} color="#16A34A" />
                      <Text style={styles.replyTitle}>School Administration Response</Text>
                      {item.ReplyDate ? (
                        <Text style={styles.replyDate}>{item.ReplyDate}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.replyContent}>{item.Reply}</Text>
                  </View>
                ) : (
                  <View style={styles.pendingFooter}>
                    <Ionicons name="hourglass-outline" size={13} color="#D97706" />
                    <Text style={styles.pendingFooterText}>
                      Submitted to school office · Awaiting administrative review & processing
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* New Request Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>New Parent Request</Text>
                <Text style={styles.modalSub}>Select category and enter request details</Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>SELECT REQUEST CATEGORY</Text>
              <View style={styles.categoryPills}>
                {REQUEST_TYPES.map((type) => {
                  const isSel = selectedType === type;
                  const cat = getCategoryStyle(type);
                  return (
                    <TouchableOpacity
                      key={type}
                      style={[
                        styles.pill,
                        isSel && { backgroundColor: cat.bg, borderColor: cat.color },
                      ]}
                      onPress={() => setSelectedType(type)}
                    >
                      <Ionicons
                        name={cat.icon}
                        size={14}
                        color={isSel ? cat.color : Colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.pillText,
                          isSel && { color: cat.color, fontWeight: '800' },
                        ]}
                      >
                        {type}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>REQUEST SUBJECT / TITLE</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Need Bonafide Certificate for Passport"
                placeholderTextColor={Colors.textMuted}
                value={requestTitle}
                onChangeText={setRequestTitle}
              />

              <Text style={styles.inputLabel}>REQUEST DETAILS & PURPOSE</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="Mention the specific purpose, submission deadline, or reason..."
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={4}
                value={requestMessage}
                onChangeText={setRequestMessage}
              />

              <TouchableOpacity
                style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
                onPress={handleSubmitRequest}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.submitBtnText}>Submit Request to Administration</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F8FC',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#E3E8F0',
    gap: Spacing.sm,
  },
  topHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  topHeaderSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    gap: 4,
  },
  newBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    paddingBottom: Spacing.xl * 2,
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
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3E8F0',
    marginTop: Spacing.md,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
    fontFamily: Fonts.bold,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    fontFamily: Fonts.regular,
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
    fontFamily: Fonts.extraBold,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  statusBadgePending: {
    backgroundColor: '#FEF3C7',
  },
  statusBadgeReplied: {
    backgroundColor: '#DCFCE7',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: Fonts.extraBold,
  },
  statusTextPending: {
    color: '#B45309',
  },
  statusTextReplied: {
    color: '#16A34A',
  },
  titleSection: {
    marginVertical: 4,
  },
  reqTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    lineHeight: 20,
    fontFamily: Fonts.extraBold,
  },
  dateText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  detailsBox: {
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.md,
    padding: Spacing.sm,
    marginTop: Spacing.xs,
    borderWidth: 1,
    borderColor: '#F0F3F9',
  },
  detailsLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.5,
    marginBottom: 3,
    fontFamily: Fonts.extraBold,
  },
  reqBody: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    fontFamily: Fonts.regular,
  },
  replyBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Radius.md,
    padding: Spacing.sm,
    marginTop: Spacing.sm,
  },
  replyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  replyTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
    flex: 1,
    fontFamily: Fonts.extraBold,
  },
  replyDate: {
    fontSize: 10,
    color: '#15803D',
    fontFamily: Fonts.regular,
  },
  replyContent: {
    fontSize: 12,
    color: '#14532D',
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  pendingFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.sm,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F0F3F9',
  },
  pendingFooterText: {
    fontSize: 11,
    color: '#D97706',
    fontWeight: '600',
    flex: 1,
    fontFamily: Fonts.semiBold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  modalSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    marginBottom: 6,
    letterSpacing: 0.3,
    fontFamily: Fonts.extraBold,
  },
  categoryPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.xs,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: '#F6F8FC',
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  textInput: {
    backgroundColor: '#F6F8FC',
    borderWidth: 1,
    borderColor: '#E3E8F0',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  submitBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '800',
    fontFamily: Fonts.extraBold,
  },
});
