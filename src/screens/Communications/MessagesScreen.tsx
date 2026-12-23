import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { useAuthStore } from '../../state/authStore';
import { fetchTeacherMessages, TeacherMessageThread } from '../../api/teacherPortal';

export type MessageThread = TeacherMessageThread;

export function MessagesScreen({ navigation }: AppScreenProps<'Messages'>) {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'chats' | 'broadcasts'>('chats');
  const [broadcastModalVisible, setBroadcastModalVisible] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [threads, setThreads] = useState<MessageThread[]>([]);

  const loadMessages = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const partnerId = user.school_id || user.partner_id || '0';
      const acYearId = user.academic_year_id || '0';
      const data = await fetchTeacherMessages(user.user_id, partnerId, acYearId);
      setThreads(data);
    } catch (e) {
      console.warn('[MessagesScreen] Failed to load messages:', e);
      setThreads([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [user?.user_id, user?.school_id, user?.academic_year_id]);

  const sendBroadcast = () => {
    if (!broadcastTitle || !broadcastBody) {
      Alert.alert('Incomplete Form', 'Please enter both title and message.');
      return;
    }
    Alert.alert('Broadcast Sent', `Message "${broadcastTitle}" broadcasted to parents via Push Notification and SMS.`);
    setBroadcastModalVisible(false);
    setBroadcastTitle('');
    setBroadcastBody('');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Messages & Broadcasts"
        onBackPress={() => navigation?.goBack()}
      />
      {/* Tab Switcher */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'chats' && styles.tabBtnActive]}
          onPress={() => setActiveTab('chats')}
        >
          <Text style={[styles.tabText, activeTab === 'chats' && styles.tabTextActive]}>
            Parent Chats ({threads.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'broadcasts' && styles.tabBtnActive]}
          onPress={() => setActiveTab('broadcasts')}
        >
          <Text style={[styles.tabText, activeTab === 'broadcasts' && styles.tabTextActive]}>
            Class Broadcasts
          </Text>
        </TouchableOpacity>
      </View>

      {/* Floating Action / Top Action */}
      <View style={styles.actionHeader}>
        <TouchableOpacity
          style={styles.newBroadcastBtn}
          onPress={() => setBroadcastModalVisible(true)}
        >
          <Ionicons name="megaphone-outline" size={16} color={Colors.textInverse} />
          <Text style={styles.newBroadcastBtnText}>Send Class Broadcast</Text>
        </TouchableOpacity>
      </View>

      {/* Message List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'chats' ? (
          loading ? (
            <View style={{ padding: 40, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={{ marginTop: 12, color: Colors.textSecondary, fontSize: 13 }}>
                Loading messages from server...
              </Text>
            </View>
          ) : threads.length === 0 ? (
            <View style={{ padding: 40, alignItems: 'center' }}>
              <Ionicons name="chatbubbles-outline" size={44} color={Colors.textMuted} />
              <Text style={{ marginTop: 12, color: Colors.textSecondary, fontSize: 15, fontWeight: '600' }}>
                No Messages Found
              </Text>
              <Text style={{ marginTop: 4, color: Colors.textMuted, fontSize: 12, textAlign: 'center' }}>
                When parents or students submit requests or inquiries, they will appear here.
              </Text>
            </View>
          ) : (
            threads.map((thread) => (
              <TouchableOpacity
                key={thread.id}
                style={styles.chatCard}
                activeOpacity={0.7}
                onPress={() => Alert.alert(`Chat with ${thread.parentName}`, `Opening chat thread with ${thread.parentName} (${thread.studentName}'s parent)...`)}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{thread.studentName.substring(0, 2)}</Text>
                </View>

                <View style={styles.chatContent}>
                  <View style={styles.chatHeaderRow}>
                    <Text style={styles.parentName}>{thread.parentName}</Text>
                    <Text style={styles.timeText}>{thread.timestamp}</Text>
                  </View>

                  <Text style={styles.studentLabel}>{thread.studentName} · Roll #{thread.rollNo}</Text>

                  <View style={styles.lastMsgRow}>
                    <Text style={styles.lastMessage} numberOfLines={1}>
                      {thread.lastMessage}
                    </Text>
                    {thread.unreadCount > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{thread.unreadCount}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )
        ) : (
          <View style={styles.broadcastList}>
            <View style={styles.broadcastCard}>
              <View style={styles.broadcastTag}>
                <Ionicons name="megaphone" size={14} color={Colors.primary} />
                <Text style={styles.broadcastTagText}>Class 10-A Broadcast</Text>
                <Text style={styles.broadcastDate}>04-Sep-2026</Text>
              </View>
              <Text style={styles.broadcastItemTitle}>PA-2 Exam Schedule & Portions</Text>
              <Text style={styles.broadcastItemBody}>
                Dear Parents, Periodic Assessment 2 will commence from 15th September. Please ensure your child completes the revision worksheets sent on Friday.
              </Text>
            </View>

            <View style={styles.broadcastCard}>
              <View style={styles.broadcastTag}>
                <Ionicons name="megaphone" size={14} color={Colors.primary} />
                <Text style={styles.broadcastTagText}>All School Broadcast</Text>
                <Text style={styles.broadcastDate}>01-Sep-2026</Text>
              </View>
              <Text style={styles.broadcastItemTitle}>Teachers' Day Celebrations</Text>
              <Text style={styles.broadcastItemBody}>
                Special assembly will be conducted on 5th September. School will function till 1:00 PM. Transport routes will depart at 1:15 PM.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Broadcast Compose Modal */}
      <Modal visible={broadcastModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Class Broadcast</Text>
              <TouchableOpacity onPress={() => setBroadcastModalVisible(false)}>
                <Ionicons name="close" size={24} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Target Audience</Text>
            <View style={styles.targetBadge}>
              <Text style={styles.targetText}>All Parents of Class 10-A (38 Parents)</Text>
            </View>

            <Text style={styles.inputLabel}>Title</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Science Fair Submission Date"
              value={broadcastTitle}
              onChangeText={setBroadcastTitle}
            />

            <Text style={styles.inputLabel}>Message</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              placeholder="Write your announcement here..."
              multiline
              numberOfLines={4}
              value={broadcastBody}
              onChangeText={setBroadcastBody}
            />

            <TouchableOpacity style={styles.sendModalBtn} onPress={sendBroadcast}>
              <Ionicons name="send" size={16} color={Colors.textInverse} />
              <Text style={styles.sendModalBtnText}>Send to All Parents</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    padding: Spacing.sm,
    gap: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderRadius: Radius.md,
  },
  tabBtnActive: {
    backgroundColor: Colors.primaryUltraLight,
  },
  tabText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  tabTextActive: {
    color: Colors.primary,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  actionHeader: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
  },
  newBroadcastBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
  },
  newBroadcastBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.textInverse,
    fontFamily: Fonts.bold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    gap: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  chatContent: {
    flex: 1,
  },
  chatHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  parentName: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  timeText: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  studentLabel: {
    fontSize: Typography.size.xs,
    color: Colors.primary,
    fontWeight: '500',
    marginTop: 1,
    fontFamily: Fonts.medium,
  },
  lastMsgRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 3,
  },
  lastMessage: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    flex: 1,
    fontFamily: Fonts.regular,
  },
  unreadBadge: {
    backgroundColor: Colors.primary,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.xs,
  },
  unreadText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textInverse,
    fontFamily: Fonts.extraBold,
  },
  broadcastList: {
    gap: Spacing.md,
  },
  broadcastCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  broadcastTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  broadcastTagText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    flex: 1,
    fontFamily: Fonts.bold,
  },
  broadcastDate: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  broadcastItemTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
    fontFamily: Fonts.bold,
  },
  broadcastItemBody: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    lineHeight: 18,
    fontFamily: Fonts.regular,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  inputLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    marginBottom: 4,
    fontFamily: Fonts.semiBold,
  },
  targetBadge: {
    backgroundColor: Colors.primaryUltraLight,
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  targetText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  textInput: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  textArea: {
    height: 90,
    textAlignVertical: 'top',
  },
  sendModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    marginTop: Spacing.lg,
  },
  sendModalBtnText: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontSize: Typography.size.sm,
    fontFamily: Fonts.bold,
  },
});
