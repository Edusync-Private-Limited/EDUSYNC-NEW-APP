import React, { useState, useEffect, useCallback, useRef } from 'react';
import { readModuleCache, writeModuleCache } from '../../utils/moduleCache';
import { recentFirst } from '../../utils/recentFirst';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  TextInput,
  Alert,
  RefreshControl,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Colors, Spacing, Radius, Typography, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import {
  fetchTeacherClasses,
  fetchTeacherSections,
  fetchTeacherNotices,
  submitTeacherNotice,
  type TeacherNoticeRecord,
  type TeacherClass,
  type TeacherSection,
} from '../../api/teacherPortal';
import {
  fetchAggregatedNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  type AppNotification,
} from '../../services/notificationService';
import type { AppScreenProps } from '../../navigation/types';
import { saveImageToGallery, isImageFile } from '../../utils/mediaSaveUtils';
import { ModuleHeader } from '../../components/ModuleHeader';

function formatDate(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function NotificationsScreen({ navigation, route }: AppScreenProps<'Notifications'>) {
  const { user } = useAuthStore();
  const isTeacher = user?.role !== 'student';

  const partnerId = user?.partner_id || user?.school_id || '0';
  const academicYearId = user?.academic_year_id || '0';
  const userId = user?.user_id || '';
  const classId = user?.class_id || user?.class_name || '0';
  const sectionId = user?.section_id || user?.section_name || '0';

  // ─── STUDENT NOTIFICATION STATE ──────────────────────────────────────────
  const [studentNotifs, setStudentNotifs] = useState<AppNotification[]>([]);
  const [activeFilter, setActiveFilter] = useState<'all' | 'homework' | 'notice' | 'event'>(
    (route?.params?.initialCategory as any) || 'all'
  );

  // ─── TEACHER STATE ────────────────────────────────────────────────────────
  const [notices, setNotices] = useState<TeacherNoticeRecord[]>([]);
  const [visibleNotices, setVisibleNotices] = useState(12);
  const lastNoticeLoadMoreAt = useRef(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // ─── POST MODAL STATE (TEACHER) ───────────────────────────────────────────
  const [postModalVisible, setPostModalVisible] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedClassName, setSelectedClassName] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedSectionName, setSelectedSectionName] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [postDetails, setPostDetails] = useState('');
  const [postDueDate, setPostDueDate] = useState(formatDate(new Date()));
  const [sendSms, setSendSms] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{ uri: string; name: string; type?: string } | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // ─── DROPDOWN STATE ───────────────────────────────────────────────────────
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [sections, setSections] = useState<TeacherSection[]>([]);
  const [classModalVisible, setClassModalVisible] = useState(false);
  const [sectionModalVisible, setSectionModalVisible] = useState(false);
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());

  // ─── DETAIL MODAL (TEACHER) ───────────────────────────────────────────────
  const [activeNotice, setActiveNotice] = useState<TeacherNoticeRecord | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleAttachmentPress = async (attachment: { url?: string; name?: string; type?: string }) => {
    if (!attachment.url) {
      Alert.alert('Notice Attachment', 'No file link available for this attachment.');
      return;
    }

    if (attachment.type === 'image' || isImageFile(attachment.name, attachment.url)) {
      if (savingImage) return;
      setSavingImage(true);
      try {
        const res = await saveImageToGallery(attachment.url, attachment.name);
        if (res.success) {
          showToast('Image saved to Gallery');
        } else if (res.error && res.error !== 'Permission denied') {
          Alert.alert('Save Failed', 'Could not save image to device Gallery. Please try again.');
        }
      } catch (_) {
        Alert.alert('Save Failed', 'Could not save image to device Gallery.');
      } finally {
        setSavingImage(false);
      }
      return;
    }

    try {
      await Linking.openURL(attachment.url);
    } catch (_) {
      Alert.alert('Error', 'Could not open document link on this device.');
    }
  };

  // ─── SEARCH ───────────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');

  // ─── INIT ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    loadInitialData();
  }, [isTeacher, userId, partnerId, classId, sectionId, academicYearId]);

  useEffect(() => {
    if (postModalVisible && classes.length === 0) {
      loadClasses();
    }
  }, [postModalVisible]);

  async function loadInitialData() {
    setLoading(true);
    if (isTeacher) {
      const saved = await readModuleCache<TeacherNoticeRecord>('staff_notices', `${userId}|${partnerId}|${academicYearId}`);
      if (saved) {
        setNotices(saved.items);
        setLoading(false);
      }
      await loadNotices();
    } else {
      await loadStudentNotifications();
    }
    setLoading(false);
  }

  async function loadStudentNotifications() {
    setLoadError(null);
    try {
      const list = await fetchAggregatedNotifications(
        partnerId,
        classId,
        sectionId,
        academicYearId,
        userId
      );
      setStudentNotifs(list);
    } catch (e: any) {
      const msg = e?.message || 'Failed to load notifications';
      setLoadError(msg);
      setStudentNotifs([]);
    }
  }

  async function loadClasses() {
    try {
      const list = await fetchTeacherClasses(partnerId);
      setClasses(list);
    } catch {
      setClasses([]);
    }
  }

  const loadNotices = useCallback(async () => {
    setLoadError(null);
    if (!partnerId || partnerId === '0') {
      setNotices([]);
      return;
    }
    try {
      const list = await fetchTeacherNotices(userId, partnerId, academicYearId);
      setNotices(list);
      writeModuleCache('staff_notices', `${userId}|${partnerId}|${academicYearId}`, list);
    } catch (e: any) {
      const msg = e?.message || 'Unknown error';
      setLoadError(msg);
      setNotices([]);
    }
  }, [userId, partnerId, academicYearId]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    const p = isTeacher ? loadNotices() : loadStudentNotifications();
    p.finally(() => setRefreshing(false));
  }, [isTeacher, loadNotices, partnerId, classId, sectionId, academicYearId, userId]);

  // ─── STUDENT ACTION HANDLERS ──────────────────────────────────────────────
  const handleStudentNotifPress = async (item: AppNotification) => {
    if (!item.isRead) {
      await markNotificationAsRead(userId, item.id);
      setStudentNotifs((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
    }
    if (item.type === 'homework') {
      navigation.navigate('StudentHomework' as any);
    } else if (item.type === 'notice') {
      navigation.navigate('StudentNotices' as any);
    } else if (item.type === 'event') {
      navigation.navigate('StudentEvents' as any);
    }
  };

  const handleMarkAllRead = async () => {
    const unreadIds = studentNotifs.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    await markAllNotificationsAsRead(userId, unreadIds);
    setStudentNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  // ─── TEACHER NOTICE ACTIONS ───────────────────────────────────────────────
  async function handleSelectClass(cls: TeacherClass) {
    setSelectedClassId(cls.ClassId || '');
    setSelectedClassName(cls.ClassName || '');
    setSelectedSectionId('');
    setSelectedSectionName('');
    setSections([]);
    setClassModalVisible(false);
    try {
      const secs = await fetchTeacherSections(cls.ClassId || '', partnerId, academicYearId);
      setSections(secs);
    } catch {
      setSections([]);
    }
  }

  async function handlePickFile() {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const name = (asset.name || '').toLowerCase();
        if (name.endsWith('.mp3') || name.endsWith('.mp4')) {
          Alert.alert('File Type Not Allowed', 'Media files (audio/video) cannot be attached to notices.');
          return;
        }
        setAttachedFile({ uri: asset.uri, name: asset.name || 'attachment', type: asset.mimeType || '' });
      }
    } catch {
      Alert.alert('Error', 'Could not open file picker. Please try again.');
    }
  }

  async function handlePublish() {
    if (!selectedClassId) { Alert.alert('Missing Field', 'Please select a class.'); return; }
    if (!selectedSectionId) { Alert.alert('Missing Field', 'Please select a section.'); return; }
    if (!postTitle.trim()) { Alert.alert('Missing Field', 'Please enter a title.'); return; }
    if (!postDetails.trim()) { Alert.alert('Missing Field', 'Please enter the notice details.'); return; }
    if (!postDueDate) { Alert.alert('Missing Field', 'Please set a due date.'); return; }

    setIsPublishing(true);
    try {
      await submitTeacherNotice({
        createdBy: userId,
        classId: selectedClassId,
        sectionId: selectedSectionId,
        title: postTitle.trim(),
        details: postDetails.trim(),
        dueDate: postDueDate,
        smsRequired: sendSms,
        partnerId,
        academicYearId,
        file: attachedFile,
      });
      Alert.alert('Notice Published!', 'Your notice has been published successfully.');
      setPostModalVisible(false);
      setPostTitle('');
      setPostDetails('');
      setAttachedFile(null);
      setSelectedClassId('');
      setSelectedClassName('');
      setSelectedSectionId('');
      setSelectedSectionName('');
      await loadNotices();
    } catch (e: any) {
      Alert.alert('Publish Failed', e?.message || 'Could not publish notice. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  }

  // ─── DATE PICKER HELPERS ─────────────────────────────────────────────────
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const months = [
    { label: 'Jan', value: 0 }, { label: 'Feb', value: 1 }, { label: 'Mar', value: 2 },
    { label: 'Apr', value: 3 }, { label: 'May', value: 4 }, { label: 'Jun', value: 5 },
    { label: 'Jul', value: 6 }, { label: 'Aug', value: 7 }, { label: 'Sep', value: 8 },
    { label: 'Oct', value: 9 }, { label: 'Nov', value: 10 }, { label: 'Dec', value: 11 },
  ];
  const currentYear = new Date().getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];

  function buildDateFromParts(day: number, monthIdx: number, year: number) {
    const d = new Date(year, monthIdx, day);
    return formatDate(d);
  }

  // ─── FILTER CALCULATIONS ─────────────────────────────────────────────────
  const filteredNotices = recentFirst(notices.filter((n) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (n.Title || '').toLowerCase().includes(q) ||
      (n.Description || '').toLowerCase().includes(q) ||
      (n.ClassName || '').toLowerCase().includes(q)
    );
  }), (notice) => notice.CreatedDate || notice.Date);
  useEffect(() => setVisibleNotices(12), [searchQuery, userId]);

  const filteredStudentNotifs = recentFirst(studentNotifs.filter((item) => {
    if (activeFilter !== 'all' && item.type !== activeFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return item.title.toLowerCase().includes(q) || item.body.toLowerCase().includes(q);
  }), (item) => item.date);

  const totalUnreadCount = studentNotifs.filter((n) => !n.isRead).length;
  const hwUnreadCount = studentNotifs.filter((n) => !n.isRead && n.type === 'homework').length;
  const noticeUnreadCount = studentNotifs.filter((n) => !n.isRead && n.type === 'notice').length;
  const eventUnreadCount = studentNotifs.filter((n) => !n.isRead && n.type === 'event').length;

  // ─── RENDER STUDENT VIEW ──────────────────────────────────────────────────
  if (!isTeacher) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ModuleHeader
          title="Notifications"
          onBackPress={() => navigation?.goBack()}
        />
        <StatusBar style="dark" />
        {/* Header */}
        <View style={styles.topCard}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Notifications</Text>
              <Text style={styles.headerSub}>
                {totalUnreadCount > 0
                  ? `${totalUnreadCount} unread update${totalUnreadCount > 1 ? 's' : ''}`
                  : 'All caught up'}
              </Text>
            </View>
            {totalUnreadCount > 0 && (
              <TouchableOpacity style={styles.markAllBtn} onPress={handleMarkAllRead}>
                <Ionicons name="checkmark-done" size={16} color={Colors.primary} />
                <Text style={styles.markAllText}>Mark all as read</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScrollView}
            contentContainerStyle={styles.filterScrollContent}
          >
            <TouchableOpacity
              style={[styles.filterChip, activeFilter === 'all' && styles.filterChipActive]}
              onPress={() => setActiveFilter('all')}
            >
              <Text style={[styles.filterChipText, activeFilter === 'all' && styles.filterChipTextActive]}>
                All
              </Text>
              {totalUnreadCount > 0 && (
                <View style={[styles.filterBadge, activeFilter === 'all' && styles.filterBadgeActive]}>
                  <Text style={[styles.filterBadgeText, activeFilter === 'all' && styles.filterBadgeTextActive]}>
                    {totalUnreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterChip, activeFilter === 'homework' && styles.filterChipActive]}
              onPress={() => setActiveFilter('homework')}
            >
              <Ionicons
                name="book-outline"
                size={14}
                color={activeFilter === 'homework' ? '#FFF' : '#3156C5'}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.filterChipText, activeFilter === 'homework' && styles.filterChipTextActive]}>
                Homework
              </Text>
              {hwUnreadCount > 0 && (
                <View style={[styles.filterBadge, activeFilter === 'homework' && styles.filterBadgeActive]}>
                  <Text style={[styles.filterBadgeText, activeFilter === 'homework' && styles.filterBadgeTextActive]}>
                    {hwUnreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterChip, activeFilter === 'notice' && styles.filterChipActive]}
              onPress={() => setActiveFilter('notice')}
            >
              <Ionicons
                name="megaphone-outline"
                size={14}
                color={activeFilter === 'notice' ? '#FFF' : '#D97706'}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.filterChipText, activeFilter === 'notice' && styles.filterChipTextActive]}>
                Notices
              </Text>
              {noticeUnreadCount > 0 && (
                <View style={[styles.filterBadge, activeFilter === 'notice' && styles.filterBadgeActive]}>
                  <Text style={[styles.filterBadgeText, activeFilter === 'notice' && styles.filterBadgeTextActive]}>
                    {noticeUnreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterChip, activeFilter === 'event' && styles.filterChipActive]}
              onPress={() => setActiveFilter('event')}
            >
              <Ionicons
                name="calendar-outline"
                size={14}
                color={activeFilter === 'event' ? '#FFF' : '#10B981'}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.filterChipText, activeFilter === 'event' && styles.filterChipTextActive]}>
                Events
              </Text>
              {eventUnreadCount > 0 && (
                <View style={[styles.filterBadge, activeFilter === 'event' && styles.filterBadgeActive]}>
                  <Text style={[styles.filterBadgeText, activeFilter === 'event' && styles.filterBadgeTextActive]}>
                    {eventUnreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </ScrollView>

          {/* Search */}
          <View style={styles.searchRow}>
            <Ionicons name="search" size={16} color={Colors.textMuted} style={{ marginLeft: 10 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search notifications..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor={Colors.textMuted}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} style={{ paddingRight: 10 }}>
                <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Notification Feed */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />}
        >
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>Checking for updates...</Text>
            </View>
          ) : filteredStudentNotifs.length === 0 ? (
            <View style={styles.centerBox}>
              <Ionicons
                name={loadError ? 'alert-circle-outline' : 'notifications-off-outline'}
                size={52}
                color={loadError ? '#EF4444' : Colors.textMuted}
              />
              <Text style={[styles.emptyTitle, loadError && { color: '#EF4444' }]}>
                {loadError ? 'Could Not Load Updates' : 'No Notifications'}
              </Text>
              <Text style={styles.emptyText}>
                {loadError
                  ? loadError
                  : searchQuery
                  ? 'No notifications match your search query.'
                  : activeFilter === 'all'
                  ? 'You are all caught up! No new notifications at this time.'
                  : `No ${activeFilter} notifications available.`}
              </Text>
              {loadError && (
                <TouchableOpacity
                  style={{ marginTop: 14, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingHorizontal: 20, paddingVertical: 10 }}
                  onPress={onRefresh}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Retry</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            filteredStudentNotifs.map((item) => {
              const isHw = item.type === 'homework';
              const isNotice = item.type === 'notice';
              const iconName = isHw ? 'book' : isNotice ? 'megaphone' : 'calendar';
              const iconColor = isHw ? '#3156C5' : isNotice ? '#D97706' : '#10B981';
              const iconBg = isHw ? '#F0F4FF' : isNotice ? '#FEF3C7' : '#ECFDF5';
              const badgeLabel = isHw ? 'HOMEWORK' : isNotice ? 'NOTICE' : 'EVENT';

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.notifCard, !item.isRead && styles.notifCardUnread]}
                  onPress={() => handleStudentNotifPress(item)}
                  activeOpacity={0.85}
                >
                  <View style={[styles.notifIconWrap, { backgroundColor: iconBg }]}>
                    <Ionicons name={iconName} size={20} color={iconColor} />
                  </View>

                  <View style={styles.notifContent}>
                    <View style={styles.notifMetaRow}>
                      <View style={[styles.notifTypeBadge, { backgroundColor: iconBg }]}>
                        <Text style={[styles.notifTypeBadgeText, { color: iconColor }]}>
                          {badgeLabel}
                        </Text>
                      </View>
                      {item.date ? (
                        <Text style={styles.notifDate}>{item.date}</Text>
                      ) : null}
                    </View>

                    <Text style={styles.notifTitle} numberOfLines={2}>
                      {item.title}
                    </Text>

                    {item.body ? (
                      <Text style={styles.notifBody} numberOfLines={2}>
                        {item.body}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.notifRightCol}>
                    {!item.isRead && <View style={styles.unreadDot} />}
                    <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─── RENDER TEACHER VIEW ──────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="School Circulars"
        onBackPress={() => navigation?.goBack()}
        rightAction={
          <TouchableOpacity style={styles.postBtn} onPress={() => setPostModalVisible(true)}>
            <Ionicons name="add-circle" size={16} color="#FFF" />
            <Text style={styles.postBtnText}>Post Notice</Text>
          </TouchableOpacity>
        }
      />
      <StatusBar style="dark" />
      {/* Header */}
      <View style={styles.topCard}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>School Circulars & Notices</Text>
            <Text style={styles.headerSub}>Official campus notices & announcements</Text>
          </View>
          <TouchableOpacity style={styles.postBtn} onPress={() => setPostModalVisible(true)}>
            <Ionicons name="add-circle" size={16} color="#FFF" />
            <Text style={styles.postBtnText}>Post Notice</Text>
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View style={styles.searchRow}>
          <Ionicons name="search" size={16} color={Colors.textMuted} style={{ marginLeft: 10 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search notices..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholderTextColor={Colors.textMuted}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={{ paddingRight: 10 }}>
              <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Notices Feed */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        scrollEventThrottle={200}
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y < contentSize.height - 400 || Date.now() - lastNoticeLoadMoreAt.current < 300) return;
          lastNoticeLoadMoreAt.current = Date.now();
          setVisibleNotices((count) => Math.min(count + 12, filteredNotices.length));
        }}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : filteredNotices.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons
              name={loadError ? 'alert-circle-outline' : 'notifications-off-outline'}
              size={52}
              color={loadError ? '#EF4444' : Colors.textMuted}
            />
            <Text style={[styles.emptyTitle, loadError && { color: '#EF4444' }]}>
              {loadError ? 'Could Not Load Notices' : 'No Notices Found'}
            </Text>
            <Text style={styles.emptyText}>
              {loadError
                ? loadError
                : searchQuery
                ? 'No notices match your search.'
                : 'Post a notice using the button above.'}
            </Text>
            {loadError && (
              <TouchableOpacity
                style={{ marginTop: 14, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingHorizontal: 20, paddingVertical: 10 }}
                onPress={onRefresh}
              >
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredNotices.slice(0, visibleNotices).map((notice) => {
            const attachments = notice.Attachments || [];
            const hasAttachment = attachments.length > 0;
            return (
              <TouchableOpacity
                key={notice.NoticeID}
                style={styles.noticeCard}
                onPress={() => { setActiveNotice(notice); setDetailVisible(true); }}
                activeOpacity={0.88}
              >
                <View style={styles.cardTop}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="megaphone" size={18} color={Colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.noticeTitle} numberOfLines={2}>{notice.Title}</Text>
                    <Text style={styles.noticeMeta}>
                      {notice.ClassName ? `${notice.ClassName}${notice.SectionName ? ' - ' + notice.SectionName : ''}` : 'All Classes'} · {notice.Date || notice.CreatedDate || ''}
                    </Text>
                  </View>
                </View>
                {notice.Description ? (
                  <Text style={styles.noticeDesc} numberOfLines={2}>{notice.Description}</Text>
                ) : null}
                <View style={styles.cardFooter}>
                  <View style={styles.authorRow}>
                    <Ionicons name="shield-checkmark" size={12} color={Colors.primary} />
                    <Text style={styles.authorText}>{notice.CreatedBy || 'Administration'}</Text>
                  </View>
                  {hasAttachment && (
                    <View style={styles.attachBadge}>
                      <Ionicons name="attach" size={12} color="#0284C7" />
                      <Text style={styles.attachBadgeText}>Attachment</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* ─── NOTICE DETAIL MODAL ──────────────────────────────────────────── */}
      <Modal visible={detailVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.detailSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={2}>{activeNotice?.Title}</Text>
              <TouchableOpacity onPress={() => setDetailVisible(false)}>
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.detailMeta}>
                <Ionicons name="people-outline" size={14} color={Colors.textSecondary} />
                <Text style={styles.detailMetaText}>
                  {activeNotice?.ClassName
                    ? `${activeNotice.ClassName}${activeNotice.SectionName ? ' - ' + activeNotice.SectionName : ''}`
                    : 'All Classes'}
                </Text>
              </View>
              {activeNotice?.Date && (
                <View style={[styles.detailMeta, { marginTop: 4 }]}>
                  <Ionicons name="calendar-outline" size={14} color={Colors.textSecondary} />
                  <Text style={styles.detailMetaText}>{activeNotice.Date}</Text>
                </View>
              )}
              {activeNotice?.DueDate && (
                <View style={[styles.detailMeta, { marginTop: 4 }]}>
                  <Ionicons name="alarm-outline" size={14} color="#F59E0B" />
                  <Text style={styles.detailMetaText}>Due: {activeNotice.DueDate}</Text>
                </View>
              )}
              <View style={styles.detailBody}>
                <Text style={styles.detailBodyText}>{activeNotice?.Description || 'No additional details.'}</Text>
              </View>
              {activeNotice?.Attachments && activeNotice.Attachments.length > 0 ? (
                <View style={{ marginTop: 16 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: Colors.textSecondary, marginBottom: 8, textTransform: 'uppercase' }}>
                    Attachments ({activeNotice.Attachments.length})
                  </Text>
                  {activeNotice.Attachments.map((attachment, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[styles.attachmentBtn, { marginBottom: 8 }]}
                      onPress={() => handleAttachmentPress(attachment)}
                      disabled={savingImage}
                    >
                      <Ionicons
                        name={
                          attachment.type === 'image'
                            ? 'image'
                            : attachment.type === 'pdf'
                            ? 'document-text'
                            : 'document-attach'
                        }
                        size={20}
                        color="#0284C7"
                      />
                      <View style={{ flex: 1, paddingLeft: 10 }}>
                        <Text style={styles.attachmentBtnText} numberOfLines={1}>
                          {attachment.name || 'View Attachment'}
                        </Text>
                        <Text style={styles.attachmentBtnSub}>
                          {attachment.type === 'image'
                            ? savingImage
                              ? 'Saving to Gallery...'
                              : 'Tap to save image directly to Gallery'
                            : 'Tap to open document'}
                        </Text>
                      </View>
                      <Ionicons
                        name={attachment.type === 'image' ? 'cloud-download-outline' : 'open-outline'}
                        size={18}
                        color="#0284C7"
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}

              <View style={styles.detailAuthorRow}>
                <Ionicons name="shield-checkmark" size={14} color={Colors.primary} />
                <Text style={styles.detailAuthorText}>Issued by: {activeNotice?.CreatedBy || 'Administration'}</Text>
              </View>
            </ScrollView>
          </View>
          {/* Floating Toast inside modal */}
          {!!toastMessage && (
            <View style={styles.toastContainer} pointerEvents="none">
              <View style={styles.toastPill}>
                <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                <Text style={styles.toastText}>{toastMessage}</Text>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* ─── POST NOTICE MODAL ────────────────────────────────────────────── */}
      <Modal visible={postModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.postSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: Colors.textPrimary }}>Post School Notice</Text>
                <Text style={styles.modalSub}>Broadcasts to selected class & section</Text>
              </View>
              <TouchableOpacity onPress={() => setPostModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
              {/* Class Picker */}
              <Text style={styles.inputLabel}>Class *</Text>
              <TouchableOpacity
                style={styles.dropdownBtn}
                onPress={() => { if (classes.length === 0) loadClasses(); setClassModalVisible(true); }}
              >
                <Text style={[styles.dropdownText, !selectedClassName && { color: Colors.textMuted }]}>
                  {selectedClassName || 'Select class...'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              {/* Section Picker */}
              <Text style={styles.inputLabel}>Section *</Text>
              <TouchableOpacity
                style={[styles.dropdownBtn, !selectedClassId && styles.dropdownDisabled]}
                onPress={() => selectedClassId && setSectionModalVisible(true)}
              >
                <Text style={[styles.dropdownText, !selectedSectionName && { color: Colors.textMuted }]}>
                  {selectedSectionName || (selectedClassId ? 'Select section...' : 'Select class first')}
                </Text>
                <Ionicons name="chevron-down" size={16} color={Colors.textMuted} />
              </TouchableOpacity>

              {/* Title */}
              <Text style={styles.inputLabel}>Notice Title *</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Parent-Teacher Meeting Notice"
                value={postTitle}
                onChangeText={setPostTitle}
                placeholderTextColor={Colors.textMuted}
              />

              {/* Details */}
              <Text style={styles.inputLabel}>Notice Details *</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="Enter the full notice text here..."
                value={postDetails}
                onChangeText={setPostDetails}
                multiline
                numberOfLines={4}
                placeholderTextColor={Colors.textMuted}
              />

              {/* Due Date */}
              <Text style={styles.inputLabel}>Due Date *</Text>
              <TouchableOpacity style={styles.dropdownBtn} onPress={() => setDateModalVisible(true)}>
                <Text style={styles.dropdownText}>{postDueDate}</Text>
                <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
              </TouchableOpacity>

              {/* SMS toggle */}
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleLabel}>Send SMS to Parents</Text>
                  <Text style={styles.toggleSub}>Also sends summary SMS to registered numbers</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleBtn, sendSms && styles.toggleBtnActive]}
                  onPress={() => setSendSms((v) => !v)}
                >
                  <Text style={[styles.toggleText, sendSms && styles.toggleTextActive]}>
                    {sendSms ? 'YES' : 'NO'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* File Attachment */}
              <Text style={styles.inputLabel}>Attach Document / Image (Optional)</Text>
              <TouchableOpacity style={styles.attachPickerBtn} onPress={handlePickFile}>
                <Ionicons name="cloud-upload-outline" size={20} color={Colors.primary} />
                <Text style={styles.attachPickerText} numberOfLines={1}>
                  {attachedFile ? attachedFile.name : 'Choose PDF, DOCX, or Image...'}
                </Text>
                {attachedFile && (
                  <TouchableOpacity onPress={() => setAttachedFile(null)}>
                    <Ionicons name="close-circle" size={18} color="#EF4444" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>

              {/* Publish Button */}
              <TouchableOpacity
                style={[styles.publishBtn, isPublishing && { opacity: 0.6 }]}
                onPress={handlePublish}
                disabled={isPublishing}
              >
                {isPublishing ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="send" size={18} color="#FFF" />
                    <Text style={styles.publishBtnText}>Publish Notice</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── CLASS PICKER MODAL ───────────────────────────────────────────── */}
      <Modal visible={classModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select Class</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {classes.length === 0 ? (
                <Text style={{ color: Colors.textMuted, textAlign: 'center', padding: 20 }}>No classes available.</Text>
              ) : (
                classes.map((cls) => (
                  <TouchableOpacity
                    key={cls.ClassId}
                    style={[
                      styles.pickerItem,
                      cls.ClassId === selectedClassId && styles.pickerItemActive,
                    ]}
                    onPress={() => handleSelectClass(cls)}
                  >
                    <Text style={[
                      styles.pickerItemText,
                      cls.ClassId === selectedClassId && styles.pickerItemTextActive,
                    ]}>
                      {cls.ClassName}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <TouchableOpacity style={styles.pickerCancel} onPress={() => setClassModalVisible(false)}>
              <Text style={styles.pickerCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── SECTION PICKER MODAL ─────────────────────────────────────────── */}
      <Modal visible={sectionModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select Section</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {sections.length === 0 ? (
                <Text style={{ color: Colors.textMuted, textAlign: 'center', padding: 20 }}>No sections available.</Text>
              ) : (
                sections.map((sec) => (
                  <TouchableOpacity
                    key={sec.SectionId}
                    style={[
                      styles.pickerItem,
                      sec.SectionId === selectedSectionId && styles.pickerItemActive,
                    ]}
                    onPress={() => {
                      setSelectedSectionId(sec.SectionId || '');
                      setSelectedSectionName(sec.SectionName || '');
                      setSectionModalVisible(false);
                    }}
                  >
                    <Text style={[
                      styles.pickerItemText,
                      sec.SectionId === selectedSectionId && styles.pickerItemTextActive,
                    ]}>
                      {sec.SectionName}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <TouchableOpacity style={styles.pickerCancel} onPress={() => setSectionModalVisible(false)}>
              <Text style={styles.pickerCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── DATE PICKER MODAL ────────────────────────────────────────────── */}
      <Modal visible={dateModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.dateSheet}>
            <Text style={styles.pickerTitle}>Select Due Date</Text>
            <View style={styles.datePickerRow}>
              <ScrollView style={styles.dateCol} showsVerticalScrollIndicator={false}>
                {days.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.dateItem, tempDate.getDate() === d && styles.dateItemActive]}
                    onPress={() => { const nd = new Date(tempDate); nd.setDate(d); setTempDate(nd); }}
                  >
                    <Text style={[styles.dateItemText, tempDate.getDate() === d && styles.dateItemTextActive]}>{d}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView style={styles.dateCol} showsVerticalScrollIndicator={false}>
                {months.map((m) => (
                  <TouchableOpacity
                    key={m.value}
                    style={[styles.dateItem, tempDate.getMonth() === m.value && styles.dateItemActive]}
                    onPress={() => { const nd = new Date(tempDate); nd.setMonth(m.value); setTempDate(nd); }}
                  >
                    <Text style={[styles.dateItemText, tempDate.getMonth() === m.value && styles.dateItemTextActive]}>{m.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView style={styles.dateCol} showsVerticalScrollIndicator={false}>
                {years.map((y) => (
                  <TouchableOpacity
                    key={y}
                    style={[styles.dateItem, tempDate.getFullYear() === y && styles.dateItemActive]}
                    onPress={() => { const nd = new Date(tempDate); nd.setFullYear(y); setTempDate(nd); }}
                  >
                    <Text style={[styles.dateItemText, tempDate.getFullYear() === y && styles.dateItemTextActive]}>{y}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <View style={styles.dateActions}>
              <TouchableOpacity style={styles.dateCancelBtn} onPress={() => setDateModalVisible(false)}>
                <Text style={styles.dateCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dateConfirmBtn}
                onPress={() => {
                  setPostDueDate(buildDateFromParts(tempDate.getDate(), tempDate.getMonth(), tempDate.getFullYear()));
                  setDateModalVisible(false);
                }}
              >
                <Text style={styles.dateConfirmText}>Set Date</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  topCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm },
  headerTitle: { ...Typography.titleSmall, fontWeight: '800', color: Colors.textPrimary },
  headerSub: { ...Typography.caption, color: Colors.textMuted, marginTop: 2 },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#F0F4FF',
    borderRadius: Radius.full,
  },
  markAllText: { fontSize: 12, fontWeight: '700', color: Colors.primary, fontFamily: Fonts.bold },
  filterScrollView: { marginTop: Spacing.xs, marginBottom: Spacing.sm },
  filterScrollContent: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
    marginRight: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterChipText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, fontFamily: Fonts.semiBold },
  filterChipTextActive: { color: '#FFF', fontWeight: '700', fontFamily: Fonts.bold },
  filterBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    marginLeft: 6,
  },
  filterBadgeActive: {
    backgroundColor: '#FFF',
  },
  filterBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '800', fontFamily: Fonts.extraBold },
  filterBadgeTextActive: { color: Colors.primary },

  // Student Notification Card
  notifCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  notifCardUnread: {
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
    backgroundColor: '#F6F8FC',
  },
  notifIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifContent: { flex: 1, paddingHorizontal: 12 },
  notifMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  notifTypeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  notifTypeBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5, fontFamily: Fonts.extraBold },
  notifDate: { fontSize: 11, color: Colors.textMuted, fontFamily: Fonts.regular },
  notifTitle: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary, fontFamily: Fonts.bold },
  notifBody: { fontSize: 12, color: Colors.textSecondary, marginTop: 2, lineHeight: 17, fontFamily: Fonts.regular },
  notifRightCol: { alignItems: 'center', gap: 8 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },

  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
  postBtnText: { color: '#FFF', fontWeight: '700', fontSize: 13, fontFamily: Fonts.bold },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    height: 40,
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: 8,
    fontSize: 13,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.base },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 10 },
  loadingText: { color: Colors.textMuted, fontSize: 13, fontFamily: Fonts.regular },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginTop: 8, fontFamily: Fonts.bold },
  emptyText: { color: Colors.textMuted, fontSize: 13, textAlign: 'center', paddingHorizontal: 20, marginTop: 4, fontFamily: Fonts.regular },

  // Teacher Notice Card
  noticeCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeTitle: { fontSize: 14, fontWeight: '800', color: Colors.textPrimary, lineHeight: 20, fontFamily: Fonts.extraBold },
  noticeMeta: { fontSize: 11, color: Colors.textMuted, marginTop: 2, fontFamily: Fonts.regular },
  noticeDesc: { fontSize: 13, color: Colors.textSecondary, marginTop: 8, lineHeight: 18, fontFamily: Fonts.regular },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  authorText: { fontSize: 11, color: Colors.textMuted, fontFamily: Fonts.regular },
  attachBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  attachBadgeText: { fontSize: 10, fontWeight: '700', color: '#0284C7', fontFamily: Fonts.bold },

  // Modals & Detail
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  detailSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: Spacing.base,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary, flex: 1, paddingRight: 10, fontFamily: Fonts.extraBold },
  modalSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2, fontFamily: Fonts.regular },
  detailMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailMetaText: { fontSize: 12, color: Colors.textSecondary, fontFamily: Fonts.regular },
  detailBody: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  detailBodyText: { fontSize: 14, color: Colors.textPrimary, lineHeight: 22, fontFamily: Fonts.regular },
  attachmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: Radius.md,
    padding: 12,
  },
  attachmentBtnText: { fontSize: 13, fontWeight: '700', color: '#0369A1', fontFamily: Fonts.bold },
  attachmentBtnSub: { fontSize: 11, color: '#0284C7', marginTop: 2, fontFamily: Fonts.regular },
  detailAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  detailAuthorText: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular },

  // Post Modal
  postSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.base,
    maxHeight: '90%',
    flex: 1,
  },
  inputLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, marginBottom: 4, marginTop: 12, fontFamily: Fonts.bold },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  dropdownDisabled: { opacity: 0.5 },
  dropdownText: { fontSize: 13, color: Colors.textPrimary, fontFamily: Fonts.regular },
  textInput: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  textArea: { height: 90, textAlignVertical: 'top' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
  },
  toggleLabel: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary, fontFamily: Fonts.bold },
  toggleSub: { fontSize: 11, color: Colors.textMuted, fontFamily: Fonts.regular },
  toggleBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  toggleBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  toggleText: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary, fontFamily: Fonts.bold },
  toggleTextActive: { color: '#FFF' },
  attachPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  attachPickerText: { flex: 1, fontSize: 13, color: Colors.textPrimary, fontFamily: Fonts.regular },
  publishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    paddingVertical: 15,
    marginTop: 20,
    marginBottom: 10,
  },
  publishBtnText: { fontSize: 15, fontWeight: '800', color: '#FFF', fontFamily: Fonts.extraBold },

  // Pickers
  pickerSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    maxHeight: '70%',
  },
  pickerTitle: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary, marginBottom: Spacing.base, fontFamily: Fonts.extraBold },
  pickerItem: {
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    marginBottom: 6,
    backgroundColor: Colors.surfaceElevated,
  },
  pickerItemActive: { backgroundColor: Colors.primary },
  pickerItemText: { fontSize: 14, color: Colors.textPrimary, fontWeight: '600', fontFamily: Fonts.semiBold },
  pickerItemTextActive: { color: '#FFF' },
  pickerCancel: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  pickerCancelText: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary, fontFamily: Fonts.bold },

  // Date Picker
  dateSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    maxHeight: '60%',
  },
  datePickerRow: { flexDirection: 'row', gap: 8, maxHeight: 200 },
  dateCol: { flex: 1 },
  dateItem: {
    paddingVertical: 10,
    borderRadius: Radius.md,
    alignItems: 'center',
    marginBottom: 4,
  },
  dateItemActive: { backgroundColor: Colors.primary },
  dateItemText: { fontSize: 14, color: Colors.textPrimary, fontWeight: '600', fontFamily: Fonts.semiBold },
  dateItemTextActive: { color: '#FFF' },
  dateActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  dateCancelBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    paddingVertical: 13,
    alignItems: 'center',
  },
  dateCancelText: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary, fontFamily: Fonts.bold },
  dateConfirmBtn: {
    flex: 1,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 13,
    alignItems: 'center',
  },
  dateConfirmText: { fontSize: 14, fontWeight: '700', color: '#FFF', fontFamily: Fonts.bold },

  // Toast
  toastContainer: {
    position: 'absolute',
    top: 70,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17243A',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.full,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 10,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    fontFamily: Fonts.bold,
  },
});
