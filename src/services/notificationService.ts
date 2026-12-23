import { fetchStudentHomework, fetchStudentNotices, fetchSchoolEvents } from '../api/studentPortal';
import { getItemAsync, setItemAsync } from '../utils/storage';
import { User } from '../models/auth';

export interface ModuleUpdateNotification {
  id: string;
  moduleType: 'homework' | 'notice' | 'event';
  title: string;
  message: string;
  screen: string;
  icon: string;
  color: string;
  bgColor: string;
  date?: string;
}

const SEEN_STORAGE_KEY_PREFIX = 'unicampus_seen_module_ids_';

/**
 * Get the set of item IDs that the user has already received a notification for.
 */
export async function getSeenItemIds(userId: string): Promise<Set<string>> {
  try {
    const raw = await getItemAsync(`${SEEN_STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

/**
 * Save newly seen item IDs.
 */
export async function saveSeenItemIds(userId: string, ids: Set<string>): Promise<void> {
  try {
    await setItemAsync(`${SEEN_STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(Array.from(ids)));
  } catch (e) {
    console.warn('Failed to save seen item IDs:', e);
  }
}

/**
 * Checks existing backend APIs for newly added items across enabled modules (Homework, Notices, Events).
 * Returns newly added items that haven't been notified yet.
 */
export async function checkForModuleUpdates(user: User | null): Promise<ModuleUpdateNotification[]> {
  if (!user || !user.user_id) return [];

  const partnerId = user.school_id || user.partner_id || '0';
  const classId = user.class_id || user.class_name || '0';
  const sectionId = user.section_id || user.section_name || '0';
  const academicYearId = user.academic_year_id || '0';
  const userId = user.user_id;

  const seenIds = await getSeenItemIds(userId);
  const isFirstRun = seenIds.size === 0;
  const newNotifications: ModuleUpdateNotification[] = [];
  const currentItemIds = new Set<string>(seenIds);

  // 1. Check Homework
  try {
    const homeworkList = await fetchStudentHomework(partnerId, classId, sectionId, academicYearId, userId);
    for (const hw of homeworkList || []) {
      const hwId = (hw.HomeworkID || hw.HomeworkTaskID || hw.TaskID || '').toString();
      if (!hwId) continue;
      const key = `hw_${hwId}`;

      if (!seenIds.has(key)) {
        currentItemIds.add(key);
        if (!isFirstRun) {
          const subject = hw.SubjectName || 'Homework';
          const title = hw.Title || 'New assignment posted';
          newNotifications.push({
            id: key,
            moduleType: 'homework',
            title: `New Homework: ${subject}`,
            message: title,
            screen: 'StudentHomework',
            icon: 'book',
            color: '#2563EB',
            bgColor: '#EFF6FF',
            date: hw.GivenDate || hw.CreatedDate,
          });
        }
      }
    }
  } catch (_) {}

  // 2. Check Notices / Circulars
  try {
    const noticeList = await fetchStudentNotices(partnerId, classId, sectionId, academicYearId, userId);
    for (const notice of noticeList || []) {
      const nId = (notice.NoticeID || notice.HomeworkTaskID || notice.TaskID || '').toString();
      if (!nId) continue;
      const key = `notice_${nId}`;

      if (!seenIds.has(key)) {
        currentItemIds.add(key);
        if (!isFirstRun) {
          const title = notice.Title || 'School Announcement';
          const desc = notice.Description || 'A new circular has been published.';
          newNotifications.push({
            id: key,
            moduleType: 'notice',
            title: `New Notice: ${title}`,
            message: desc,
            screen: 'StudentNotices',
            icon: 'megaphone',
            color: '#D97706',
            bgColor: '#FFFBEB',
            date: notice.Date || notice.CreatedDate,
          });
        }
      }
    }
  } catch (_) {}

  // 3. Check School Events
  try {
    const eventList = await fetchSchoolEvents(partnerId, academicYearId);
    for (const event of eventList || []) {
      const eId = (event.EventId || event.EventID || '').toString();
      if (!eId) continue;
      const key = `event_${eId}`;

      if (!seenIds.has(key)) {
        currentItemIds.add(key);
        if (!isFirstRun) {
          const title = event.EventTitle || event.EventName || 'Upcoming Event';
          const desc = event.Eventdesc || event.Description || 'A new school event has been scheduled.';
          newNotifications.push({
            id: key,
            moduleType: 'event',
            title: `New Event: ${title}`,
            message: desc,
            screen: 'StudentEvents',
            icon: 'calendar',
            color: '#10B981',
            bgColor: '#ECFDF5',
            date: event.FromDate || event.EventDate,
          });
        }
      }
    }
  } catch (_) {}

  // Save the updated seen IDs
  if (currentItemIds.size > seenIds.size) {
    await saveSeenItemIds(userId, currentItemIds);
  }

  return newNotifications;
}

// ─── BACKWARD COMPATIBILITY / AGGREGATION SUPPORT ─────────────────────────

export interface AppNotification {
  id: string;
  type: 'homework' | 'notice' | 'event';
  title: string;
  body: string;
  date: string;
  sourceId: string;
  isRead: boolean;
  rawData?: any;
}

const READ_STORAGE_KEY_PREFIX = 'unicampus_read_notifs_';

export async function getReadNotificationIds(userId: string): Promise<Set<string>> {
  try {
    const raw = await getItemAsync(`${READ_STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export async function markNotificationAsRead(userId: string, notificationId: string): Promise<void> {
  try {
    const current = await getReadNotificationIds(userId);
    current.add(notificationId);
    await setItemAsync(`${READ_STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(Array.from(current)));
  } catch (e) {
    console.warn('Failed to mark notification as read:', e);
  }
}

export async function markAllNotificationsAsRead(userId: string, notificationIds: string[]): Promise<void> {
  try {
    const current = await getReadNotificationIds(userId);
    notificationIds.forEach((id) => current.add(id));
    await setItemAsync(`${READ_STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(Array.from(current)));
  } catch (e) {
    console.warn('Failed to mark all as read:', e);
  }
}

export async function fetchAggregatedNotifications(
  schoolId: string,
  classId: string,
  sectionId: string,
  academicYearId: string,
  userId: string
): Promise<AppNotification[]> {
  const readIds = await getReadNotificationIds(userId);
  const items: AppNotification[] = [];
  const seenIds = new Set<string>();

  try {
    const hwList = await fetchStudentHomework(schoolId, classId, sectionId, academicYearId, userId);
    for (const hw of hwList || []) {
      const hwId = (hw.HomeworkID || hw.HomeworkTaskID || hw.TaskID || '').toString();
      if (!hwId || seenIds.has(`hw_${hwId}`)) continue;
      seenIds.add(`hw_${hwId}`);
      items.push({
        id: `hw_${hwId}`,
        type: 'homework',
        title: `Homework: ${hw.SubjectName || 'General'}`,
        body: hw.Description || hw.Details || hw.Title || '',
        date: hw.GivenDate || hw.CreatedDate || '',
        sourceId: hwId,
        isRead: readIds.has(`hw_${hwId}`),
        rawData: hw,
      });
    }
  } catch (_) {}

  try {
    const noticeList = await fetchStudentNotices(schoolId, classId, sectionId, academicYearId, userId);
    for (const n of noticeList || []) {
      const nId = (n.NoticeID || n.HomeworkTaskID || n.TaskID || '').toString();
      if (!nId || seenIds.has(`notice_${nId}`)) continue;
      seenIds.add(`notice_${nId}`);
      items.push({
        id: `notice_${nId}`,
        type: 'notice',
        title: n.Title || 'Notice',
        body: n.Description || n.Details || '',
        date: n.Date || n.CreatedDate || '',
        sourceId: nId,
        isRead: readIds.has(`notice_${nId}`),
        rawData: n,
      });
    }
  } catch (_) {}

  try {
    const eventList = await fetchSchoolEvents(schoolId, academicYearId);
    for (const evt of eventList || []) {
      const eId = (evt.EventId || evt.EventID || '').toString();
      if (!eId || seenIds.has(`event_${eId}`)) continue;
      seenIds.add(`event_${eId}`);
      items.push({
        id: `event_${eId}`,
        type: 'event',
        title: `Event: ${evt.EventTitle || evt.EventName || 'Event'}`,
        body: evt.Eventdesc || evt.Description || '',
        date: evt.FromDate || evt.EventDate || '',
        sourceId: eId,
        isRead: readIds.has(`event_${eId}`),
        rawData: evt,
      });
    }
  } catch (_) {}

  return items.sort((a, b) => {
    try {
      const da = new Date(a.date).getTime() || 0;
      const db = new Date(b.date).getTime() || 0;
      return db - da;
    } catch {
      return 0;
    }
  });
}

