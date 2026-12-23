import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import { fetchStudentNotices, type NoticeRecord } from '../../api/studentPortal';
import type { AppScreenProps } from '../../navigation/types';
import type { ParsedAttachment } from '../../utils/attachmentUtils';
import { saveImageToGallery, isImageFile } from '../../utils/mediaSaveUtils';
import { ModuleHeader } from '../../components/ModuleHeader';
import { readModuleCache, writeModuleCache } from '../../utils/moduleCache';
import { recentFirst } from '../../utils/recentFirst';

const noticesCache = new Map<string, { items: NoticeRecord[]; fetchedAt: number }>();
const NOTICES_CACHE_MS = 60_000;

export function StudentNoticesScreen(props: AppScreenProps<'StudentNotices'>) {
  const { user } = useAuthStore();
  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const lastLoadMoreAt = useRef(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'All' | 'Attachments'>('All');

  // Preview & Download Modal State
  const [previewModalVisible, setPreviewModalVisible] = useState(false);
  const [activeNotice, setActiveNotice] = useState<NoticeRecord | null>(null);
  const [activeAttachment, setActiveAttachment] = useState<ParsedAttachment | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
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

  const loadNotices = async (force = false) => {
    if (!user) return;
    const key = `${user.user_id}|${user.school_id}|${user.class_id}|${user.section_id}|${user.academic_year_id}`;
    let cached = noticesCache.get(key);
    if (!cached) {
      const saved = await readModuleCache<NoticeRecord>('notices', key);
      if (saved) {
        cached = saved;
        noticesCache.set(key, saved);
      }
    }
    if (useAuthStore.getState().user?.user_id !== user.user_id) return;
    if (cached) setNotices(cached.items);
    if (!force && cached && Date.now() - cached.fetchedAt < NOTICES_CACHE_MS) {
      setLoading(false);
      return;
    }
    try {
      setLoading(!cached);
      setLoadError(false);
      const list = await fetchStudentNotices(
        user.school_id,
        user.class_id ?? '0',
        user.section_id ?? '0',
        user.academic_year_id ?? '0',
        user.user_id
      );
      if (useAuthStore.getState().user?.user_id === user.user_id) {
        noticesCache.set(key, { items: list, fetchedAt: Date.now() });
        setNotices(list);
        writeModuleCache('notices', key, list);
      }
    } catch (e) {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const key = `${user?.user_id}|${user?.school_id}|${user?.class_id}|${user?.section_id}|${user?.academic_year_id}`;
    setNotices(noticesCache.get(key)?.items || []);
    loadNotices();
  }, [user?.user_id, user?.class_id, user?.section_id, user?.school_id, user?.academic_year_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadNotices(true);
  };

  const handleOpenPreview = (item: NoticeRecord, attachment: ParsedAttachment) => {
    setActiveNotice(item);
    setActiveAttachment(attachment);
    setDownloadSuccess(null);
    setPreviewModalVisible(true);
  };

  const handleDownload = async (url?: string, fileName?: string, type?: string) => {
    const targetUrl = url || activeAttachment?.url || activeNotice?.AttachmentUrl;
    const targetName = fileName || activeAttachment?.name || activeNotice?.AttachmentName || 'Notice_Document';
    const targetType = type || activeAttachment?.type;

    if (!targetUrl) {
      Alert.alert('Download Notice', 'No attachment URL is available for this notice.');
      return;
    }

    // Direct Gallery saving for image attachments (no browser/Chrome)
    if (targetType === 'image' || isImageFile(targetName, targetUrl)) {
      if (savingImage) return;
      setSavingImage(true);
      try {
        const res = await saveImageToGallery(targetUrl, targetName);
        if (res.success) {
          showToast('Image saved to Gallery');
          setDownloadSuccess('Image saved to Gallery');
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

    // Documents (PDF/Doc) open via native viewer
    setDownloading(true);
    setDownloadSuccess(null);
    try {
      await Linking.openURL(targetUrl);
      setDownloadSuccess(`Opened download for "${targetName}"!`);
    } catch (e) {
      Alert.alert('Download Error', 'Could not open download link on this device.');
    } finally {
      setDownloading(false);
    }
  };

  const filteredNotices = useMemo(() => recentFirst(notices.filter((n) => {
    const matchesSearch =
      (n.Title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (n.Description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (n.CreatedBy || '').toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (filterType === 'Attachments') return n.Attachments && n.Attachments.length > 0;
    return true;
  }), (notice) => notice.CreatedDate || notice.Date), [notices, searchQuery, filterType]);

  useEffect(() => setVisibleCount(12), [searchQuery, filterType, user?.user_id]);

  const getFileType = (fileName?: string, url?: string): 'image' | 'pdf' | 'doc' => {
    const raw = (fileName || url || '').toLowerCase();
    const ext = raw.split('.').pop()?.split('?')[0] || '';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) return 'image';
    if (ext === 'pdf') return 'pdf';
    return 'doc';
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader title="School Notices" onBackPress={() => props.navigation?.goBack()} />
      {/* Search and Filters Header */}
      <View style={styles.headerBox}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search school notices & circulars..."
            placeholderTextColor={Colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterChip, filterType === 'All' && styles.filterChipActive]}
            onPress={() => setFilterType('All')}
          >
            <Text
              style={[styles.filterChipText, filterType === 'All' && styles.filterChipTextActive]}
            >
              All Notices ({notices.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filterType === 'Attachments' && styles.filterChipActive]}
            onPress={() => setFilterType('Attachments')}
          >
            <Ionicons
              name="attach"
              size={14}
              color={filterType === 'Attachments' ? '#FFFFFF' : Colors.textSecondary}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.filterChipText,
                filterType === 'Attachments' && styles.filterChipTextActive,
              ]}
            >
              With Files ({notices.filter((n) => !!n.AttachmentUrl).length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Notices List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        scrollEventThrottle={200}
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y < contentSize.height - 400 || Date.now() - lastLoadMoreAt.current < 300) return;
          lastLoadMoreAt.current = Date.now();
          setVisibleCount((count) => Math.min(count + 12, filteredNotices.length));
        }}
      >
        {loading ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : loadError ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Notices could not load</Text>
            <Text style={styles.emptySub}>Pull down to try again.</Text>
          </View>
        ) : filteredNotices.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconBg}>
              <Ionicons name="megaphone-outline" size={42} color={Colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No Notices Found</Text>
            <Text style={styles.emptySub}>
              {searchQuery
                ? 'No notices match your current search.'
                : 'There are no notices published for your class at this time.'}
            </Text>
          </View>
        ) : (
          filteredNotices.slice(0, visibleCount).map((notice, idx) => {
            return (
              <View key={notice.NoticeID || `notice-${idx}`} style={styles.noticeCard}>
                {/* Header Row */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.noticeBadge}>
                    <Ionicons name="megaphone" size={13} color="#D97706" />
                    <Text style={styles.noticeBadgeText}>OFFICIAL NOTICE</Text>
                  </View>
                  <Text style={styles.dateText}>{notice.Date || 'Recent'}</Text>
                </View>

                {/* Notice Title & Body */}
                <Text style={styles.noticeTitle}>{notice.Title}</Text>
                {notice.Description ? (
                  <Text style={styles.noticeDesc}>{notice.Description}</Text>
                ) : null}

                {/* Attachments Mapping */}
                {notice.Attachments && notice.Attachments.length > 0 && (
                  <View style={styles.attachmentsContainer}>
                    {notice.Attachments.map((attachment, attIdx) => (
                      <View key={`att-${attIdx}`} style={{ marginBottom: attIdx < notice.Attachments!.length - 1 ? 8 : 0 }}>
                        {/* Inline Image Preview */}
                        {attachment.type === 'image' && attachment.url && (
                          <TouchableOpacity
                            activeOpacity={0.9}
                            onPress={() => handleOpenPreview(notice, attachment)}
                            style={[styles.imageBannerWrap, { marginBottom: 6 }]}
                          >
                            <Image
                              source={{ uri: attachment.url }}
                              style={styles.imageBanner}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        )}
                        
                        {/* Attachment Chip */}
                        <View style={styles.attachmentBox}>
                          <TouchableOpacity
                            style={styles.attachmentLeft}
                            activeOpacity={0.8}
                            onPress={() => handleOpenPreview(notice, attachment)}
                          >
                            <View
                              style={[
                                styles.fileIconCircle,
                                {
                                  backgroundColor:
                                    attachment.type === 'pdf'
                                      ? '#FEE2E2'
                                      : attachment.type === 'image'
                                      ? '#E0F2FE'
                                      : '#DCFCE7',
                                },
                              ]}
                            >
                              <Ionicons
                                name={
                                  attachment.type === 'pdf'
                                    ? 'document-text'
                                    : attachment.type === 'image'
                                    ? 'image'
                                    : 'document-outline'
                                }
                                size={18}
                                color={
                                  attachment.type === 'pdf'
                                    ? '#DC2626'
                                    : attachment.type === 'image'
                                    ? '#0284C7'
                                    : '#16A34A'
                                }
                              />
                            </View>
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <Text style={styles.attachmentFileName} numberOfLines={1}>
                                {attachment.name}
                              </Text>
                              <Text style={styles.attachmentMeta}>
                                {attachment.type.toUpperCase()} · Tap to View
                              </Text>
                            </View>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.downloadIconBtn}
                            activeOpacity={0.75}
                            onPress={() => handleDownload(attachment.url, attachment.name, attachment.type)}
                          >
                            <Ionicons
                              name={attachment.type === 'image' ? 'cloud-download-outline' : 'download-outline'}
                              size={16}
                              color="#0284C7"
                            />
                            <Text style={styles.downloadIconBtnText}>
                              {attachment.type === 'image' ? 'Save' : 'Download'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {/* Footer Issuer */}
                <View style={styles.cardFooter}>
                  <Ionicons name="shield-checkmark" size={14} color="#3156C5" />
                  <Text style={styles.issuerText}>
                    Issued by {notice.CreatedBy || 'School Administration'}
                    {notice.ClassName ? ` · Class ${notice.ClassName}` : ''}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Document & Image Preview Modal */}
      <Modal visible={previewModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            {/* Modal Header */}
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <View style={styles.modalTagRow}>
                  <View style={styles.formatTag}>
                    <Ionicons name="document-text" size={12} color="#FFFFFF" />
                    <Text style={styles.formatTagText}>OFFICIAL NOTICE FILE</Text>
                  </View>
                </View>
                <Text style={styles.modalNoticeTitle} numberOfLines={1}>
                  {activeNotice?.Title}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPreviewModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Content Sheet */}
            <View style={styles.sheetPaper}>
              {/* If Image Attachment, show full photo */}
              {activeNotice?.AttachmentUrl &&
              getFileType(activeNotice.AttachmentName, activeNotice.AttachmentUrl) === 'image' ? (
                <View style={styles.fullImageWrap}>
                  <Image
                    source={{ uri: activeNotice.AttachmentUrl }}
                    style={styles.fullImage}
                    resizeMode="contain"
                  />
                </View>
              ) : (
                <View style={styles.docVisualCard}>
                  <Ionicons name="reader-outline" size={46} color="#3156C5" />
                  <Text style={styles.docVisualTitle}>Verified Notice Document</Text>
                  <Text style={styles.docVisualSub}>
                    {activeNotice?.AttachmentName || 'Notice Attachment'}
                  </Text>
                </View>
              )}

              {/* Notice Details Summary */}
              <View style={styles.detailsSummary}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Title:</Text>
                  <Text style={styles.detailVal}>{activeNotice?.Title}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Issued By:</Text>
                  <Text style={styles.detailVal}>
                    {activeNotice?.CreatedBy || 'School Administration'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Date:</Text>
                  <Text style={styles.detailVal}>{activeNotice?.Date || 'Recent'}</Text>
                </View>
              </View>

              {downloadSuccess && (
                <View style={styles.successBox}>
                  <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                  <Text style={styles.successText}>{downloadSuccess}</Text>
                </View>
              )}
            </View>

            {/* Modal Actions */}
            <View style={styles.modalActionBar}>
              <TouchableOpacity
                style={styles.primaryDownloadBtn}
                onPress={() => handleDownload()}
                disabled={downloading || savingImage}
                activeOpacity={0.85}
              >
                {downloading || savingImage ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name={
                        (activeAttachment?.type === 'image' ||
                          getFileType(activeNotice?.AttachmentName, activeNotice?.AttachmentUrl) === 'image')
                          ? 'cloud-download-outline'
                          : 'download'
                      }
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryDownloadText}>
                      {(activeAttachment?.type === 'image' ||
                        getFileType(activeNotice?.AttachmentName, activeNotice?.AttachmentUrl) === 'image')
                        ? 'Save Image to Gallery'
                        : 'Download & Open Document'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating Success Toast */}
      {!!toastMessage && (
        <View style={styles.toastContainer} pointerEvents="none">
          <View style={styles.toastPill}>
            <Ionicons name="checkmark-circle" size={18} color="#10B981" />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerBox: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F3F9',
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Colors.textPrimary,
    padding: 0,
    fontFamily: Fonts.regular,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#F0F3F9',
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  emptySub: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 280,
    fontFamily: Fonts.regular,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 12,
    fontFamily: Fonts.regular,
  },
  attachmentsContainer: { marginTop: 8 },
  noticeCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  noticeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  noticeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
    letterSpacing: 0.5,
    fontFamily: Fonts.extraBold,
  },
  dateText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  noticeTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 22,
    marginBottom: 4,
    fontFamily: Fonts.bold,
  },
  noticeDesc: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: 10,
    fontFamily: Fonts.regular,
  },
  imageBannerWrap: {
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: '#F0F3F9',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  imageBanner: {
    width: '100%',
    height: 170,
  },
  attachmentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E3E8F0',
    marginBottom: 10,
  },
  attachmentLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  fileIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachmentFileName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  attachmentMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  downloadIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  downloadIconBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
    fontFamily: Fonts.bold,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F0F3F9',
  },
  issuerText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.base,
    maxHeight: '90%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTagRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  formatTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D97706',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    gap: 4,
  },
  formatTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    fontFamily: Fonts.extraBold,
  },
  modalNoticeTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  sheetPaper: {
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fullImageWrap: {
    width: '100%',
    height: 250,
    backgroundColor: '#1E293B',
    borderRadius: Radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  docVisualCard: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: '#F0F4FF',
    borderRadius: Radius.md,
    marginBottom: 12,
  },
  docVisualTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E3A8A',
    marginTop: 8,
    fontFamily: Fonts.bold,
  },
  docVisualSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
    fontFamily: Fonts.regular,
  },
  detailsSummary: {
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    fontFamily: Fonts.semiBold,
  },
  detailVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#DCFCE7',
    padding: 8,
    borderRadius: 6,
  },
  successText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#16A34A',
    fontFamily: Fonts.semiBold,
  },
  modalActionBar: {
    marginTop: Spacing.md,
  },
  primaryDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284C7',
    paddingVertical: 13,
    borderRadius: Radius.md,
    gap: 8,
  },
  primaryDownloadText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  // ─── TOAST NOTIFICATION STYLES ─────────────────────────────────────────────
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
