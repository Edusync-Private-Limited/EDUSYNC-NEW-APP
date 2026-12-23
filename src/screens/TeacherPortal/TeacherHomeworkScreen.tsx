import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Linking,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as Storage from '../../utils/storage';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import {
  fetchTeacherClasses,
  fetchTeacherSections,
  fetchFacultySubjects,
  fetchTeacherHomeworkList,
  submitTeacherHomework,
  deleteTeacherHomework,
  type TeacherHomework,
  type TeacherClass,
  type TeacherSection,
  type FacultySubject,
} from '../../api/teacherPortal';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { saveImageToGallery, isImageFile } from '../../utils/mediaSaveUtils';
import { recentFirst } from '../../utils/recentFirst';

export function TeacherHomeworkScreen(_props: AppScreenProps<'TeacherHomework'>) {
  const { user } = useAuthStore();

  const partnerId = user?.partner_id || user?.school_id || '0';
  const academicYearId = user?.academic_year_id || '0';
  const userId = user?.user_id || '';

  // Tab State
  const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');

  // Form Fields State
  const [hwType, setHwType] = useState<'Homework' | 'Assignment' | 'Project'>('Homework');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedSubjectName, setSelectedSubjectName] = useState<string>('');

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedClassName, setSelectedClassName] = useState<string>('');

  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedSectionName, setSelectedSectionName] = useState<string>('');

  const [title, setTitle] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [sendSms, setSendSms] = useState<boolean>(false);

  // Attached File State
  const [attachedFile, setAttachedFile] = useState<{
    uri: string;
    name: string;
    type?: string;
  } | null>(null);

  // Dynamic Metadata Lists
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [sections, setSections] = useState<TeacherSection[]>([]);
  const [subjects, setSubjects] = useState<FacultySubject[]>([]);

  // Modals
  const [subjectModalVisible, setSubjectModalVisible] = useState(false);
  const [classModalVisible, setClassModalVisible] = useState(false);
  const [sectionModalVisible, setSectionModalVisible] = useState(false);
  const [dateModalVisible, setDateModalVisible] = useState(false);

  // Calendar State
  const [tempDate, setTempDate] = useState<Date>(new Date());

  // Gallery saving & Toast state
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

  const handleAttachmentPress = async (att: { url?: string; name?: string; type?: string }) => {
    if (!att.url) {
      Alert.alert('Attachment', 'No file link available for this item.');
      return;
    }

    if (att.type === 'image' || isImageFile(att.name, att.url)) {
      if (savingImage) return;
      setSavingImage(true);
      try {
        const res = await saveImageToGallery(att.url, att.name);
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
      await Linking.openURL(att.url);
    } catch (_) {
      Alert.alert('Error', 'Could not open document link on this device.');
    }
  };

  // Submitting / Loading State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [historyList, setHistoryList] = useState<TeacherHomework[]>([]);

  // Initialize Default Due Date to tomorrow
  useEffect(() => {
    const tmrw = new Date();
    tmrw.setDate(tmrw.getDate() + 1);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const d = String(tmrw.getDate()).padStart(2, '0');
    const m = months[tmrw.getMonth()];
    const y = tmrw.getFullYear();
    setDueDate(`${d} ${m} ${y}`);
  }, []);

  // Load Classes & Subjects on Mount
  useEffect(() => {
    async function loadInitialData() {
      if (!user) return;

      try {
        // 1. Teaching classes
        let classList: TeacherClass[] = [];
        if (user.teaching_class_ids && user.teaching_class_names) {
          const ids = user.teaching_class_ids.split(',').map((s) => s.trim());
          const names = user.teaching_class_names.split(',').map((s) => s.trim());
          classList = ids.map((id, idx) => ({
            ClassId: id,
            ClassName: names[idx] || `Class ${id}`,
          }));
        }

        const [resolvedClasses, subjectList] = await Promise.all([
          classList.length > 0 ? Promise.resolve(classList) : fetchTeacherClasses(partnerId),
          fetchFacultySubjects(userId, partnerId, academicYearId),
        ]);
        classList = resolvedClasses;
        setClasses(classList);
        if (classList.length > 0) {
          setSelectedClassId(classList[0].ClassId);
          setSelectedClassName(classList[0].ClassName);
        }

        // 2. Faculty Subjects
        setSubjects(subjectList);
        if (subjectList.length > 0) {
          setSelectedSubjectId(subjectList[0].SubjectID);
          setSelectedSubjectName(subjectList[0].SubjectName);
        }
      } catch (err) {
        console.warn('Initial data fetch error:', err);
      }
    }

    loadInitialData();
  }, [user?.teaching_class_ids, user?.teaching_class_names, partnerId, academicYearId, userId]);

  // Load sections when class changes
  useEffect(() => {
    if (!selectedClassId) {
      setSections([]);
      setSelectedSectionId('');
      setSelectedSectionName('');
      return;
    }

    async function loadSections() {
      try {
        const secList = await fetchTeacherSections(selectedClassId, partnerId, academicYearId);
        setSections(secList);
        if (secList.length > 0) {
          setSelectedSectionId(secList[0].SectionId);
          setSelectedSectionName(secList[0].SectionName);
        } else {
          setSelectedSectionId('');
          setSelectedSectionName('');
        }
      } catch {
        setSections([]);
      }
    }

    loadSections();
  }, [selectedClassId, partnerId, academicYearId]);

  // Load Homework History
  const loadHistory = useCallback(async () => {
    if (!user) return;
    const storageKey = `@teacher_homework_history_${partnerId}_${userId}`;
    try {
      setLoadingHistory(true);

      // 1. Fast path: load cached/posted tasks first
      let localTasks: TeacherHomework[] = [];
      try {
        const cachedRaw = await Storage.getItemAsync(storageKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            localTasks = parsed;
            setHistoryList(localTasks);
            setLoadingHistory(false);
          }
        }
      } catch (_) {}

      // 2. Query server for posted tasks
      let serverTasks: TeacherHomework[] = [];
      let serverTasksFetched = false;
      try {
        serverTasks = await fetchTeacherHomeworkList(
          userId, 
          partnerId, 
          academicYearId, 
          selectedClassId || '0', 
          selectedSectionId || '0'
        );

        // Fallback: in case tasks were saved with user.name
        if (serverTasks.length === 0 && user?.name && user.name !== userId) {
          try {
            const nameList = await fetchTeacherHomeworkList(
              user.name, 
              partnerId, 
              academicYearId, 
              selectedClassId || '0', 
              selectedSectionId || '0'
            );
            if (nameList.length > 0) {
              serverTasks = nameList;
            }
          } catch {}
        }
        serverTasksFetched = true;
      } catch (srvErr) {
        console.log('Server homework fetch notice:', srvErr);
      }

      let mergedList: TeacherHomework[] = [];
      if (serverTasksFetched) {
        // If server responded (even if empty), trust the server state
        // This ensures deleted items are removed from the cache
        mergedList = serverTasks;
      } else {
        // Only use cache if server fetch failed completely
        mergedList = localTasks;
      }

      setHistoryList(mergedList);
      await Storage.setItemAsync(storageKey, JSON.stringify(mergedList));
    } catch (err) {
      console.warn('History fetch error:', err);
    } finally {
      setLoadingHistory(false);
      setRefreshing(false);
    }
  }, [user?.name, userId, partnerId, academicYearId, selectedClassId, selectedSectionId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const onRefresh = () => {
    setRefreshing(true);
    loadHistory();
  };

  // Choose File
  const handleChooseFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'image/*',
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
        ],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        setAttachedFile({
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType,
        });
      }
    } catch (err) {
      console.warn('Document picker error:', err);
      Alert.alert('File Picker', 'Unable to select file.');
    }
  };

  const handleClearAll = () => {
    setHwType('Homework');
    setTitle('');
    const tmrw = new Date();
    tmrw.setDate(tmrw.getDate() + 1);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    setDueDate(`${String(tmrw.getDate()).padStart(2, '0')} ${months[tmrw.getMonth()]} ${tmrw.getFullYear()}`);
    setSendSms(false);
    setAttachedFile(null);
  };

  const handleSubmit = async () => {
    if (!selectedSubjectId) {
      Alert.alert('Required Field', 'Please select a Subject.');
      return;
    }
    if (!selectedClassId) {
      Alert.alert('Required Field', 'Please select a Class.');
      return;
    }
    if (!selectedSectionId) {
      Alert.alert('Required Field', 'Please select a Section.');
      return;
    }
    if (!title.trim()) {
      Alert.alert('Required Field', 'Please enter a Title or Details for the homework.');
      return;
    }
    if (!dueDate.trim()) {
      Alert.alert('Required Field', 'Please specify a Due Date.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await submitTeacherHomework({
        createdBy: userId,
        classId: selectedClassId,
        sectionId: selectedSectionId,
        subjectId: selectedSubjectId,
        type: hwType,
        title: title.trim(),
        details: title.trim(),
        dueDate: dueDate.trim(),
        smsRequired: sendSms,
        partnerId,
        academicYearId,
        shortName: (user?.school_name || 'campus').replace(/[^a-zA-Z0-9]/g, ''),
        file: attachedFile,
      });

      const newTaskId = res?.taskId || String(Date.now());
      const selectedSubjectObj = subjects.find((s) => s.SubjectID === selectedSubjectId);
      const selectedClassObj = classes.find((c) => c.ClassId === selectedClassId);
      const selectedSectionObj = sections.find((s) => s.SectionId === selectedSectionId);

      const newHomeworkItem: TeacherHomework = {
        HomeWorkTaskID: newTaskId,
        HomeworkTaskID: newTaskId,
        SubjectName: selectedSubjectObj?.SubjectName || 'Homework',
        Title: title.trim(),
        Details: title.trim(),
        DueDate: dueDate.trim(),
        ClassName: selectedClassObj?.ClassName || 'Class',
        SectionName: selectedSectionObj?.SectionName || 'Section',
        ClassId: selectedClassId,
        SectionId: selectedSectionId,
        SubjectId: selectedSubjectId,
        Type: hwType,
        AttachmentUrl: attachedFile?.name ? attachedFile.name : undefined,
      };

      // Add to list immediately and persist to Storage
      const storageKey = `@teacher_homework_history_${partnerId}_${userId}`;
      const updatedList = [
        newHomeworkItem,
        ...historyList.filter(
          (h) => (h.HomeWorkTaskID || h.HomeworkTaskID) !== newTaskId
        ),
      ];
      setHistoryList(updatedList);
      await Storage.setItemAsync(storageKey, JSON.stringify(updatedList));

      Alert.alert('✅ Homework Assigned', 'Homework has been dispatched successfully to the class.');
      handleClearAll();
      setActiveTab('history');
    } catch (err: any) {
      Alert.alert('Submission Error', err.message || 'Failed to submit homework.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (item: TeacherHomework) => {
    const taskId = item.HomeWorkTaskID || item.HomeworkTaskID;
    Alert.alert(
      'Delete Homework',
      `Are you sure you want to remove homework for ${item.SubjectName || 'this subject'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              if (taskId) {
                await deleteTeacherHomework(taskId, partnerId, academicYearId);
              }
              const storageKey = `@teacher_homework_history_${partnerId}_${userId}`;
              const updated = historyList.filter(
                (h) => (h.HomeWorkTaskID || h.HomeworkTaskID) !== taskId
              );
              setHistoryList(updated);
              await Storage.setItemAsync(storageKey, JSON.stringify(updated));
              Alert.alert('Deleted', 'Homework removed successfully.');
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to delete homework.');
            }
          },
        },
      ]
    );
  };

  // Modern Calendar Picker
  const renderCalendarPicker = () => {
    const today = new Date();
    const currentYear = tempDate.getFullYear();
    const currentMonth = tempDate.getMonth();

    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];

    const days = [];
    for (let i = 0; i < firstDayIndex; i++) {
      days.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push(d);
    }

    const handleSelectDay = (day: number) => {
      const dayStr = String(day).padStart(2, '0');
      const monthShort = monthNames[currentMonth].slice(0, 3);
      setDueDate(`${dayStr} ${monthShort} ${currentYear}`);
      setDateModalVisible(false);
    };

    return (
      <View style={styles.calendarModal}>
        <View style={styles.calendarHeader}>
          <TouchableOpacity
            onPress={() => setTempDate(new Date(currentYear, currentMonth - 1, 1))}
            style={styles.calNavBtn}
          >
            <Ionicons name="chevron-back" size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.calHeaderTitle}>
            {monthNames[currentMonth]} {currentYear}
          </Text>
          <TouchableOpacity
            onPress={() => setTempDate(new Date(currentYear, currentMonth + 1, 1))}
            style={styles.calNavBtn}
          >
            <Ionicons name="chevron-forward" size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <View style={styles.weekDaysRow}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((wd, i) => (
            <Text key={i} style={styles.weekDayText}>{wd}</Text>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {days.map((d, index) => {
            const isToday = d === today.getDate() && currentMonth === today.getMonth();
            return (
              <TouchableOpacity
                key={index}
                disabled={d === null}
                onPress={() => d && handleSelectDay(d)}
                style={[styles.calDayCell, isToday && styles.calTodayCell]}
              >
                <Text style={[styles.calDayText, isToday && styles.calTodayText]}>
                  {d || ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.calCloseBtn}
          onPress={() => setDateModalVisible(false)}
        >
          <Text style={styles.calCloseBtnText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Homework & Assignments"
        onBackPress={() => _props.navigation.goBack()}
      />
      {/* Segmented Tab Navigation */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'create' && styles.tabBtnActive]}
          onPress={() => setActiveTab('create')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="add-circle-outline"
            size={16}
            color={activeTab === 'create' ? Colors.textInverse : Colors.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'create' && styles.tabTextActive]}>
            Assign Homework
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
          onPress={() => setActiveTab('history')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="time-outline"
            size={16}
            color={activeTab === 'history' ? Colors.textInverse : Colors.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
            Posted Tasks ({historyList.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        {activeTab === 'create' ? (
          <View style={styles.formCard}>
            {/* Field 1: Task Type Chips */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>ASSIGNMENT TYPE</Text>
              <View style={styles.typeChipRow}>
                {(['Homework', 'Assignment', 'Project'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.typeChip, hwType === t && styles.typeChipActive]}
                    onPress={() => setHwType(t)}
                  >
                    <Text style={[styles.typeChipText, hwType === t && styles.typeChipTextActive]}>
                      {t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Field 2: Subject Selector */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>SUBJECT *</Text>
              <TouchableOpacity
                style={styles.selectorCard}
                onPress={() => setSubjectModalVisible(true)}
                activeOpacity={0.8}
              >
                <View style={styles.selectorLeft}>
                  <View style={styles.selectorIconBox}>
                    <Ionicons name="book-outline" size={18} color={Colors.primary} />
                  </View>
                  <Text
                    style={[
                      styles.selectorValue,
                      !selectedSubjectName && styles.selectorPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedSubjectName || 'Select Subject'}
                  </Text>
                </View>
                <Ionicons name="chevron-down" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Field 3 & 4: Class & Section in a 2-Column Row */}
            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>CLASS *</Text>
                <TouchableOpacity
                  style={styles.selectorCard}
                  onPress={() => setClassModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <View style={styles.selectorLeft}>
                    <Ionicons name="school-outline" size={16} color={Colors.primary} />
                    <Text
                      style={[
                        styles.selectorValueSmall,
                        !selectedClassName && styles.selectorPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedClassName || 'Select Class'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={16} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>SECTION *</Text>
                <TouchableOpacity
                  style={styles.selectorCard}
                  onPress={() => setSectionModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <View style={styles.selectorLeft}>
                    <Ionicons name="people-outline" size={16} color={Colors.primary} />
                    <Text
                      style={[
                        styles.selectorValueSmall,
                        !selectedSectionName && styles.selectorPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedSectionName ? `Sec ${selectedSectionName}` : 'Select Section'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={16} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Field 5: Title & Instructions */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>HOMEWORK TITLE & INSTRUCTIONS *</Text>
              <View style={styles.textAreaContainer}>
                <TextInput
                  style={styles.textArea}
                  placeholder="Enter detailed homework instructions or topic..."
                  placeholderTextColor={Colors.textMuted}
                  multiline
                  numberOfLines={4}
                  value={title}
                  onChangeText={setTitle}
                />
              </View>
            </View>

            {/* Field 6: Due Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>SUBMISSION DUE DATE *</Text>
              <TouchableOpacity
                style={styles.selectorCard}
                onPress={() => setDateModalVisible(true)}
                activeOpacity={0.8}
              >
                <View style={styles.selectorLeft}>
                  <View style={[styles.selectorIconBox, { backgroundColor: '#F0FDF4' }]}>
                    <Ionicons name="calendar-outline" size={18} color="#16A34A" />
                  </View>
                  <Text style={[styles.selectorValue, !dueDate && styles.selectorPlaceholder]}>
                    {dueDate || 'Enter Due date'}
                  </Text>
                </View>
                <Ionicons name="calendar" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Field 7: Attachment / Worksheet */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>WORKSHEET / ATTACHMENT (OPTIONAL)</Text>
              {attachedFile ? (
                <View style={styles.attachedFileCard}>
                  <View style={styles.attachedFileLeft}>
                    <View style={styles.fileIconBox}>
                      <Ionicons name="document-attach-outline" size={20} color={Colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.attachedFileName} numberOfLines={1}>
                        {attachedFile.name}
                      </Text>
                      <Text style={styles.attachedFileMeta}>Ready to upload</Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => setAttachedFile(null)} style={styles.removeFileBtn}>
                    <Ionicons name="trash-outline" size={18} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.uploadDottedBox}
                  onPress={handleChooseFile}
                  activeOpacity={0.8}
                >
                  <View style={styles.uploadIconCircle}>
                    <Ionicons name="cloud-upload-outline" size={22} color={Colors.primary} />
                  </View>
                  <Text style={styles.uploadBoxTitle}>Choose Worksheet or Reference File</Text>
                  <Text style={styles.uploadBoxSub}>Supports PDF, Word, Images, TXT</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Field 8: Send SMS Switch */}
            <View style={styles.smsCard}>
              <View style={styles.smsLeft}>
                <View style={[styles.selectorIconBox, { backgroundColor: '#FDF2F8' }]}>
                  <Ionicons name="chatbox-ellipses-outline" size={18} color="#DB2777" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.smsTitle}>Send SMS Notification</Text>
                  <Text style={styles.smsSub}>Instantly notify parents via SMS broadcast</Text>
                </View>
              </View>
              <Switch
                value={sendSms}
                onValueChange={setSendSms}
                trackColor={{ true: Colors.primary, false: '#CBD5E1' }}
              />
            </View>

            {/* Actions: Submit & Clear */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={handleClearAll}
                activeOpacity={0.8}
              >
                <Text style={styles.clearBtnText}>Clear</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmit}
                disabled={isSubmitting}
                activeOpacity={0.85}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={Colors.textInverse} />
                ) : (
                  <>
                    <Ionicons name="send" size={16} color={Colors.textInverse} />
                    <Text style={styles.submitBtnText}>Submit Homework</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* Tab 2: Homework History List */
          <View style={styles.historyContainer}>
            {loadingHistory && !refreshing && historyList.length === 0 ? (
              <View style={styles.centerLoading}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : historyList.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="book-outline" size={48} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No homework posted yet</Text>
                <Text style={styles.emptySub}>
                  Use the 'Assign Homework' tab to create your first class assignment.
                </Text>
              </View>
            ) : (
              recentFirst(historyList, (item) => item.GivenDate || item.CreatedDate).map((item, idx) => (
                <View key={item.HomeWorkTaskID || idx} style={styles.historyCard}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.headerBadges}>
                      <View style={styles.subjectBadge}>
                        <Text style={styles.subjectBadgeText}>{item.SubjectName || 'General'}</Text>
                      </View>
                      <View style={styles.classBadge}>
                        <Text style={styles.classBadgeText}>
                          {item.ClassName ? `${item.ClassName}` : selectedClassName || 'Class'}
                          {item.SectionName ? ` - ${item.SectionName}` : ''}
                        </Text>
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={() => handleDelete(item)}
                      style={styles.cardDeleteBtn}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="trash-outline" size={16} color={Colors.error} />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.cardTitle}>{item.Title || item.Details}</Text>

                  <View style={styles.cardFooterRow}>
                    <View style={styles.dueDateBadge}>
                      <Ionicons name="calendar-outline" size={13} color="#16A34A" />
                      <Text style={styles.dueDateText}>Due: {item.DueDate || 'N/A'}</Text>
                    </View>

                    {item.Attachments && item.Attachments.length > 0 ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {item.Attachments.map((att, attIdx) => {
                          const isImg = att.type === 'image' || isImageFile(att.name, att.url);
                          return (
                            <TouchableOpacity
                              key={`att-${attIdx}`}
                              style={[
                                styles.attachedTag,
                                isImg && { backgroundColor: '#E0F2FE', borderColor: '#BAE6FD' },
                              ]}
                              onPress={() => handleAttachmentPress(att)}
                              activeOpacity={0.7}
                              disabled={savingImage}
                            >
                              <Ionicons
                                name={isImg ? 'image-outline' : 'attach'}
                                size={13}
                                color={isImg ? '#0284C7' : Colors.primary}
                              />
                              <Text
                                style={[styles.attachedTagText, isImg && { color: '#0369A1' }]}
                                numberOfLines={1}
                              >
                                {att.name || 'Attachment'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* ─── Subject Modal ─── */}
      <Modal visible={subjectModalVisible} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSubjectModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Select Subject</Text>
              <TouchableOpacity onPress={() => setSubjectModalVisible(false)}>
                <Ionicons name="close" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {subjects.length === 0 ? (
                <Text style={styles.modalEmptyText}>No subjects found for faculty.</Text>
              ) : (
                subjects.map((s) => {
                  const isSelected = selectedSubjectId === s.SubjectID;
                  return (
                    <TouchableOpacity
                      key={s.SubjectID}
                      style={[styles.modalItem, isSelected && styles.modalItemActive]}
                      onPress={() => {
                        setSelectedSubjectId(s.SubjectID);
                        setSelectedSubjectName(s.SubjectName);
                        setSubjectModalVisible(false);
                      }}
                    >
                      <Text style={[styles.modalItemText, isSelected && styles.modalItemTextActive]}>
                        {s.SubjectName}
                      </Text>
                      {isSelected && <Ionicons name="checkmark" size={18} color={Colors.primary} />}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ─── Class Modal ─── */}
      <Modal visible={classModalVisible} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setClassModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Select Class</Text>
              <TouchableOpacity onPress={() => setClassModalVisible(false)}>
                <Ionicons name="close" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {classes.map((c) => {
                const isSelected = selectedClassId === c.ClassId;
                return (
                  <TouchableOpacity
                    key={c.ClassId}
                    style={[styles.modalItem, isSelected && styles.modalItemActive]}
                    onPress={() => {
                      setSelectedClassId(c.ClassId);
                      setSelectedClassName(c.ClassName);
                      setClassModalVisible(false);
                    }}
                  >
                    <Text style={[styles.modalItemText, isSelected && styles.modalItemTextActive]}>
                      {c.ClassName}
                    </Text>
                    {isSelected && <Ionicons name="checkmark" size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ─── Section Modal ─── */}
      <Modal visible={sectionModalVisible} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSectionModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Select Section</Text>
              <TouchableOpacity onPress={() => setSectionModalVisible(false)}>
                <Ionicons name="close" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {sections.length === 0 ? (
                <Text style={styles.modalEmptyText}>No sections available for selected class.</Text>
              ) : (
                sections.map((sec) => {
                  const isSelected = selectedSectionId === sec.SectionId;
                  return (
                    <TouchableOpacity
                      key={sec.SectionId}
                      style={[styles.modalItem, isSelected && styles.modalItemActive]}
                      onPress={() => {
                        setSelectedSectionId(sec.SectionId);
                        setSelectedSectionName(sec.SectionName);
                        setSectionModalVisible(false);
                      }}
                    >
                      <Text style={[styles.modalItemText, isSelected && styles.modalItemTextActive]}>
                        Section {sec.SectionName}
                      </Text>
                      {isSelected && <Ionicons name="checkmark" size={18} color={Colors.primary} />}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ─── Date Picker Modal ─── */}
      <Modal visible={dateModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          {renderCalendarPicker()}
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
  tabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.sm,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceElevated,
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
    paddingBottom: Spacing.xxl,
  },
  formCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  fieldGroup: {
    marginBottom: Spacing.md,
  },
  fieldLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
    letterSpacing: 0.3,
    fontFamily: Fonts.bold,
  },
  typeChipRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  typeChip: {
    flex: 1,
    paddingVertical: Spacing.xs + 2,
    alignItems: 'center',
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  typeChipActive: {
    backgroundColor: Colors.primaryUltraLight,
    borderColor: Colors.primary,
  },
  typeChipText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  typeChipTextActive: {
    color: Colors.primary,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  selectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  selectorIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorValue: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
    fontFamily: Fonts.semiBold,
  },
  selectorValueSmall: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
    fontFamily: Fonts.semiBold,
  },
  selectorPlaceholder: {
    color: Colors.textMuted,
    fontWeight: '400',
    fontFamily: Fonts.regular,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  textAreaContainer: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  textArea: {
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    minHeight: 80,
    textAlignVertical: 'top',
    padding: 0,
    fontFamily: Fonts.regular,
  },
  attachedFileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.primaryUltraLight,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  attachedFileLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  fileIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachedFileName: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  attachedFileMeta: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  removeFileBtn: {
    padding: 6,
  },
  uploadDottedBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceElevated,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  uploadBoxTitle: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  uploadBoxSub: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  smsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  smsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  smsTitle: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  smsSub: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  clearBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  clearBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textSecondary,
    fontFamily: Fonts.bold,
  },
  submitBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    ...Shadow.sm,
  },
  submitBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textInverse,
    fontFamily: Fonts.bold,
  },
  historyContainer: {
    gap: Spacing.sm,
  },
  centerLoading: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  loadingSub: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: Spacing.xs,
    fontFamily: Fonts.regular,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    ...Shadow.sm,
  },
  emptyTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    fontFamily: Fonts.bold,
  },
  emptySub: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: Spacing.xs,
    textAlign: 'center',
    fontFamily: Fonts.regular,
  },
  historyCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.md,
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
  headerBadges: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  subjectBadge: {
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  subjectBadgeText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  classBadge: {
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  classBadgeText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: Fonts.semiBold,
  },
  cardDeleteBtn: {
    padding: 4,
  },
  cardTitle: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    lineHeight: 20,
    marginVertical: Spacing.xs,
    fontFamily: Fonts.semiBold,
  },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  dueDateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dueDateText: {
    fontSize: Typography.size.xs,
    color: '#16A34A',
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  attachedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  attachedTagText: {
    fontSize: Typography.size.xs,
    color: Colors.primary,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.base,
  },
  modalContent: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.base,
    ...Shadow.lg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: Spacing.xs,
  },
  modalHeaderTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  modalEmptyText: {
    padding: Spacing.lg,
    textAlign: 'center',
    fontSize: Typography.size.sm,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  modalItemActive: {
    backgroundColor: Colors.primaryUltraLight,
    borderRadius: Radius.sm,
  },
  modalItemText: {
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  modalItemTextActive: {
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  calendarModal: {
    width: '90%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.base,
    ...Shadow.lg,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  calNavBtn: {
    padding: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceElevated,
  },
  calHeaderTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  weekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  weekDayText: {
    width: 36,
    textAlign: 'center',
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.textMuted,
    fontFamily: Fonts.bold,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: Spacing.xs,
  },
  calDayCell: {
    width: '14.28%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calTodayCell: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
  },
  calDayText: {
    fontSize: Typography.size.sm,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  calTodayText: {
    color: Colors.textInverse,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  calCloseBtn: {
    marginTop: Spacing.md,
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  calCloseBtnText: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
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
