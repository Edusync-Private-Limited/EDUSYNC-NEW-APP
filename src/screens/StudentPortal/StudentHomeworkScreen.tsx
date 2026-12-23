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
  RefreshControl,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import { useHomeworkStore, type HomeworkItem, type Attachment } from '../../state/homeworkStore';
import { useAuthStore } from '../../state/authStore';
import { fetchStudentHomework } from '../../api/studentPortal';
import type { AppScreenProps } from '../../navigation/types';
import { saveImageToGallery, isImageFile } from '../../utils/mediaSaveUtils';
import { ModuleHeader } from '../../components/ModuleHeader';
import { readModuleCache, writeModuleCache } from '../../utils/moduleCache';
import { recentFirst } from '../../utils/recentFirst';

const homeworkCache = new Map<string, { items: HomeworkItem[]; fetchedAt: number }>();
const HOMEWORK_CACHE_MS = 60_000;

export function StudentHomeworkScreen(props: AppScreenProps<'StudentHomework'>) {
  const { user } = useAuthStore();
  const { homeworkList, setHomeworkList, toggleCompletion } = useHomeworkStore();
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Completed'>('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const lastLoadMoreAt = useRef(0);

  // File Preview & Download Modal
  const [previewModalVisible, setPreviewModalVisible] = useState(false);
  const [activeFile, setActiveFile] = useState<Attachment | null>(null);
  const [activeSubject, setActiveSubject] = useState('');
  const [activeTeacher, setActiveTeacher] = useState('');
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

  const loadHomework = async (force = false) => {
    if (!user) return;
    const key = `${user.user_id}|${user.school_id}|${user.class_id}|${user.section_id}|${user.academic_year_id}`;
    let cached = homeworkCache.get(key);
    if (!cached) {
      const saved = await readModuleCache<HomeworkItem>('homework', key);
      if (saved) {
        cached = saved;
        homeworkCache.set(key, saved);
      }
    }
    if (useAuthStore.getState().user?.user_id !== user.user_id) return;
    if (cached) setHomeworkList(cached.items);
    if (!force && cached && Date.now() - cached.fetchedAt < HOMEWORK_CACHE_MS) {
      setLoading(false);
      return;
    }
    try {
      setLoading(!cached);
      const list = await fetchStudentHomework(
        user.school_id,
        user.class_id ?? '0',
        user.section_id ?? '0',
        user.academic_year_id ?? '0',
        user.user_id
      );

      const validItems = (list || []).filter(item => {
        const anyItem = item as any;
        const title = (item.Title || anyItem.TaskTitle || '').trim();
        const desc = (item.Description || item.Details || '').trim();
        const subj = (item.SubjectName || anyItem.ClassName || '').trim();
        return title !== '' || desc !== '' || subj !== '';
      });

      const mapped: HomeworkItem[] = validItems.map((item, idx) => {
        const anyItem = item as any;
        const attachments: Attachment[] = (item.Attachments || []).map(att => ({
          name: att.name || 'Homework_Attachment',
          size: 'Attached File',
          type: att.type,
          url: att.url,
        }));

        const subj = item.SubjectName || 'General';
        const title = item.Title || anyItem.TaskTitle || (item.Description ? item.Description.slice(0, 40) : subj);
        const description = (item.Description || item.Details || '').trim();

        return {
          id: item.HomeworkID || `hw-${idx}`,
          subject: subj,
          title: title,
          description: description,
          assignedDate: item.GivenDate || item.CreatedDate || '',
          dueDate: item.SubmissionDate || item.DueDate || 'Due date not specified',
          teacher: item.TeacherName || item.CreatedBy || 'Teacher',
          targetClass: user?.class_name ? `Class ${user.class_name}` : '',
          isCompleted: false,
          tagColor: ['#3B82F6', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899'][idx % 5],
          attachments,
          submissions: [],
        };
      });

      if (useAuthStore.getState().user?.user_id === user.user_id) {
        homeworkCache.set(key, { items: mapped, fetchedAt: Date.now() });
        setHomeworkList(mapped);
        writeModuleCache('homework', key, mapped);
      }
    } catch (e) {
      console.warn('Failed to load homework:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const key = `${user?.user_id}|${user?.school_id}|${user?.class_id}|${user?.section_id}|${user?.academic_year_id}`;
    setHomeworkList(homeworkCache.get(key)?.items || []);
    loadHomework();
  }, [user?.user_id, user?.class_id, user?.section_id, user?.school_id, user?.academic_year_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadHomework(true);
  };

  const handleOpenAttachment = (file: Attachment, item: HomeworkItem) => {
    setActiveFile(file);
    setActiveSubject(item.subject);
    setActiveTeacher(item.teacher);
    setDownloadSuccess(null);
    setPreviewModalVisible(true);
  };

  const handleDownloadFile = async (customFile?: Attachment) => {
    const file = customFile || activeFile;
    if (!file?.url) {
      Alert.alert('Download Error', 'File URL is not available.');
      return;
    }

    // Direct Gallery saving for image attachments (no browser/Chrome)
    if (file.type === 'image' || isImageFile(file.name, file.url)) {
      if (savingImage) return;
      setSavingImage(true);
      try {
        const res = await saveImageToGallery(file.url, file.name);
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
      await Linking.openURL(file.url);
      setDownloadSuccess(`Opened download for "${file.name}"!`);
    } catch (e) {
      Alert.alert('Download Error', 'Could not open download link on this device.');
    } finally {
      setDownloading(false);
    }
  };

  const filteredTasks = useMemo(() => recentFirst(homeworkList.filter((t) => {
    if (filter === 'Pending') return !t.isCompleted;
    if (filter === 'Completed') return t.isCompleted;
    return true;
  }), (task) => task.assignedDate), [homeworkList, filter]);

  useEffect(() => setVisibleCount(12), [filter, user?.user_id]);

  const pendingCount = homeworkList.filter((t) => !t.isCompleted).length;
  const completedCount = homeworkList.filter((t) => t.isCompleted).length;

  const classDisplay = user?.class_name
    ? `Class ${user.class_name}${user.section_name ? ' - ' + user.section_name : ''}`
    : 'Student';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Homework & Diary"
        subtitle={classDisplay}
        onBackPress={() => props.navigation?.goBack()}
      />
      {/* Header Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>{classDisplay} Homework Diary</Text>
            <Text style={styles.summarySub}>Academic Session · Daily Submissions</Text>
          </View>
          <View style={styles.badgeProgress}>
            <Text style={styles.badgeProgressText}>
              {completedCount}/{homeworkList.length} Done
            </Text>
          </View>
        </View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          {(['All', 'Pending', 'Completed'] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.filterPill, filter === tab && styles.filterPillActive]}
              onPress={() => setFilter(tab)}
            >
              <Text style={[styles.filterPillText, filter === tab && styles.filterPillTextActive]}>
                {tab} {tab === 'Pending' ? `(${pendingCount})` : tab === 'Completed' ? `(${completedCount})` : `(${homeworkList.length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Homework List */}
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
          setVisibleCount((count) => Math.min(count + 12, filteredTasks.length));
        }}
      >
        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : filteredTasks.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={52} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No Homework Available</Text>
            <Text style={styles.emptySub}>
              {filter === 'All'
                ? 'There are currently no homework assignments posted for your section.'
                : filter === 'Pending'
                ? 'Great job! You have no pending homework tasks.'
                : 'No completed homework tasks yet.'}
            </Text>
          </View>
        ) : (
          filteredTasks.slice(0, visibleCount).map((task) => {
            const hasDistinctDesc =
              task.description &&
              task.description.trim() !== '' &&
              task.description.trim().toLowerCase() !== task.title.trim().toLowerCase();

            return (
              <View key={task.id} style={[styles.taskCard, task.isCompleted && styles.taskCardCompleted]}>
                {/* Header */}
                <View style={styles.cardHeader}>
                  <View style={[styles.subjectBadge, { backgroundColor: `${task.tagColor}15` }]}>
                    <Text style={[styles.subjectBadgeText, { color: task.tagColor }]}>{task.subject}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.statusToggle, task.isCompleted ? styles.statusToggleDone : styles.statusTogglePending]}
                    onPress={() => toggleCompletion(task.id)}
                  >
                    <Ionicons
                      name={task.isCompleted ? 'checkmark-circle' : 'ellipse-outline'}
                      size={18}
                      color={task.isCompleted ? '#16A34A' : Colors.textMuted}
                    />
                    <Text style={[styles.statusToggleText, task.isCompleted && styles.statusToggleTextDone]}>
                      {task.isCompleted ? 'Done' : 'Mark Done'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Title & Optional Description */}
                <Text style={styles.taskTitle}>{task.title}</Text>
                {hasDistinctDesc && <Text style={styles.taskDesc}>{task.description}</Text>}

                {/* Meta Row: Teacher & Due Date */}
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Ionicons name="person-outline" size={14} color={Colors.textMuted} />
                    <Text style={styles.metaText}>{task.teacher}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Ionicons name="time-outline" size={14} color="#EF4444" />
                    <Text style={[styles.metaText, { color: '#DC2626', fontWeight: '600' }]}>
                      Due: {task.dueDate}
                    </Text>
                  </View>
                </View>

                {/* Teacher Uploaded Attachments */}
                {task.attachments.length > 0 && (
                  <View style={styles.attachmentsContainer}>
                    <Text style={styles.attachmentsHeader}>
                      Teacher Uploaded Worksheets & Attachments ({task.attachments.length}):
                    </Text>
                    {task.attachments.map((file, idx) => (
                      <View key={idx} style={{ marginBottom: idx < task.attachments.length - 1 ? 8 : 0 }}>
                        {/* Inline Image Preview if photo */}
                        {file.type === 'image' && file.url && (
                          <TouchableOpacity
                            activeOpacity={0.9}
                            onPress={() => handleOpenAttachment(file, task)}
                            style={{
                              marginBottom: 6,
                              borderRadius: Radius.md,
                              overflow: 'hidden',
                              backgroundColor: '#F0F3F9',
                              borderWidth: 1,
                              borderColor: Colors.border,
                            }}
                          >
                            <Image
                              source={{ uri: file.url }}
                              style={{ width: '100%', height: 160 }}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.fileRow}
                          onPress={() => handleOpenAttachment(file, task)}
                          activeOpacity={0.75}
                        >
                          <View style={styles.fileIconWrap}>
                            <Ionicons
                              name={file.type === 'pdf' ? 'document-text' : file.type === 'image' ? 'image' : 'document-outline'}
                              size={18}
                              color={file.type === 'pdf' ? '#DC2626' : file.type === 'image' ? '#0284C7' : '#10B981'}
                            />
                          </View>
                          <View style={styles.fileInfo}>
                            <Text style={styles.fileName} numberOfLines={1}>
                              {file.name}
                            </Text>
                            <Text style={styles.fileMeta}>
                              {file.type.toUpperCase()} · Tap to View / Download
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.downloadBtn}
                            onPress={() => {
                              if (file.type === 'image') {
                                handleDownloadFile(file);
                              } else if (file.url) {
                                Linking.openURL(file.url);
                              } else {
                                handleOpenAttachment(file, task);
                              }
                            }}
                          >
                            <Ionicons
                              name={file.type === 'image' ? 'cloud-download-outline' : 'download-outline'}
                              size={15}
                              color="#0284C7"
                            />
                            <Text style={styles.downloadBtnText}>
                              {file.type === 'image' ? 'Save' : 'Download'}
                            </Text>
                          </TouchableOpacity>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

              </View>
            );
          })
        )}
      </ScrollView>

      {/* ─── ATTACHMENT VIEWER & DOWNLOAD MODAL (Fee Receipt Style) ─── */}
      <Modal visible={previewModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.documentModalSheet}>
            {/* Modal Header */}
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleCol}>
                <View style={styles.modalHeaderTagRow}>
                  <View style={styles.formatTag}>
                    <Ionicons
                      name={activeFile?.type === 'pdf' ? 'document-text' : 'image'}
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.formatTagText}>
                      {activeFile?.type.toUpperCase() || 'ATTACHMENT'}
                    </Text>
                  </View>
                  <Text style={styles.modalSubjectTag}>{activeSubject}</Text>
                </View>
                <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                  {activeFile?.name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPreviewModalVisible(false)}>
                <Ionicons name="close-circle" size={26} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Document Sheet Presentation */}
            <View style={styles.sheetPaper}>
              {/* Watermark Crest */}
              <View style={styles.watermarkBox}>
                <Ionicons name="school-outline" size={72} color="rgba(37,99,235,0.06)" />
                <Text style={styles.watermarkText}>UNICAMPUS HIGH SCHOOL</Text>
              </View>

              {/* School Header */}
              <View style={styles.sheetHeaderInfo}>
                <Text style={styles.schoolTitle}>UNICAMPUS HIGH SCHOOL</Text>
                <Text style={styles.schoolSubtitle}>CBSE Affiliation No: 3630124 · Hyderabad</Text>
                <Text style={styles.sheetDept}>Digital Homework Repository · Session 2026-27</Text>
                <View style={styles.sheetDivider} />
              </View>

              {/* Document Info */}
              <View style={styles.docDetailsCard}>
                <View style={styles.docDetailRow}>
                  <Text style={styles.docDetailLabel}>Document Title:</Text>
                  <Text style={styles.docDetailValue} numberOfLines={1}>
                    {activeFile?.name}
                  </Text>
                </View>
                <View style={styles.docDetailRow}>
                  <Text style={styles.docDetailLabel}>Uploaded By:</Text>
                  <Text style={styles.docDetailValue}>{activeTeacher || 'Subject Teacher'}</Text>
                </View>
                <View style={styles.docDetailRow}>
                  <Text style={styles.docDetailLabel}>File Size / Format:</Text>
                  <Text style={styles.docDetailValue}>
                    {activeFile?.size} · Printable {activeFile?.type.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.docDetailRow}>
                  <Text style={styles.docDetailLabel}>Status:</Text>
                  <Text style={[styles.docDetailValue, { color: '#16A34A', fontWeight: '700' }]}>
                    Verified & Ready for Download
                  </Text>
                </View>
              </View>

              {/* Visual Preview / Sheet Container */}
              {activeFile?.url && activeFile?.type === 'image' ? (
                <View
                  style={{
                    width: '100%',
                    height: 280,
                    borderRadius: Radius.md,
                    overflow: 'hidden',
                    backgroundColor: '#1E293B',
                    marginVertical: Spacing.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Image
                    source={{ uri: activeFile.url }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="contain"
                  />
                </View>
              ) : (
                <View style={styles.previewContainerBox}>
                  <Ionicons
                    name={activeFile?.type === 'pdf' ? 'reader-outline' : 'image-outline'}
                    size={42}
                    color="#3156C5"
                  />
                  <Text style={styles.previewContainerTitle}>
                    {activeFile?.type === 'pdf'
                      ? 'Official Worksheet & Problems Document'
                      : 'Classroom Reference Document'}
                  </Text>
                  <Text style={styles.previewContainerSub}>
                    Tap the Download button below to open and save this file directly to your device.
                  </Text>
                </View>
              )}

              {/* Download Feedback */}
              {downloadSuccess && (
                <View style={styles.downloadSuccessBox}>
                  <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
                  <Text style={styles.downloadSuccessText}>{downloadSuccess}</Text>
                </View>
              )}
            </View>

            {/* Action Bar */}
            <View style={styles.actionBar}>
              <TouchableOpacity
                style={styles.primaryDownloadBtn}
                onPress={() => handleDownloadFile()}
                disabled={downloading || savingImage}
                activeOpacity={0.85}
              >
                {downloading || savingImage ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name={activeFile?.type === 'image' ? 'cloud-download-outline' : 'download'}
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryDownloadText}>
                      {activeFile?.type === 'image'
                        ? 'Save Image to Gallery'
                        : `Download ${activeFile?.type.toUpperCase()} to Device`}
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
  summaryCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    marginHorizontal: Spacing.base,
    marginTop: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTitle: {
    ...Typography.titleSmall,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  summarySub: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 2,
  },
  badgeProgress: {
    backgroundColor: '#F0F4FF',
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  badgeProgressText: {
    ...Typography.labelSmall,
    fontWeight: '700',
    color: Colors.primary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterPillText: {
    ...Typography.caption,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    paddingBottom: Spacing.xxl,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xxl * 2,
  },
  emptyTitle: {
    ...Typography.titleSmall,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.sm,
  },
  emptySub: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 4,
  },
  taskCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    marginBottom: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  taskCardCompleted: {
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  subjectBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  subjectBadgeText: {
    ...Typography.caption,
    fontWeight: '700',
  },
  statusToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
  },
  statusToggleDone: {
    backgroundColor: '#DCFCE7',
  },
  statusTogglePending: {
    backgroundColor: Colors.surfaceElevated,
  },
  statusToggleText: {
    ...Typography.caption,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  statusToggleTextDone: {
    color: '#16A34A',
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  taskTitle: {
    ...Typography.titleSmall,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  taskDesc: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  attachmentsContainer: {
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  attachmentsHeader: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fileIconWrap: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    ...Typography.labelSmall,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  fileMeta: {
    ...Typography.caption,
    color: Colors.textMuted,
    fontSize: 11,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  downloadBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284C7',
    fontFamily: Fonts.bold,
  },
  submittedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    padding: Spacing.sm,
    borderRadius: Radius.md,
    marginTop: Spacing.md,
    gap: 8,
  },
  submittedCol: {
    flex: 1,
  },
  submittedText: {
    ...Typography.caption,
    fontWeight: '700',
    color: '#16A34A',
  },
  submittedSub: {
    fontSize: 11,
    color: '#15803D',
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  uploadSolutionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  uploadSolutionText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  documentModalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.base,
    maxHeight: '92%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
  },
  modalHeaderTitleCol: {
    flex: 1,
  },
  modalHeaderTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  formatTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DC2626',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    gap: 4,
  },
  formatTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    fontFamily: Fonts.extraBold,
  },
  modalSubjectTag: {
    ...Typography.caption,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  modalHeaderTitle: {
    ...Typography.titleSmall,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sheetPaper: {
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.base,
    position: 'relative',
    overflow: 'hidden',
  },
  watermarkBox: {
    position: 'absolute',
    top: '30%',
    left: '12%',
    alignItems: 'center',
    opacity: 0.12,
  },
  watermarkText: {
    fontWeight: '900',
    fontSize: 16,
    color: '#3156C5',
    letterSpacing: 2,
    fontFamily: Fonts.extraBold,
  },
  sheetHeaderInfo: {
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  schoolTitle: {
    ...Typography.titleSmall,
    fontWeight: '900',
    color: '#1E3A8A',
    letterSpacing: 1,
  },
  schoolSubtitle: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 2,
  },
  sheetDept: {
    fontSize: 11,
    color: '#3156C5',
    fontWeight: '700',
    marginTop: 2,
    fontFamily: Fonts.bold,
  },
  sheetDivider: {
    width: '100%',
    height: 1,
    backgroundColor: Colors.border,
    marginTop: Spacing.sm,
  },
  docDetailsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: 6,
  },
  docDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  docDetailLabel: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  docDetailValue: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textPrimary,
    maxWidth: '65%',
  },
  previewContainerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.lg,
    marginTop: Spacing.md,
    backgroundColor: '#F0F4FF',
    borderRadius: Radius.md,
    gap: 6,
  },
  previewContainerTitle: {
    ...Typography.labelMedium,
    fontWeight: '700',
    color: '#1E40AF',
    textAlign: 'center',
  },
  previewContainerSub: {
    ...Typography.caption,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: Spacing.base,
  },
  downloadSuccessBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    padding: Spacing.sm,
    borderRadius: Radius.md,
    gap: 8,
    marginTop: Spacing.md,
  },
  downloadSuccessText: {
    flex: 1,
    ...Typography.caption,
    fontWeight: '700',
    color: '#16A34A',
  },
  actionBar: {
    marginTop: Spacing.base,
    marginBottom: Spacing.lg,
  },
  primaryDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
  },
  primaryDownloadText: {
    ...Typography.labelMedium,
    color: '#FFFFFF',
    fontWeight: '700',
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
