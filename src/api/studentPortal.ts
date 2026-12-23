import apiClient, { parseApiError, parseWcfResponse } from './client';
import CryptoJS from 'crypto-js';
import { type ParsedAttachment, parseAttachments } from '../utils/attachmentUtils';
import { fetchAcademicYear } from './auth';

// ─── ATTENDANCE ─────────────────────────────────────────────────────────────

export interface DailyAttendanceRecord {
  Date: string; // e.g. "05-Sep-2025"
  Type: 'P' | 'A' | 'H' | 'L' | string; // P = Present, A = Absent, H = Holiday, L = Leave
  Reason?: string;
  Remarks?: string;
  // normalized helper fields
  date?: string;
  day?: string;
  status?: 'Present' | 'Absent' | 'Holiday' | 'Leave';
  remark?: string;
}

export type StudentAttendanceRecord = DailyAttendanceRecord;

export interface MonthlyAttendanceSummary {
  month: number;
  year: number;
  totalDays: number;
  totalWorkingDays: number;
  presentDays: number;
  absentDays: number;
  holidayDays: number;
  leaveDays: number;
  percentage: number;
  attendancePercentage: number;
  records: DailyAttendanceRecord[];
}

export type StudentAttendanceSummary = MonthlyAttendanceSummary;

/**
 * Fetches monthly attendance records and computed summary counts for a student.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadAttendance/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `userId: string`, `partnerId: string`, `academicYearId: string`, `month: number`, `year: number` (all required)
 * - **Success Response:** `Promise<StudentAttendanceSummary>` (parsed from `data.Table`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in UI
 * - **Used In:** `StudentAttendanceScreen.tsx`, `AnalyticsScreen.tsx`
 *
 * @example
 * const summary = await fetchStudentAttendance('U1', 'P1', '2025', 12, 2026);
 */
export async function fetchStudentAttendance(
  userId: string,
  partnerId: string,
  academicYearId: string,
  month: number,
  year: number
): Promise<MonthlyAttendanceSummary> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/LoadAttendance/', {
      params: {
        UserId: userId,
        PartnerID: partnerId,
        acdemicId: academicYearId,
        Month: month.toString(),
        Year: year.toString(),
      },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table || [];
    const rawRecords = Array.isArray(table) ? table : [];

    let presentCount = 0;
    let absentCount = 0;
    let holidayCount = 0;
    let leaveCount = 0;

    const records: DailyAttendanceRecord[] = rawRecords.map((r: any) => {
      const type = (r.Type || '').toUpperCase();
      let status: 'Present' | 'Absent' | 'Holiday' | 'Leave' = 'Present';
      if (type === 'P') {
        presentCount++;
        status = 'Present';
      } else if (type === 'A') {
        absentCount++;
        status = 'Absent';
      } else if (type === 'H') {
        holidayCount++;
        status = 'Holiday';
      } else if (type === 'L') {
        leaveCount++;
        status = 'Leave';
      }

      // Compute day name if date parsed
      let dayName = '';
      try {
        if (r.Date) {
          const d = new Date(r.Date);
          if (!isNaN(d.getTime())) {
            dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
          }
        }
      } catch (_) {}

      return {
        ...r,
        date: r.Date || '',
        day: dayName,
        status,
        remark: r.Remarks || r.Reason || '',
      };
    });

    const workingDays = presentCount + absentCount;
    const percentage =
      workingDays > 0 ? Number(((presentCount / workingDays) * 100).toFixed(1)) : 100;

    return {
      month,
      year,
      totalDays: records.length,
      totalWorkingDays: workingDays,
      presentDays: presentCount,
      absentDays: absentCount,
      holidayDays: holidayCount,
      leaveDays: leaveCount,
      percentage: percentage,
      attendancePercentage: percentage,
      records,
    };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── PARENT REQUESTS (FEEDBACK) ─────────────────────────────────────────────

export interface ParentRequestItem {
  ID?: string;
  id?: string;
  Subject?: string;
  Title?: string;
  Description?: string;
  Feedback?: string;
  FeedbackType?: string;
  Category?: string;
  FeedBackDate?: string;
  Date?: string;
  Status?: string;
  Reply?: string;
  Remarks?: string;
  ReplyDate?: string;
  FeedbackStatus?: string;
  Details?: string;
  ComplaintDescription?: string;
}

/**
 * Fetches parent feedback and certificate requests submitted for a student.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadFeedBacks/` (may first call `GetAcyears/`)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `partnerIdOrUserId: string` (required), `userIdOrPartnerId: string` (required), `academicYearId?: string` (optional)
 * - **Success Response:** `Promise<ParentRequestRecord[]>` (parsed from `data.Table` or array `data`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in `StudentMessagesScreen.tsx`
 * - **Used In:** `StudentMessagesScreen.tsx`
 *
 * @example
 * const requests = await fetchParentRequests('U1', 'P1', '2025');
 */
export async function fetchParentRequests(
  partnerIdOrUserId: string,
  userIdOrPartnerId: string,
  academicYearId?: string
): Promise<ParentRequestItem[]> {
  try {
    let partnerId = partnerIdOrUserId;
    let userId = userIdOrPartnerId;

    // In UniCampus WCF backend, partnerid is always the numeric school ID (e.g., 2053)
    // and userid is the student/user string (e.g., crescendo125).
    // Automatically normalize in case caller passed (userId, partnerId)
    if (isNaN(Number(partnerId)) && !isNaN(Number(userId))) {
      partnerId = userIdOrPartnerId;
      userId = partnerIdOrUserId;
    }

    let acYear = academicYearId && academicYearId !== '0' ? academicYearId : '';

    if (!acYear && partnerId) {
      try {
        const ac = await fetchAcademicYear(partnerId);
        if (ac?.AcademicYearID) {
          acYear = ac.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const response = await apiClient.get('/campusservice/campusservice.svc/LoadFeedBacks/', {
      params: {
        userid: userId,
        partnerid: partnerId,
        acyrid: acYear || '0',
      },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];

    return list.map((item: any, idx: number) => {
      const rawDesc = (item.ComplaintDescription || item.Feedback || item.Description || item.Details || '').trim();
      const rawSubject = (item.Subject || item.Title || item.FeedbackType || '').trim();

      let category = item.FeedbackType || item.Category || '';
      let title = '';
      let details = rawDesc;

      // Extract [Category] Title\n\nDetails pattern if present
      const bracketMatch = rawDesc.match(/^\[(.*?)\]\s*([\s\S]*)$/);
      if (bracketMatch) {
        category = bracketMatch[1].trim();
        const bodyPart = bracketMatch[2].trim();
        const splitIdx = bodyPart.indexOf('\n');
        if (splitIdx !== -1) {
          title = bodyPart.slice(0, splitIdx).trim();
          details = bodyPart.slice(splitIdx).trim();
        } else {
          title = bodyPart;
          details = bodyPart;
        }
      } else if (rawSubject.includes(' - ')) {
        const parts = rawSubject.split(' - ');
        category = parts[0].trim();
        title = parts.slice(1).join(' - ').trim();
      } else {
        title = rawSubject || rawDesc.split('\n')[0].slice(0, 70).trim();
      }

      // Keyword fallback for category if missing or generic
      if (!category || category.toLowerCase() === 'general' || category.toLowerCase() === 'general request') {
        const fullLower = (rawDesc + ' ' + rawSubject).toLowerCase();
        if (fullLower.includes('bonafide')) {
          category = 'Bonafide Certificate';
        } else if (fullLower.includes('study certificate') || fullLower.includes('study cert')) {
          category = 'Study Certificate';
        } else if (fullLower.includes('transfer certificate') || fullLower.includes('tc cert') || fullLower.includes(' tc ')) {
          category = 'Transfer Certificate';
        } else if (fullLower.includes('incometax') || fullLower.includes('income tax')) {
          category = 'IncomeTax Certificate';
        } else {
          category = 'Feed Back / Query';
        }
      }

      if (!title) {
        title = category;
      }

      const reply = (item.Remarks || item.Reply || '').trim();
      const date = item.CreatedDate || item.FeedBackDate || item.Date || '';
      const status = item.Status || item.FeedbackStatus || (reply ? 'Replied' : 'Pending');

      return {
        ...item,
        id: (item.Id || item.ID || `req-${idx}`).toString(),
        ID: (item.Id || item.ID || `req-${idx}`).toString(),
        Title: title,
        Subject: title,
        Feedback: details || rawDesc || title,
        Description: details || rawDesc || title,
        FeedbackType: category,
        Category: category,
        FeedBackDate: date,
        Date: date,
        Reply: reply,
        Remarks: reply,
        ReplyDate: item.UpdatedDate || item.ReplyDate || '',
        Status: status,
      };
    });
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

export interface SubmitParentRequestParams {
  partnerId: string;
  userId: string;
  rollNo?: string;
  feedbackType?: string;
  feedback: string;
  title: string;
  name?: string;
  academicYearId?: string;
}

/**
 * Submits a new parent feedback or certificate request.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/AddAppFeedBacks/` (may first call `GetAcyears/`)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `paramsOrUserId: SubmitParentRequestParams | string` (required), `partnerId?: string`, `academicYearId?: string` (plus optional positional args)
 * - **Success Response:** `Promise<boolean>` (`!!data`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in `StudentMessagesScreen.tsx`
 * - **Used In:** `StudentMessagesScreen.tsx`
 *
 * @example
 * await submitParentRequest({ userId: 'U1', partnerId: 'P1', title: 'Bonafide', category: 'Certificate', message: 'Need bonafide' });
 */
export async function submitParentRequest(
  paramsOrUserId: SubmitParentRequestParams | string,
  partnerId?: string,
  academicYearId?: string,
  subject?: string,
  description?: string
): Promise<boolean> {
  try {
    let pId = '';
    let uId = '';
    let acId = '0';
    let subj = '';
    let desc = '';

    if (typeof paramsOrUserId === 'object') {
      pId = paramsOrUserId.partnerId;
      uId = paramsOrUserId.userId;
      acId = paramsOrUserId.academicYearId || '0';
      const category = paramsOrUserId.feedbackType || 'Feed Back';
      const title = (paramsOrUserId.title || '').trim() || category;
      const userMessage = (paramsOrUserId.feedback || '').trim();
      subj = `${category} - ${title}`;
      // Encode structured payload: [Category] Title\n\nDescription
      desc = `[${category}] ${title}\n\n${userMessage}`;
    } else {
      uId = paramsOrUserId;
      pId = partnerId || '';
      acId = academicYearId || '0';
      subj = subject || 'Parent Request';
      desc = description || '';
    }

    if ((!acId || acId === '0') && pId) {
      try {
        const ac = await fetchAcademicYear(pId);
        if (ac?.AcademicYearID) {
          acId = ac.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const response = await apiClient.get('/campusservice/campusservice.svc/AddAppFeedBacks/', {
      params: {
        userid: uId,
        partnerid: pId,
        acyrid: acId || '0',
        subject: subj,
        Description: desc,
      },
    });

    const data = parseWcfResponse(response.data);
    return !!data;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── EXAMINATIONS & MARKS ───────────────────────────────────────────────────

export interface ExamScheduleItem {
  ExamId: string;
  ExaminationID: string;
  ExamName: string;
  StartDate?: string;
  EndDate?: string;
  FromDate?: string;
  ToDate?: string;
  Section?: string;
  ClassName?: string;
  TermId?: string;
}

export type ExamItem = ExamScheduleItem;

export interface StudentSubjectMark {
  subject: string;
  SubjectName?: string;
  maxMarks: number;
  marksObtained: number | string;
  Marks?: string | number;
  MaxMarks?: string | number;
  ActualMarks?: string | number;
  grade?: string;
  Grade?: string;
  gpa?: string;
  GradePoint?: string;
  passFail?: string;
  isAbsent?: boolean;
  remarks?: string;
  Remarks?: string;
}

export interface StudentExamMarksSummary {
  examName: string;
  totalMarks: number;
  maxMarks: number;
  percentage: string;
  grade?: string;
  rank?: string;
  gpa?: string;
  passFail?: string;
  remarks?: string;
  result?: string;
  attendance?: CCEAttendanceInfo;
  subjects: StudentSubjectMark[];
}

export interface StudentExamScheduleRow {
  SubjectId?: string;
  SubjectName: string;
  Date: string;
  Time: string;
  ExamDate?: string;
  FromTime?: string;
  ToTime?: string;
  Marks?: string;
  RoomName?: string;
}

export interface CCEAttendanceInfo {
  AbsentDays: string;
  NoOfDaysWorking: string;
  NoDaysPresent: string;
}

export interface BasicProgressReportResult {
  subjects: Array<{
    Subject: string;
    MaxMarks: string;
    ActualMarks: string;
    Grade: string;
    GradePoint?: string;
    Total?: string;
    [key: string]: any;
  }>;
  attendance?: CCEAttendanceInfo;
}

export interface CCETermItem {
  TermName: string;
  TermMasterId: string;
}

export interface CCETermReportResult {
  columns: string[];
  subjects: Array<Record<string, any>>;
  attendance?: CCEAttendanceInfo;
}

/**
 * Fetch scheduled subjects (time table) for a specific exam using legacy CCESchedule.java ViewCCEExamSchedule
 */
/**
 * Fetches the exam timetable/schedule for a class, section, and exam with two fallback endpoints.
 *
 * - **Method & Endpoint:**
 *   - Primary: `GET /campusservice/campusservice.svc/ViewCCEExamSchedule/`
 *   - Fallback 1: `GET /campusservice/campusservice.svc/ViewScheduleExams/`
 *   - Fallback 2: `GET /campusservice/campusservice.svc/examWiseSubjects/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `partnerId: string`, `academicYearId: string`, `classId: string`, `sectionId: string`, `examId: string` (required); `examName?: string`
 * - **Success Response:** `Promise<ExamScheduleItem[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `StudentMarksScreen.tsx` (via `fetchCCEExamSchedule` alias)
 *
 * @example
 * const schedule = await fetchStudentExamSchedule('P1', '2025', '10', '2', 'E1', 'Unit Test 1');
 */
export async function fetchStudentExamSchedule(
  partnerId: string,
  academicYearId: string,
  classId: string,
  sectionId: string,
  examId: string,
  examName: string
): Promise<StudentExamScheduleRow[]> {
  try {
    let list: any[] = [];

    // 1. Try ViewCCEExamSchedule (matching legacy UniCampus CCESchedule.java case 22)
    try {
      const response = await apiClient.get('/campusservice/campusservice.svc/ViewCCEExamSchedule/', {
        params: {
          ClassId: classId,
          Section: sectionId,
          PartnerID: partnerId,
          SelectedExam: examName || examId,
          AcademicYearID: academicYearId || '0',
        },
      });
      const data = parseWcfResponse(response.data);
      // Handles empty string key "" returned by WCF as well as Table/Table1
      const rawList =
        data?.Table ||
        data?.[''] ||
        data?.Table1 ||
        (Array.isArray(data) ? data : Object.values(data || {}).find(Array.isArray) || []);
      if (Array.isArray(rawList) && rawList.length > 0) {
        list = rawList;
      }
    } catch (_) {}

    // 2. Fallback to ViewScheduleExams if ViewCCEExamSchedule returns empty
    if (list.length === 0) {
      try {
        const vseRes = await apiClient.get('/campusservice/campusservice.svc/ViewScheduleExams/', {
          params: {
            ClassId: classId,
            Section: sectionId,
            PartnerID: partnerId,
            SelectedExam: examId || examName,
            AcademicYearID: academicYearId || '0',
          },
        });
        const vseData = parseWcfResponse(vseRes.data);
        const vseRaw =
          vseData?.Table1 ||
          vseData?.Table ||
          vseData?.[''] ||
          (Array.isArray(vseData) ? vseData : Object.values(vseData || {}).find(Array.isArray) || []);
        if (Array.isArray(vseRaw) && vseRaw.length > 0) {
          list = vseRaw;
        }
      } catch (_) {}
    }

    // 3. Fallback to examWiseSubjects if still empty
    if (list.length === 0) {
      try {
        const fbRes = await apiClient.get('/campusservice/campusservice.svc/examWiseSubjects/', {
          params: {
            userId: classId,
            classId: classId,
            sectionId: sectionId,
            examinationId: examId,
            PartnerID: partnerId,
            SelectedExam: examName || '',
            AcademicYearID: academicYearId || '0',
          },
        });
        const fbData = parseWcfResponse(fbRes.data);
        const fbList = fbData?.Table || fbData?.Table1 || fbData?.[''] || [];
        if (Array.isArray(fbList)) list = fbList;
      } catch (_) {}
    }

    return list.map((item: any, idx: number) => {
      const fromTime = (item.FromTime || item.StartTime || '').toString().trim();
      const toTime = (item.ToTime || item.EndTime || '').toString().trim();
      const timeDisplay = fromTime && toTime ? `${fromTime} - ${toTime}` : fromTime || toTime || item.Time || item.ExamTime || '';
      const examDate = (item.ExamDate || item.Date || item.Examdate || item.StartDate || '').toString().trim();
      const marks = (item.Marks !== undefined && item.Marks !== null ? item.Marks : item.MaxMarks !== undefined ? item.MaxMarks : '').toString().trim();

      return {
        SubjectId: (item.SubjectID || item.SubjectId || `subj-${idx}`).toString(),
        SubjectName: item.SubjectName || item.Subject || 'Unknown Subject',
        Date: examDate,
        ExamDate: examDate,
        Time: timeDisplay,
        FromTime: fromTime,
        ToTime: toTime,
        Marks: marks,
        RoomName: item.RoomName || '',
      };
    });
  } catch (error) {
    console.warn('Failed to fetch exam schedule:', error);
    return [];
  }
}

/** Alias for `fetchStudentExamSchedule` used by `StudentMarksScreen.tsx`. */
export const fetchCCEExamSchedule = fetchStudentExamSchedule;

/**
 * Fetches the list of scheduled exams for a student's class.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadScheduleExams/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `arg1: string`, `arg2: string`, `arg3?: string` (supports `(partnerId, academicYearId, classId)` or `(classId, partnerId, academicYearId)`)
 * - **Success Response:** `Promise<ExamScheduleRecord[]>` (parsed from `data.Table` or array `data`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in UI
 * - **Used In:** `StudentMarksScreen.tsx`, `AnalyticsScreen.tsx`
 *
 * @example
 * const exams = await fetchStudentExams('P1', '2025', '10');
 */
export async function fetchStudentExams(
  arg1: string,
  arg2: string,
  arg3?: string,
  arg4?: string
): Promise<ExamScheduleItem[]> {
  try {
    // Supports (schoolId, academicId, classId, sectionId) OR (classId, partnerId, academicYearId)
    let classId = '0';
    let partnerId = '';
    let academicId = '0';

    if (arg4 !== undefined) {
      partnerId = arg1;
      academicId = arg2;
      classId = arg3 || '0';
    } else {
      classId = arg1;
      partnerId = arg2;
      academicId = arg3 || '0';
    }

    const response = await apiClient.get('/campusservice/campusservice.svc/LoadScheduleExams/', {
      params: {
        ClassId: classId,
        PartnerID: partnerId,
        acdemicId: academicId,
      },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];

    return list.map((item: any) => ({
      ExamId: (item.ExaminationID || item.ExamId || item.ExamID || '').toString(),
      ExaminationID: (item.ExaminationID || item.ExamId || item.ExamID || '').toString(),
      ExamName: item.Examination || item.ExamName || item.ExaminationName || 'Examination',
      StartDate: item.FromDate || item.StartDate,
      EndDate: item.ToDate || item.EndDate,
      FromDate: item.FromDate,
      ToDate: item.ToDate,
      Section: item.Section ? item.Section.toString() : undefined,
      ClassName: item.ClassName || undefined,
      TermId: item.TermId ? item.TermId.toString() : undefined,
      CCETermID: item.CCETermID ? item.CCETermID.toString() : undefined,
    }));
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches basic progress report marks and attendance summary for a student exam.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/BasicProgressReportData/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `userId: string`, `classId: string`, `sectionId: string`, `partnerId: string`, `examId: string`, `academicYearId: string` (all required)
 * - **Success Response:** `Promise<ExamMarksSummary | null>` (`Table1`/`Table` for subjects, `Table2` for attendance)
 * - **Errors:** Swallows errors and returns `null`
 * - **Used In:** `studentPortal.ts` (internal fallback in `fetchStudentExamMarks`)
 *
 * @example
 * const report = await fetchBasicProgressReport('U1', '10', '2', 'P1', 'E1', '2025');
 */
export async function fetchBasicProgressReport(
  userId: string,
  classId: string,
  sectionId: string,
  partnerId: string,
  examId: string,
  academicYearId: string
): Promise<BasicProgressReportResult> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/BasicProgressReportData/', {
      params: {
        userID: userId,
        classId: classId,
        sectionId: sectionId,
        partnerId: partnerId,
        examslist: examId,
        academicyearid: academicYearId,
      },
    });
    const data = parseWcfResponse(response.data);
    const table1 = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
    const rawSubjects = Array.isArray(table1) ? table1 : [];

    const subjects = rawSubjects.map((item: any) => {
      let maxMarks = item.MaxMarks ? item.MaxMarks.toString() : '';
      let actMarks = item.ActualMarks ? item.ActualMarks.toString() : '';
      const totalStr = (item.Total || '').toString().trim();

      if (totalStr.includes('/')) {
        const parts = totalStr.split('/');
        if (parts.length === 2) {
          actMarks = parts[0].trim();
          maxMarks = parts[1].trim();
        }
      } else if (!actMarks && totalStr) {
        actMarks = totalStr;
      }

      return {
        ...item,
        Subject: item.Subject || item.SubjectName || 'Subject',
        MaxMarks: maxMarks || '100',
        ActualMarks: actMarks || '0',
        Grade: item.Grade || '-',
        GradePoint: item.GradePoint || item.GPA || '-',
        Total: totalStr,
      };
    });

    let attendance: CCEAttendanceInfo | undefined;
    const table2 = data?.Table2 || [];
    if (Array.isArray(table2) && table2.length > 0) {
      attendance = {
        AbsentDays: (table2[0].AbsentDays || '0').toString(),
        NoOfDaysWorking: (table2[0].NoOfDaysWorking || '0').toString(),
        NoDaysPresent: (table2[0].NoDaysPresent || '0').toString(),
      };
    }

    return { subjects, attendance };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches CCE term definitions for a school and academic year.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/CCETerms/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `partnerId: string` (required), `academicYearId: string` (required)
 * - **Success Response:** `Promise<CCETermItem[]>` (`Array<{ termId, termName }>`)
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `TermReportScreen.tsx`
 *
 * @example
 * const terms = await fetchCCETerms('P1', '2025');
 */
export async function fetchCCETerms(
  partnerId: string,
  academicYearId: string
): Promise<CCETermItem[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/CCETerms/', {
      params: {
        partnerId: partnerId,
        academicyearid: academicYearId,
      },
    });
    const data = parseWcfResponse(response.data);
    const table = data?.Table || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];
    return list.map((item: any) => ({
      TermName: (item.TermName || item.Term || '').toString(),
      TermMasterId: (item.TermMasterId || item.TermId || item.ID || '').toString(),
    }));
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches a student's CCE term-wise report card with dynamic assessment columns and attendance.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/CCETermReport/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `userId: string`, `classId: string`, `sectionId: string`, `partnerId: string`, `termId: string`, `academicYearId: string` (all required)
 * - **Success Response:** `Promise<CCETermReportData | null>` (`{ columns, rows, attendance }`)
 * - **Errors:** Swallows errors and returns `null`
 * - **Used In:** `TermReportScreen.tsx`
 *
 * @example
 * const report = await fetchCCETermReport('U1', '10', '2', 'P1', 'T1', '2025');
 */
export async function fetchCCETermReport(
  userId: string,
  classId: string,
  sectionId: string,
  partnerId: string,
  termId: string,
  academicYearId: string
): Promise<CCETermReportResult> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/CCETermReport/', {
      params: {
        userID: userId,
        classId: classId,
        sectionId: sectionId,
        partnerId: partnerId,
        termId: termId,
        academicyearid: academicYearId,
      },
    });
    const data = parseWcfResponse(response.data);
    const table1 = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
    const rows = Array.isArray(table1) ? table1 : [];

    const detectedColumns: string[] = [];
    if (rows.length > 0) {
      const firstRow = rows[0];
      Object.keys(firstRow).forEach((key) => {
        if (!detectedColumns.includes(key)) {
          detectedColumns.push(key);
        }
      });
    }

    let attendance: CCEAttendanceInfo | undefined;
    const table2 = data?.Table2 || [];
    if (Array.isArray(table2) && table2.length > 0) {
      attendance = {
        AbsentDays: (table2[0].AbsentDays || '0').toString(),
        NoOfDaysWorking: (table2[0].NoOfDaysWorking || '0').toString(),
        NoDaysPresent: (table2[0].NoDaysPresent || '0').toString(),
      };
    }

    return {
      columns: detectedColumns,
      subjects: rows,
      attendance,
    };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches subject-wise exam marks and overall result summary for a student, falling back to `fetchBasicProgressReport`.
 *
 * - **Method & Endpoint:**
 *   - Primary: `GET /campusservice/campusservice.svc/ViewExamMarks/`
 *   - Fallback: `GET /campusservice/campusservice.svc/BasicProgressReportData/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `arg1`–`arg6` (supports `(userId, partnerId, academicYearId, classId, sectionId, examId)` or `(partnerId, academicYearId, classId, sectionId, userId, examId)`)
 * - **Success Response:** `Promise<ExamMarksSummary | null>`
 * - **Errors:** Swallows primary/fallback errors and returns `null`
 * - **Used In:** `StudentMarksScreen.tsx`, `AnalyticsScreen.tsx`
 *
 * @example
 * const marks = await fetchStudentExamMarks('U1', 'P1', '2025', '10', '2', 'E1');
 */
export async function fetchStudentExamMarks(
  arg1: string,
  arg2: string,
  arg3: string,
  arg4?: string,
  arg5?: string,
  arg6?: string
): Promise<StudentExamMarksSummary> {
  let partnerId = '';
  let examId = '';
  let userId = '';
  let classId = '0';
  let sectionId = '0';
  let academicYearId = '0';

  if (arg4 !== undefined) {
    userId = arg1;
    classId = arg2;
    sectionId = arg3;
    partnerId = arg4;
    examId = arg5 || '';
    academicYearId = arg6 || '0';
  } else {
    partnerId = arg1;
    examId = arg2;
    userId = arg3;
  }

  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/ViewExamMarks/', {
      params: {
        UserId: userId,
        ClassId: classId,
        SectionId: sectionId,
        PartnerID: partnerId,
        SelectedExam: examId,
        AcademicYearID: academicYearId,
      },
    });

    const data = parseWcfResponse(response.data);
    const table1 = data?.Table1 || data?.Table || data?.[''] || (Array.isArray(data) ? data : []);
    const rawSubjects = Array.isArray(table1) ? table1 : [];

    let totalObtained = 0;
    let totalMax = 0;

    const subjects: StudentSubjectMark[] = rawSubjects.map((sub: any) => {
      const isAbsent = String(sub.isabsent || sub.isAbsent || '').toLowerCase() === 'true';
      const maxMarks = Number(sub.MaxMarks || sub.maxMarks || 100);
      const rawAct = sub.ActualMarks !== undefined && sub.ActualMarks !== null ? sub.ActualMarks : sub.Marks || sub.MarksObtained || 0;
      const marksObtained = isAbsent ? 'AB' : (typeof rawAct === 'number' ? rawAct : parseFloat(rawAct) || 0);

      if (!isAbsent && typeof marksObtained === 'number') {
        totalObtained += marksObtained;
      }
      totalMax += maxMarks;

      return {
        subject: sub.SubjectName || sub.Subject || 'Subject',
        SubjectName: sub.SubjectName || sub.Subject || 'Subject',
        marksObtained,
        maxMarks,
        Marks: marksObtained,
        MaxMarks: maxMarks,
        ActualMarks: sub.ActualMarks || marksObtained,
        grade: sub.Grade || '',
        Grade: sub.Grade || '',
        gpa: sub.GradePoint || sub.GPA || '',
        GradePoint: sub.GradePoint || sub.GPA || '',
        passFail: isAbsent ? 'Absent' : (typeof marksObtained === 'number' && marksObtained >= maxMarks * 0.35 ? 'Pass' : 'Fail'),
        isAbsent,
        remarks: sub.Remarks || '',
        Remarks: sub.Remarks || '',
      };
    });

    let percentage = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(1)).toString() : '0';
    let grade = '';
    let result = '';
    let rank = '';
    let gpa = '';
    let attendance: CCEAttendanceInfo | undefined;

    const table2 = data?.Table2 || [];
    if (Array.isArray(table2) && table2.length > 0) {
      const t2 = table2[0];
      if (t2.Percentage) percentage = parseFloat(t2.Percentage).toFixed(2);
      if (t2.Grade) grade = t2.Grade.toString();
      if (t2.Result) result = t2.Result.toString();
      if (t2.Rank) rank = t2.Rank.toString();
      if (t2.GPA) gpa = t2.GPA.toString();

      attendance = {
        AbsentDays: (t2.AbsentDays || '0').toString(),
        NoOfDaysWorking: (t2.NoOfDaysWorking || '0').toString(),
        NoDaysPresent: (t2.NoDaysPresent || '0').toString(),
      };
    }

    if (subjects.length > 0) {
      return {
        examName: 'Examination Report',
        totalMarks: totalObtained,
        maxMarks: totalMax,
        percentage,
        grade,
        result,
        rank,
        gpa,
        attendance,
        subjects,
      };
    }
  } catch (err) {
    console.warn('ViewExamMarks non-fatal:', err);
  }

  // Fallback to BasicProgressReportData
  try {
    const bReport = await fetchBasicProgressReport(userId, classId, sectionId, partnerId, examId, academicYearId);
    const mappedSubs: StudentSubjectMark[] = bReport.subjects.map((s) => ({
      subject: s.Subject,
      SubjectName: s.Subject,
      maxMarks: parseFloat(s.MaxMarks) || 100,
      marksObtained: s.ActualMarks,
      Marks: s.ActualMarks,
      MaxMarks: s.MaxMarks,
      ActualMarks: s.ActualMarks,
      grade: s.Grade,
      Grade: s.Grade,
      gpa: s.GradePoint,
      GradePoint: s.GradePoint,
    }));

    let totObt = 0;
    let totMax = 0;
    mappedSubs.forEach((m) => {
      const ob = typeof m.marksObtained === 'number' ? m.marksObtained : parseFloat(m.marksObtained as string) || 0;
      totObt += ob;
      totMax += m.maxMarks;
    });

    return {
      examName: 'Examination Report',
      totalMarks: totObt,
      maxMarks: totMax,
      percentage: totMax > 0 ? ((totObt / totMax) * 100).toFixed(1) : '0',
      attendance: bReport.attendance,
      subjects: mappedSubs,
    };
  } catch (e: any) {
    return {
      examName: 'Examination Report',
      totalMarks: 0,
      maxMarks: 0,
      percentage: '0',
      subjects: [],
    };
  }
}

// ─── FEES ───────────────────────────────────────────────────────────────────

export interface FeeDueRecord {
  FeeDueID?: string;
  id?: string;
  HeadName?: string;
  FeeHeadName?: string;
  SubHead?: string;
  TermName?: string;
  Amount?: number;
  Concession?: number;
  TotalAmount?: number;
  HeadAmount?: number | string;
  AmountPaid?: number | string;
  Paid?: number;
  Balance?: number;
  DueDate?: string;
  Studentname?: string;
  PGMId?: string;
}

export type StudentFeeDueItem = FeeDueRecord;

export interface FeePaymentRecord {
  ReceiptNo?: string;
  ReceiptDate?: string;
  PaidAmount: string | number;
  PaymentMode?: string;
  TermName?: string;
  FeeHeadName?: string;
  FEEHEADNAME?: string;
  TransactionID?: string;
  FinePaid?: string | number;
  FineAmount?: string | number;
  Date?: string;
  PaymentDate?: string;
  Status?: string;
  TransactionStatus?: string;
  ClientTransactionID?: string;
  PGTransactionID?: string;
}

export type StudentFeePaymentReceipt = FeePaymentRecord;

/**
 * Fetches pending fee dues for a student by admission number, falling back to user ID.
 *
 * - **Method & Endpoint:**
 *   - Primary: `GET /campusservice/campusservice.svc/LoadFeeDueDetailsByAdmNo/`
 *   - Fallback: `GET /campusservice/campusservice.svc/GetFeeDues/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `admissionNo: string` (required), `partnerId: string` (required), `academicYearId?: string`, `userId?: string`
 * - **Success Response:** `Promise<FeeDueRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `StudentFeesScreen.tsx`, `AnalyticsScreen.tsx`
 *
 * @example
 * const dues = await fetchStudentFeeDues('ADM001', 'P1', '2025', 'U1');
 */
export async function fetchStudentFeeDues(
  admissionNo: string,
  partnerId: string,
  academicYearId?: string,
  userId?: string
): Promise<FeeDueRecord[]> {
  try {
    let acYear = academicYearId && academicYearId !== '0' ? academicYearId : '';
    if (!acYear && partnerId) {
      try {
        const ac = await fetchAcademicYear(partnerId);
        if (ac?.AcademicYearID) {
          acYear = ac.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const identifiers = Array.from(
      new Set([admissionNo?.trim(), userId?.trim()].filter(Boolean) as string[])
    );

    const parseDueItems = (list: any[]) => {
      return list.map((item: any, idx: number) => {
        const headAmount = Number(item.HeadAmount ?? item.TotalAmount ?? item.Amount ?? 0);
        const paid = Number(item.AmountPaid ?? item.Paid ?? 0);
        const dueAmount = item.AmountDue !== undefined
          ? Number(item.AmountDue)
          : item.Balance !== undefined
          ? Number(item.Balance)
          : Math.max(0, headAmount - paid);

        return {
          ...item,
          FeeDueID: (item.FeeDueID || item.FeeHeadID || item.DueId || `due-${idx}`).toString(),
          id: (item.FeeDueID || item.FeeHeadID || item.DueId || `due-${idx}`).toString(),
          SubHead: item.FEEHEADNAME || item.FeeHeadName || item.SubHead || item.HeadName || 'Fee Installment',
          TermName: item.FEEHEADNAME || item.FeeHeadName || item.TermName || item.SubHead || `Fee Term ${idx + 1}`,
          TotalAmount: headAmount,
          Amount: headAmount,
          Paid: paid,
          Balance: dueAmount,
          DueDate: item.DUEDATE || item.Duedate || item.DueDate || 'N/A',
        };
      });
    };

    // 1. Try LoadFeeDueDetailsByAdmNo with available identifiers
    for (const id of identifiers) {
      try {
        const response = await apiClient.get(
          '/campusservice/campusservice.svc/LoadFeeDueDetailsByAdmNo/',
          {
            params: {
              AdminNo: id,
              PartnerID: partnerId,
              AcademicYearID: acYear || '0',
            },
          }
        );

        const data = parseWcfResponse(response.data);
        const table = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
        const list = Array.isArray(table) ? table : [];
        if (list.length > 0) {
          return parseDueItems(list);
        }
      } catch (_) {}
    }

    // 2. Fallback to GetFeeDues
    for (const id of identifiers) {
      try {
        const fbResponse = await apiClient.get('/campusservice/campusservice.svc/GetFeeDues/', {
          params: {
            UserId: id,
            partnerId: partnerId,
            acdemicId: acYear || '0',
          },
        });
        const fbData = parseWcfResponse(fbResponse.data);
        const fbTable = fbData?.Table1 || fbData?.Table || (Array.isArray(fbData) ? fbData : []);
        const fbList = Array.isArray(fbTable) ? fbTable : [];
        if (fbList.length > 0) {
          return parseDueItems(fbList);
        }
      } catch (_) {}
    }

    return [];
  } catch (error) {
    console.warn('[fetchStudentFeeDues] Error loading fee dues:', error);
    return [];
  }
}

/**
 * Fetches fee payment history and receipts for a student.
 *
 * - **Method & Endpoint:**
 *   - Primary: `GET /campusservice/campusservice.svc/PaymentHistoryByAdmNo/`
 *   - Fallback: `GET /campusservice/campusservice.svc/GetFeePayments/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `userId: string` (required), `partnerId: string` (required), `academicYearId?: string`, `admissionNo?: string`
 * - **Success Response:** `Promise<FeePaymentRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `StudentFeesScreen.tsx`
 *
 * @example
 * const payments = await fetchStudentFeePayments('U1', 'P1', '2025', 'ADM001');
 */
export async function fetchStudentFeePayments(
  userId: string,
  partnerId: string,
  academicYearId?: string,
  admissionNo?: string
): Promise<FeePaymentRecord[]> {
  try {
    let acYear = academicYearId && academicYearId !== '0' ? academicYearId : '';
    if (!acYear && partnerId) {
      try {
        const ac = await fetchAcademicYear(partnerId);
        if (ac?.AcademicYearID) {
          acYear = ac.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const identifiers = Array.from(
      new Set([admissionNo?.trim(), userId?.trim()].filter(Boolean) as string[])
    );

    const parsePaymentItems = (list: any[]) => {
      return list.map((p: any) => ({
        ...p,
        ReceiptNo: p.ReceiptNo || p.ReceiptNumber || p.RefNo || '',
        ReceiptDate: p.LastPaidDate || p.Date || p.PaymentDate || '',
        PaidAmount: p.AmtPaid || p.PaidAmount || p.Amount || 0,
        PaymentMode: p.PaymentMode || p.ModeOfPayment || 'Online Payment',
        TermName: p.FeeHeadName || p.FEEHEADNAME || p.TermName || 'School Fee',
        TransactionID: p.TransactionID || p.RefNo || '',
        FinePaid: p.FinePaid || 0,
      }));
    };

    // 1. Try PaymentHistoryByAdmNo
    for (const id of identifiers) {
      try {
        const histResp = await apiClient.get('/campusservice/campusservice.svc/PaymentHistoryByAdmNo/', {
          params: {
            AdminNo: id,
            PartnerID: partnerId,
            AcademicYearID: acYear || '0',
          },
        });
        const histData = parseWcfResponse(histResp.data);
        const histTable = histData?.Table1 || histData?.Table || (Array.isArray(histData) ? histData : []);
        const histList = Array.isArray(histTable) ? histTable : [];
        if (histList.length > 0) {
          return parsePaymentItems(histList);
        }
      } catch (_) {}
    }

    // 2. Try GetFeePayments
    for (const id of identifiers) {
      try {
        const response = await apiClient.get('/campusservice/campusservice.svc/GetFeePayments/', {
          params: {
            UserId: id,
            partnerId: partnerId,
            acdemicId: acYear || '0',
          },
        });

        const data = parseWcfResponse(response.data);
        const table = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
        const list = Array.isArray(table) ? table : [];
        if (list.length > 0) {
          return parsePaymentItems(list);
        }
      } catch (_) {}
    }

    return [];
  } catch (error) {
    console.warn('[fetchStudentFeePayments] Error loading fee payments:', error);
    return [];
  }
}

// ─── HOMEWORK ───────────────────────────────────────────────────────────────

export interface HomeworkRecord {
  HomeworkID?: string;
  TaskID?: string | number;
  HomeworkTaskID?: string | number;
  Title?: string;
  SubjectName: string;
  Description?: string;
  Details?: string;
  GivenDate?: string;
  Date?: string;
  CreatedDate?: string;
  SubmissionDate?: string;
  DueDate?: string;
  TeacherName?: string;
  CreatedBy?: string;
  StatusName?: string;
  TypeName?: string;
  AttachmentUrl?: string;
  AttachementUrl?: string;
  AttachmentName?: string;
  AttachmentID?: string;
  AttachmentPath?: string;
  UploadPath?: string;
  Attachments?: ParsedAttachment[];
}

export type StudentHomeworkItem = HomeworkRecord;

/**
 * Fetches homework assignments for a student's class and section with grouped attachments.
 *
 * - **Method & Endpoint:**
 *   - Primary: `GET /studentservice/StudentService.svc/GetStudentAllTaskNotices/` (`TaskOrNotice='H'`)
 *   - Fallback: `GET /studentservice/StudentService.svc/GetAllTasksStudent/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `arg1: string`, `arg2?: string`, `arg3?: string`, `arg4?: string`, `arg5?: string` (supports `(partnerId, academicYearId, classId, sectionId, userId)` or `(classId, sectionId, partnerId, academicYearId)`)
 * - **Success Response:** `Promise<HomeworkRecord[]>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; fallback errors are caught silently
 * - **Used In:** `StudentHomeworkScreen.tsx`, `notificationService.ts`
 *
 * @example
 * const homework = await fetchStudentHomework('P1', '2025', '10', '2');
 */
export async function fetchStudentHomework(
  arg1: string,
  arg2?: string,
  arg3?: string,
  arg4?: string,
  arg5?: string
): Promise<HomeworkRecord[]> {
  try {
    let partnerId = '';
    let classId = '';
    let sectionId = '';
    let academicYearId = '0';

    // Support both (partnerId, classId, sectionId, academicYearId, userId)
    // and legacy (classId, sectionId, partnerId, academicYearId)
    if (arg4 !== undefined || arg5 !== undefined) {
      partnerId = arg1;
      classId = arg2 || '0';
      sectionId = arg3 || '0';
      academicYearId = arg4 && arg4 !== '0' ? arg4 : '0';
    } else if (arg3 !== undefined) {
      // 3 args: partnerId, classId, sectionId
      partnerId = arg1;
      classId = arg2 || '0';
      sectionId = arg3 || '0';
    } else {
      partnerId = arg1;
    }

    // Auto-resolve academicYearId if not provided or '0'
    if ((!academicYearId || academicYearId === '0') && partnerId) {
      try {
        const ac = await fetchAcademicYear(partnerId);
        if (ac?.AcademicYearID) {
          academicYearId = ac.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const response = await apiClient.get(
      '/studentservice/StudentService.svc/GetStudentAllTaskNotices/',
      {
        params: {
          classID: classId,
          sectionID: sectionId,
          partnerId: partnerId,
          academicyearid: academicYearId,
          TaskID: '0',
          TaskOrNotice: 'H',
        },
      }
    );

    const data = parseWcfResponse(response.data);
    const rows = data?.Rows || data?.Table || [];
    const list = Array.isArray(rows) ? rows : [];

    // Filter to homework items only (exclude Type === 'N') and exclude deleted/removed records
    let hwList = list.filter((item: any) => {
      const type = (item.Type || '').toUpperCase();
      const typeName = (item.TypeName || '').toLowerCase();
      
      const statusStr = String(item.StatusName || item.Status || item.StatusId || item.Status_Name || item.Status_Id || '').toLowerCase();
      const isDel = item.IsDeleted || item.IsDelete || item.Is_Deleted || item.Deleted || item.IsCancel || item.IsCancelled;
      const isDeleted = isDel === true || isDel === 1 || String(isDel).toLowerCase() === 'true' || String(isDel) === '1';
                        
      const isActiveProp = item.IsActive !== undefined ? item.IsActive : (item.Active !== undefined ? item.Active : (item.Is_Active !== undefined ? item.Is_Active : undefined));
      const isActive = isActiveProp !== undefined 
          ? (isActiveProp === true || isActiveProp === 1 || String(isActiveProp).toLowerCase() === 'true' || String(isActiveProp).toLowerCase() === 'y') 
          : true;
          
      const isStatusZero = String(item.Status) === '0' || String(item.StatusId) === '0' || String(item.Status_Id) === '0' || String(item.Status) === '-1' || String(item.StatusId) === '-1' || String(item.Status_Id) === '-1';
      const isNotDeleted = statusStr !== 'deleted' && statusStr !== 'inactive' && statusStr !== 'canceled' && statusStr !== 'cancelled' && statusStr !== 'removed' && statusStr !== '-1' && !isDeleted && isActive && !isStatusZero;
      
      return type !== 'N' && typeName !== 'notice' && isNotDeleted;
    });

    // Enforce class/section targeting locally in case the backend ignores the query params
    if (classId && classId !== '0') {
      hwList = hwList.filter((item: any) => {
        const itemClassId = (item.ClassId || item.ClassID || '').toString();
        // If the item doesn't have a class ID attached, assume it's global or we can't filter
        if (!itemClassId || itemClassId === '0') return true;
        return itemClassId === classId;
      });
    }

    if (sectionId && sectionId !== '0') {
      hwList = hwList.filter((item: any) => {
        const itemSectionId = (item.SectionId || item.SectionID || '').toString();
        // If the item doesn't have a section ID attached, assume it's global or we can't filter
        if (!itemSectionId || itemSectionId === '0') return true;
        
        // Sometimes backend sends a comma-separated list of section IDs
        if (itemSectionId.includes(',')) {
          return itemSectionId.split(',').map((s: string) => s.trim()).includes(sectionId);
        }
        return itemSectionId === sectionId;
      });
    }

    if (hwList.length > 0) {
      const hwMap = new Map<string, HomeworkRecord>();
      hwList.forEach((item: any, idx: number) => {
        const hwId = (item.HomeworkTaskID || item.TaskID || item.HomeworkID || `hw-${idx}`).toString();
        const fileUrl = (item.AttachementUrl || item.AttachmentUrl || item.AttachmentPath || item.UploadPath || item.FilePath || '').trim();
        const parsed = parseAttachments(fileUrl, item.AttachmentName);
        
        if (hwMap.has(hwId)) {
          const existing = hwMap.get(hwId)!;
          existing.Attachments = [...(existing.Attachments || []), ...parsed];
        } else {
          hwMap.set(hwId, {
            ...item,
            HomeworkID: hwId,
            Title: item.Title || item.SubjectName || item.TaskTitle || 'Homework Assignment',
            SubjectName: item.SubjectName || item.ClassName || 'General',
            Description: item.Description || item.Details || item.TaskDescription || item.Remarks || '',
            GivenDate: item.CreatedDate || item.Date || item.GivenDate || '',
            SubmissionDate: item.DueDate || item.SubmissionDate || item.SubmitionDate || '',
            TeacherName: item.TeacherName || item.CreatedBy || 'Class Teacher',
            Attachments: parsed,
            AttachmentUrl: parsed.length > 0 ? parsed[0].url : '',
            AttachementUrl: parsed.length > 0 ? parsed[0].url : '',
            AttachmentName: parsed.length > 0 ? parsed[0].name : '',
          });
        }
      });
      return Array.from(hwMap.values());
    }

    // Fallback to GetAllTasksStudent (from legacy UniCampus HomeWork.java case 11)
    try {
      const fbResponse = await apiClient.get('/studentservice/StudentService.svc/GetAllTasksStudent/', {
        params: {
          userID: '',
          classID: classId,
          sectionID: sectionId,
          partnerId: partnerId,
          academicyearid: academicYearId,
          TaskID: '0',
        },
      });
      const fbData = parseWcfResponse(fbResponse.data);
      const fbRows = fbData?.Rows || fbData?.Table || fbData?.Table1 || [];
      const fbList = Array.isArray(fbRows) ? fbRows : [];

      const filteredFbList = fbList.filter((item: any) => {
        const type = (item.Type || '').toUpperCase();
        const typeName = (item.TypeName || '').toLowerCase();
        const statusStr = String(item.StatusName || item.Status || item.StatusId || '').toLowerCase();
        const hasContent = Boolean(item.Title || item.TaskTitle || item.SubjectName || item.Description);
        return type !== 'N' && typeName !== 'notice' && statusStr !== 'deleted' && statusStr !== 'canceled' && statusStr !== 'inactive' && hasContent;
      });

      if (filteredFbList.length > 0) {
        const fallbackMap = new Map<string, HomeworkRecord>();
        filteredFbList.forEach((item: any, idx: number) => {
          const hwId = (item.HomeworkTaskID || item.TaskID || item.HomeworkID || `hw-${idx}`).toString();
          const fileUrl = (item.AttachementUrl || item.AttachmentUrl || item.AttachmentPath || item.UploadPath || item.FilePath || '').trim();
          const parsed = parseAttachments(fileUrl, item.AttachmentName);

          fallbackMap.set(hwId, {
            ...item,
            HomeworkID: hwId,
            Title: item.Title || item.TaskTitle || item.SubjectName || '',
            SubjectName: item.SubjectName || item.ClassName || 'General',
            Description: item.Description || item.Details || '',
            GivenDate: item.CreatedDate || item.Date || item.GivenDate || '',
            SubmissionDate: item.DueDate || item.SubmissionDate || '',
            TeacherName: item.TeacherName || item.CreatedBy || 'Class Teacher',
            Attachments: parsed,
            AttachmentUrl: parsed.length > 0 ? parsed[0].url : '',
            AttachementUrl: parsed.length > 0 ? parsed[0].url : '',
            AttachmentName: parsed.length > 0 ? parsed[0].name : '',
          });
        });
        return Array.from(fallbackMap.values());
      }
    } catch (_) {}

    return [];
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── SCHOOL NOTICES ──────────────────────────────────────────────────────────

export interface NoticeRecord {
  NoticeID: string;
  HomeworkTaskID?: string | number;
  TaskID?: string | number;
  Title: string;
  Description?: string;
  Details?: string;
  Date?: string;
  CreatedDate?: string;
  DueDate?: string;
  TeacherName?: string;
  CreatedBy?: string;
  ClassName?: string;
  SectionName?: string;
  AttachmentUrl?: string;
  AttachementUrl?: string;
  AttachmentName?: string;
  AttachmentID?: string;
  Attachments?: ParsedAttachment[];
}

export type StudentNoticeItem = NoticeRecord;

/**
 * Fetches school notices for a student's class and section with grouped attachments.
 *
 * - **Method & Endpoint:** `GET /studentservice/StudentService.svc/GetStudentAllTaskNotices/` (`TaskOrNotice='N'`)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `arg1: string`, `arg2?: string`, `arg3?: string`, `arg4?: string` (supports `(partnerId, academicYearId, classId, sectionId)` or `(classId, sectionId, partnerId, academicYearId)`)
 * - **Success Response:** `Promise<NoticeRecord[]>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in UI
 * - **Used In:** `StudentNoticesScreen.tsx`, `notificationService.ts`
 *
 * @example
 * const notices = await fetchStudentNotices('P1', '2025', '10', '2');
 */
export async function fetchStudentNotices(
  arg1: string,
  arg2?: string,
  arg3?: string,
  arg4?: string,
  arg5?: string
): Promise<NoticeRecord[]> {
  try {
    let partnerId = '';
    let classId = '';
    let sectionId = '';
    let academicYearId = '0';

    if (arg4 !== undefined || arg5 !== undefined) {
      partnerId = arg1;
      classId = arg2 || '0';
      sectionId = arg3 || '0';
      academicYearId = arg4 && arg4 !== '0' ? arg4 : '0';
    } else if (arg3 !== undefined) {
      partnerId = arg1;
      classId = arg2 || '0';
      sectionId = arg3 || '0';
    } else {
      partnerId = arg1;
    }

    if ((!academicYearId || academicYearId === '0') && partnerId) {
      try {
        const ac = await fetchAcademicYear(partnerId);
        if (ac?.AcademicYearID) {
          academicYearId = ac.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const response = await apiClient.get('/studentservice/StudentService.svc/GetStudentAllTaskNotices/', {
      params: { classID: classId, sectionID: sectionId, partnerId, academicyearid: academicYearId, TaskID: '0', TaskOrNotice: 'N' },
    });

    const data = parseWcfResponse(response.data);
    const rows = data?.Rows || data?.Table || data?.Table1 || [];
    const list = Array.isArray(rows) ? rows : [];

    // Filter to notices only (Type === 'N' or TypeName === 'notice') and exclude deleted/removed records
    let noticeRows = list.filter((item: any) => {
      const type = (item.Type || '').toUpperCase();
      const typeName = (item.TypeName || '').toLowerCase();
      
      const statusStr = String(item.StatusName || item.Status || item.StatusId || item.Status_Name || item.Status_Id || '').toLowerCase();
      const isDel = item.IsDeleted || item.IsDelete || item.Is_Deleted || item.Deleted || item.IsCancel || item.IsCancelled;
      const isDeleted = isDel === true || isDel === 1 || String(isDel).toLowerCase() === 'true' || String(isDel) === '1';
                        
      const isActiveProp = item.IsActive !== undefined ? item.IsActive : (item.Active !== undefined ? item.Active : (item.Is_Active !== undefined ? item.Is_Active : undefined));
      const isActive = isActiveProp !== undefined 
          ? (isActiveProp === true || isActiveProp === 1 || String(isActiveProp).toLowerCase() === 'true' || String(isActiveProp).toLowerCase() === 'y') 
          : true;
          
      const isStatusZero = String(item.Status) === '0' || String(item.StatusId) === '0' || String(item.Status_Id) === '0' || String(item.Status) === '-1' || String(item.StatusId) === '-1' || String(item.Status_Id) === '-1';
      const isNotDeleted = statusStr !== 'deleted' && statusStr !== 'inactive' && statusStr !== 'canceled' && statusStr !== 'cancelled' && statusStr !== 'removed' && statusStr !== '-1' && !isDeleted && isActive && !isStatusZero;
      
      return (type === 'N' || typeName === 'notice') && isNotDeleted;
    });

    // Enforce class/section targeting locally in case the backend ignores the query params
    if (classId && classId !== '0') {
      noticeRows = noticeRows.filter((item: any) => {
        const itemClassId = (item.ClassId || item.ClassID || '').toString();
        if (!itemClassId || itemClassId === '0') return true;
        return itemClassId === classId;
      });
    }

    if (sectionId && sectionId !== '0') {
      noticeRows = noticeRows.filter((item: any) => {
        const itemSectionId = (item.SectionId || item.SectionID || '').toString();
        if (!itemSectionId || itemSectionId === '0') return true;
        if (itemSectionId.includes(',')) {
          return itemSectionId.split(',').map((s: string) => s.trim()).includes(sectionId);
        }
        return itemSectionId === sectionId;
      });
    }

    const noticeMap = new Map<string, NoticeRecord>();
    noticeRows.forEach((item: any, idx: number) => {
      const noticeId = (item.HomeworkTaskID || item.TaskID || `notice-${idx}`).toString();
      const fileUrl = (item.AttachementUrl || item.AttachmentUrl || item.AttachmentPath || item.UploadPath || item.FilePath || '').trim();
      const parsed = parseAttachments(fileUrl, item.AttachmentName);

      if (noticeMap.has(noticeId)) {
        const existing = noticeMap.get(noticeId)!;
        existing.Attachments = [...(existing.Attachments || []), ...parsed];
      } else {
        noticeMap.set(noticeId, {
          ...item,
          NoticeID: noticeId,
          Title: item.Title || item.TaskTitle || 'School Notice',
          Description: item.Details || item.Description || item.TaskDescription || item.Remarks || '',
          Date: item.CreatedDate || item.Date || item.GivenDate || '',
          DueDate: item.DueDate || '',
          CreatedBy: item.CreatedBy || item.TeacherName || 'Administration',
          ClassName: item.ClassName || '',
          SectionName: item.SectionName || '',
          Attachments: parsed,
          AttachmentUrl: parsed.length > 0 ? parsed[0].url : '',
          AttachementUrl: parsed.length > 0 ? parsed[0].url : '',
          AttachmentName: parsed.length > 0 ? parsed[0].name : '',
        });
      }
    });
    return Array.from(noticeMap.values());
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── TIMETABLE ──────────────────────────────────────────────────────────────

export interface StudentTimetablePeriod {
  period: string;
  PeriodID?: string | number;
  subject: string;
  teacher: string;
  time: string;
  room?: string;
}

export interface StudentTimetableDay {
  dayName: string;
  periods: StudentTimetablePeriod[];
}

export type TimetablePeriodRecord = StudentTimetablePeriod;

function formatToDDMMYY(d: Date): string {
  const dd = d.getDate().toString().padStart(2, '0');
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  const yy = d.getFullYear().toString().slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function parseDayOfWeekFromRow(r: any, fallbackDay: string): string {
  const rawDay = (r.DayName || r.Day || r.day || r.dayName || '').toString().trim();
  if (rawDay) return rawDay;

  // Try parsing r.Date if available (e.g., "08-05-2015" or "08/05/2015" or "2015-05-08")
  if (r.Date) {
    try {
      const dateStr = String(r.Date).trim();
      const dmy = dateStr.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
      if (dmy) {
        const day = parseInt(dmy[1], 10);
        const month = parseInt(dmy[2], 10) - 1;
        const year = parseInt(dmy[3].length === 2 ? '20' + dmy[3] : dmy[3], 10);
        const parsed = new Date(year, month, day);
        if (!isNaN(parsed.getTime())) {
          const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          return daysOfWeek[parsed.getDay()];
        }
      }
      const parsed = new Date(dateStr);
      if (!isNaN(parsed.getTime())) {
        const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return daysOfWeek[parsed.getDay()];
      }
    } catch (_) {}
  }

  return fallbackDay;
}

function mapPeriodFromRow(r: any, idx: number): StudentTimetablePeriod {
  let subject = (r.SubjectName || r.Subject || r.subject || '').trim();
  let teacher = (r.TeacherName || r.Teacher || r.teacher || '').trim();
  const facultyInfo = (r.FacultyInfo || r.facultyInfo || '').trim();

  // Legacy WCF returns "Subject By Teacher" in FacultyInfo (e.g. "Telugu By prakash")
  if (!subject && facultyInfo) {
    if (facultyInfo.includes(' By ')) {
      const parts = facultyInfo.split(' By ');
      subject = parts[0].trim();
      teacher = teacher || parts.slice(1).join(' By ').trim();
    } else if (facultyInfo.includes(' by ')) {
      const parts = facultyInfo.split(' by ');
      subject = parts[0].trim();
      teacher = teacher || parts.slice(1).join(' by ').trim();
    } else {
      subject = facultyInfo;
    }
  }

  if (!teacher && facultyInfo && subject !== facultyInfo) {
    teacher = facultyInfo;
  }

  return {
    period: (r.PeriodID || r.PeriodNumber || r.Period || idx + 1).toString(),
    PeriodID: r.PeriodID || idx + 1,
    subject: subject || 'Class Subject',
    teacher: teacher,
    time: r.FromTime && r.ToTime ? `${r.FromTime} - ${r.ToTime}` : (r.Time || ''),
    room: r.RoomName || r.Room || '',
  };
}

/**
 * Fetches the weekly class timetable, querying Mon–Sat in parallel if only one day is returned initially.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadTimeTable/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent & Teacher/Staff/Admin
 * - **Params:** `partnerId: string` (required), `classId: string` (required), `sectionId: string` (required), `academicYearId?: string`, `dateStr?: string`
 * - **Success Response:** `Promise<TimetableEntry[]>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; parallel weekday queries use `Promise.allSettled`
 * - **Used In:** `TimetableScreen.tsx`
 *
 * @example
 * const entries = await fetchStudentTimetable('P1', '10', '2', '2025');
 */
export async function fetchStudentTimetable(
  partnerId: string,
  classId: string,
  sectionId: string,
  academicYearId?: string,
  dateFormatted?: string
): Promise<StudentTimetableDay[]> {
  try {
    const pId = partnerId;
    const cId = classId;
    const sId = sectionId;
    const aId = academicYearId || '0';

    const DAYS_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    // Calculate dates for Mon-Sat of the current academic week
    const refDate = new Date();
    const currentDayOfWeek = refDate.getDay(); // 0 is Sunday
    const distanceToMonday = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;
    const mondayDate = new Date(refDate);
    mondayDate.setDate(refDate.getDate() + distanceToMonday);

    const weekDates: Record<string, string> = {};
    DAYS_ORDER.forEach((dayName, idx) => {
      const d = new Date(mondayDate);
      d.setDate(mondayDate.getDate() + idx);
      weekDates[dayName] = formatToDDMMYY(d);
    });

    const primaryDate = dateFormatted || formatToDDMMYY(refDate);
    const primaryDayIndex = currentDayOfWeek >= 1 && currentDayOfWeek <= 6 ? currentDayOfWeek - 1 : 0;
    const primaryDayName = DAYS_ORDER[primaryDayIndex];

    const initialResponse = await apiClient.get('/campusservice/campusservice.svc/LoadTimeTable/', {
      params: {
        ClassId: cId,
        SectionId: sId,
        PartnerID: pId,
        acdemicId: aId,
        date: primaryDate,
      },
    });

    const initData = parseWcfResponse(initialResponse.data);
    const initTable = initData?.Table || initData?.Table1 || (Array.isArray(initData) ? initData : []);
    const initRows = Array.isArray(initTable) ? initTable : [];

    const dayMap: Record<string, StudentTimetablePeriod[]> = {
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: [],
      Saturday: [],
    };

    // Check if the response contains rows explicitly across multiple days
    const detectedDays = new Set<string>();
    initRows.forEach((r: any) => {
      const parsedDay = parseDayOfWeekFromRow(r, primaryDayName);
      if (parsedDay) detectedDays.add(parsedDay.toLowerCase());
    });

    if (detectedDays.size > 1) {
      // Backend returned full week schedule in one call
      initRows.forEach((r: any, idx: number) => {
        const day = parseDayOfWeekFromRow(r, primaryDayName);
        const periodObj = mapPeriodFromRow(r, idx);
        const match = DAYS_ORDER.find((d) => d.toLowerCase() === day.toLowerCase());
        if (match) {
          dayMap[match].push(periodObj);
        }
      });
    } else {
      // Backend returns single-day schedule for the requested date
      initRows.forEach((r: any, idx: number) => {
        const periodObj = mapPeriodFromRow(r, idx);
        dayMap[primaryDayName].push(periodObj);
      });

      // Fetch remaining days of the current week in parallel
      const remainingDays = DAYS_ORDER.filter((d) => d !== primaryDayName);
      await Promise.allSettled(
        remainingDays.map(async (dayName) => {
          const dateForDay = weekDates[dayName];
          if (!dateForDay) return;
          try {
            const res = await apiClient.get('/campusservice/campusservice.svc/LoadTimeTable/', {
              params: {
                ClassId: cId,
                SectionId: sId,
                PartnerID: pId,
                acdemicId: aId,
                date: dateForDay,
              },
            });
            const dData = parseWcfResponse(res.data);
            const dTable = dData?.Table || dData?.Table1 || (Array.isArray(dData) ? dData : []);
            const dRows = Array.isArray(dTable) ? dTable : [];
            dayMap[dayName] = dRows.map((r: any, idx: number) => mapPeriodFromRow(r, idx));
          } catch (_) {
            // If an individual day fails, keep empty array
          }
        })
      );
    }

    return DAYS_ORDER.map((dayName) => ({
      dayName,
      periods: dayMap[dayName] || [],
    }));
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── EVENTS ─────────────────────────────────────────────────────────────────

export interface EventRecord {
  EventId?: string | number;
  EventID?: string | number;
  EventTitle?: string;
  EventName?: string;
  Eventdesc?: string;
  Description?: string;
  FromDate?: string;
  ToDate?: string;
  EventDate?: string;
  EventType?: string;
  Manager?: string;
  EventManagerName?: string;
  EventManagerNumber?: string;
  EventStatus?: string;
  Images?: string[];
  PhotoPath?: string;
  AttachmentUrl?: string;
  ParsedAttachments?: ParsedAttachment[];
}

export type SchoolEventItem = EventRecord;

/**
 * Fetches school events and gallery photos grouped by event ID.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadEvents/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `partnerId: string` (required), `academicYearId?: string`
 * - **Success Response:** `Promise<EventRecord[]>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in UI
 * - **Used In:** `StudentEventsScreen.tsx`, `notificationService.ts`
 *
 * @example
 * const events = await fetchSchoolEvents('P1', '2025');
 */
export async function fetchSchoolEvents(
  partnerId: string,
  academicYearId?: string
): Promise<EventRecord[]> {
  try {
    let acYear = academicYearId && academicYearId !== '0' ? academicYearId : '';
    if (!acYear && partnerId) {
      try {
        const acObj = await fetchAcademicYear(partnerId);
        if (acObj?.AcademicYearID) {
          acYear = acObj.AcademicYearID.toString();
        }
      } catch (_) {}
    }

    const response = await apiClient.get('/campusservice/campusservice.svc/LoadEvents/', {
      params: {
        PartnerID: partnerId,
        acyrid: acYear || '0',
      },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];

    // Group photos by EventId (matching native Alphores / UniCampus Events.java)
    const eventMap = new Map<string, EventRecord>();
    for (const item of list) {
      const id = (item.EventId || item.EventID || '').toString();
      if (!id) continue;
      if (!eventMap.has(id)) {
        const photo = item.PhotoPath || item.AttachmentUrl || '';
        eventMap.set(id, {
          EventId: id,
          EventID: id,
          EventTitle: item.EventTitle || item.EventName || item.Title || 'School Event',
          EventName: item.EventTitle || item.EventName || item.Title || 'School Event',
          Eventdesc: item.Eventdesc || item.Description || '',
          Description: item.Eventdesc || item.Description || '',
          EventManagerName: (item.EventManagerName || item.Manager || '').trim(),
          EventManagerNumber: (item.EventManagerNumber || '').trim(),
          EventStatus: item.EventStatus || 'Active',
          PhotoPath: photo,
          AttachmentUrl: photo,
          Images: photo ? [photo] : [],
        });
      } else {
        const existing = eventMap.get(id)!;
        const photo = item.PhotoPath || item.AttachmentUrl || '';
        if (photo && !existing.Images?.includes(photo)) {
          existing.Images?.push(photo);
        }
      }
    }

    const finalEvents = Array.from(eventMap.values()).map(evt => {
      const attachmentsString = (evt.Images || []).join(',');
      evt.ParsedAttachments = parseAttachments(attachmentsString);
      return evt;
    });

    return finalEvents;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── PARTNER / ADMIN ANALYTICS ──────────────────────────────────────────────

export interface PartnerAnalyticsData {
  branchName?: string;
  totalStudents?: string | number;
  absentStudents?: string | number;
  studentPresentPercent?: string | number;
  totalStaff?: string | number;
  presentStaff?: string | number;
  staffPresentPercent?: string | number;
  feeDues?: string | number;
  feePayments?: string | number;
  expenses?: string | number;
  accountBalance?: string | number;
  smsBalance?: string | number;
  enquiries?: string | number;
  newAdmissions?: string | number;
}

/**
 * Fetches school/partner-level analytics (student/staff attendance, fees, expenses, enquiries).
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetAnalyticsForIndividualPartner/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string` (required), `academicYearId: string` (required)
 * - **Success Response:** `Promise<PartnerAnalyticsData | null>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in `AnalyticsScreen.tsx`
 * - **Used In:** `AnalyticsScreen.tsx`
 *
 * @example
 * const analytics = await fetchPartnerAnalytics('P1', '2025');
 */
export async function fetchPartnerAnalytics(
  partnerId: string,
  academicYearId: string
): Promise<PartnerAnalyticsData | null> {
  try {
    const response = await apiClient.get(
      '/campusservice/campusservice.svc/GetAnalyticsForIndividualPartner/',
      {
        params: {
          PartnerID: partnerId,
          AcademicYearId: academicYearId,
        },
      }
    );

    const data = parseWcfResponse(response.data);
    const table = data?.Table || data?.Table1 || (Array.isArray(data) ? data : []);
    const row =
      Array.isArray(table) && table.length > 0
        ? table[0]
        : typeof data === 'object'
        ? data
        : null;

    if (row) {
      return {
        branchName: row['Branch Name'] || row.BranchName,
        totalStudents: row['Total Students'] || row.t_students || 0,
        absentStudents: row['Absent Students'] || row.t_abstudents || 0,
        studentPresentPercent: row['Student Attendance %'] || row.std_pres_pers || 0,
        totalStaff: row['Total Staff'] || row.t_staff || 0,
        presentStaff: row['Present Staff'] || row.pres_staff || 0,
        staffPresentPercent: row['Staff Attendance %'] || row.staf_pres_pers || 0,
        feeDues: row['Fee Dues'] || row.fee_dues || 0,
        feePayments: row['Fee Payments'] || row.fee_pay || 0,
        expenses: row['Expenses'] || row.expenses || 0,
        accountBalance: row['Account Balance'] || row.acc_bal || 0,
        smsBalance: row['SMS Balance'] || row.sms_bal || 0,
        enquiries: row['Enquiries'] || row.enquiries || 0,
        newAdmissions: row['New Admissions'] || row.new_admin || 0,
      };
    }
    return null;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// === PAYMENT GATEWAY APIs ===
export interface PGRules {
  pgmID?: string;
  pgTypes?: string;
}

/**
 * Fetches payment gateway business rules (`pgmid` and `pgtypes`) for a partner.
 *
 * - **Method & Endpoint:**
 *   - Primary: `GET /campusservice/campusservice.svc/GetIECONBusinessRules/`
 *   - Fallback: `GET https://mservice.unicampus.in/MobileCampusService.svc/GetIECONBusinessRules/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Student/Parent
 * - **Params:** `partnerId: string` (required)
 * - **Success Response:** `Promise<PGRules>` (`{ pgmID: string, pgTypes: string }`)
 * - **Errors:** Swallows errors and returns `{ pgmID: '', pgTypes: '' }`
 * - **Used In:** `StudentFeesScreen.tsx`
 *
 * @example
 * const rules = await fetchBusinessRules('P1');
 */
export async function fetchBusinessRules(partnerId: string): Promise<PGRules> {
  try {
    let data: any = null;
    try {
      const response = await apiClient.get('/campusservice/campusservice.svc/GetIECONBusinessRules/', {
        params: { PartnerID: partnerId },
      });
      data = parseWcfResponse(response.data);
    } catch {
      try {
        const response = await apiClient.get('/MobileCampusService.svc/GetIECONBusinessRules/', {
          baseURL: 'https://mservice.unicampus.in',
          params: { PartnerID: partnerId },
        });
        data = parseWcfResponse(response.data);
      } catch {}
    }

    const rules: PGRules = {};
    if (data && typeof data === 'object') {
      for (const key in data) {
        const jArr = data[key];
        if (Array.isArray(jArr)) {
          for (const jj of jArr) {
            const bName = (jj.BusinessRulename || '').toLowerCase();
            if (bName === 'pgmid' || bName.includes('pgmid')) {
              rules.pgmID = jj.ValueFrom;
            } else if (bName === 'pgtypes' || bName === 'pgtype' || bName.includes('pgtype')) {
              rules.pgTypes = jj.ValueFrom;
            }
          }
        }
      }
    }
    return rules;
  } catch (error) {
    console.error('Failed to fetch business rules:', error);
    return {};
  }
}

export interface InitiatePaymentRequest {
  amount: string;
  feeHeadIdDueIdPayingAmount: string; // e.g. "HeadID-FeeDueID-Amount-0-0-0#"
  studentId: string;
  partnerId: string;
  academicYearId: string;
  mobile: string;
  email: string;
  studentName: string;
  admissionNo: string;
  pgmId: string;
  pgTypes?: string;
}

export interface GatewayInitiateResponse {
  PaymentId: string;
  generatedReceiptNo: string;
  pgTransactionID: string;
  pgrequestid: string;
  PaymentTransactionID: string;
  MerchantID: string;
  paytmChecksum: string;
  channelId?: string;
  website?: string;
  industryTypeId?: string;
  mercunqref?: string;
  txnAmount?: number | string;
  callbackurl: string;
  accessToken?: string;
  pgtype: string;
  raw: any;
}

/**
 * Initiates an online fee payment transaction with the CloudPGPayService gateway.
 *
 * - **Method & Endpoint:**
 *   - Paytm: `GET https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsByPG/`
 *   - Generic (Easebuzz / 1Pay): `GET https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsbyGenericPGMID/` (falls back to `SaveGatewayFeePaymentDetailsByPG/`)
 * - **Auth & Roles:** SHA-256 Base64 `signature` query param (no Bearer header); Student/Parent
 * - **Params:** `req: InitiatePaymentRequest` (required)
 * - **Success Response:** `Promise<GatewayInitiateResponse>` (`PaymentId`, `generatedReceiptNo`, `pgTransactionID`, `MerchantID`, `paytmChecksum`, `callbackurl`, etc.)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in `StudentFeesScreen.tsx`
 * - **Used In:** `StudentFeesScreen.tsx`
 *
 * @example
 * const tx = await initiateGatewayPayment(paymentRequest);
 */
export async function initiateGatewayPayment(req: InitiatePaymentRequest): Promise<GatewayInitiateResponse> {
  try {
    const isPaytm = (req.pgTypes || '').toUpperCase() === 'PAYTM';
    const d = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dateFormatted = `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;

    let queryParams: Record<string, string> = {};

    if (isPaytm) {
      // Keys in exact Java HashMap iteration order for Paytm
      const paytmKeysInOrder = [
        'Status',
        'AccNo',
        'AcademicYearID',
        'DateOfPayment',
        'ModeOfPayment',
        'Amount',
        'PaidBy',
        'AdminUserId',
        'mobile',
        'PartnerID',
        'Acpostingflag',
        'Haespostingflag',
        'Studentid',
        'bankcharges',
        'pgtype',
        'Remarks',
        'admissionno',
        'Feeheadidueidpayingamount',
        'email',
      ];

      const valMap: Record<string, string> = {
        Status: 'pending',
        AccNo: '',
        AcademicYearID: req.academicYearId || '0',
        DateOfPayment: dateFormatted,
        ModeOfPayment: 'Online Payment',
        Amount: req.amount,
        PaidBy: 'Parent',
        AdminUserId: req.studentId,
        mobile: req.mobile || '9999999999',
        PartnerID: req.partnerId,
        Acpostingflag: 'True',
        Haespostingflag: 'True',
        Studentid: req.studentId,
        bankcharges: '',
        pgtype: 'Paytm',
        Remarks: 'Payment',
        admissionno: req.admissionNo,
        Feeheadidueidpayingamount: req.feeHeadIdDueIdPayingAmount,
        email: req.email || 'abc@gmail.com',
      };

      let signatureStr = '';
      for (const k of paytmKeysInOrder) {
        signatureStr += (valMap[k] || '') + '|';
      }

      const hashBytes = CryptoJS.SHA256(signatureStr);
      const signatureBase64 = CryptoJS.enc.Base64.stringify(hashBytes).trim();

      queryParams = { ...valMap, signature: signatureBase64 };

      const response = await apiClient.get(
        'https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsByPG/',
        { params: queryParams }
      );

      return parseGatewayTable1(response.data, req.pgTypes || 'PAYTM');
    } else {
      // Keys in exact Java HashMap iteration order for Generic / Easebuzz / 1Pay
      const genericKeysInOrder = [
        'Status',
        'AccNo',
        'AcademicYearID',
        'DateOfPayment',
        'ModeOfPayment',
        'Amount',
        'PaidBy',
        'AdminUserId',
        'mobile',
        'PartnerID',
        'pgmid',
        'Acpostingflag',
        'Haespostingflag',
        'Studentid',
        'bankcharges',
        'Remarks',
        'admissionno',
        'Feeheadidueidpayingamount',
        'name',
        'email',
      ];

      const valMap: Record<string, string> = {
        Status: 'pending',
        AccNo: '',
        AcademicYearID: req.academicYearId || '0',
        DateOfPayment: dateFormatted,
        ModeOfPayment: 'Online Payment',
        Amount: req.amount,
        PaidBy: 'Parent',
        AdminUserId: req.studentId,
        mobile: req.mobile || '9999999999',
        PartnerID: req.partnerId,
        pgmid: req.pgmId || '',
        Acpostingflag: 'True',
        Haespostingflag: 'True',
        Studentid: req.studentId,
        bankcharges: '',
        Remarks: 'Payment',
        admissionno: req.admissionNo,
        Feeheadidueidpayingamount: req.feeHeadIdDueIdPayingAmount,
        name: req.studentName || 'Student',
        email: req.email || 'abc@gmail.com',
      };

      let signatureStr = '';
      for (const k of genericKeysInOrder) {
        signatureStr += (valMap[k] || '') + '|';
      }

      const hashBytes = CryptoJS.SHA256(signatureStr);
      const signatureBase64 = CryptoJS.enc.Base64.stringify(hashBytes).trim();

      queryParams = { ...valMap, signature: signatureBase64 };

      try {
        const response = await apiClient.get(
          'https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsbyGenericPGMID/',
          { params: queryParams }
        );
        
        return parseGatewayTable1(response.data, req.pgTypes || 'EASEBUZZ');
      } catch (err: any) {
        console.warn('[PAYMENT] Generic gateway error, attempting PG fallback:', err?.response?.data || err.message);

        // Fallback to SaveGatewayFeePaymentDetailsByPG (Paytm / Standard PG)
        try {
          const paytmKeysInOrder = [
            'Status', 'AccNo', 'AcademicYearID', 'DateOfPayment', 'ModeOfPayment',
            'Amount', 'PaidBy', 'AdminUserId', 'mobile', 'PartnerID',
            'Acpostingflag', 'Haespostingflag', 'Studentid', 'bankcharges',
            'pgtype', 'Remarks', 'admissionno', 'Feeheadidueidpayingamount', 'email'
          ];
          const fallbackValMap: Record<string, string> = { ...valMap, pgtype: req.pgTypes || 'Paytm' };
          let fbSignatureStr = '';
          for (const k of paytmKeysInOrder) {
            fbSignatureStr += (fallbackValMap[k] || '') + '|';
          }
          const fbHashBytes = CryptoJS.SHA256(fbSignatureStr);
          const fbSignatureBase64 = CryptoJS.enc.Base64.stringify(fbHashBytes).trim();
          const fallbackParams = { ...fallbackValMap, signature: fbSignatureBase64 };

          const fallbackResp = await apiClient.get(
            'https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsByPG/',
            { params: fallbackParams }
          );

          return parseGatewayTable1(fallbackResp.data, req.pgTypes || 'PAYTM');
        } catch (fallbackErr: any) {
          const fbDataStr = typeof fallbackErr?.response?.data === 'string'
            ? fallbackErr.response.data
            : JSON.stringify(fallbackErr?.response?.data || fallbackErr?.message || '');

          if (
            fbDataStr.includes('Merchant Details Not Available') ||
            fbDataStr.includes('Cannot find table 0.') ||
            fbDataStr.includes('No Fineposting business rule')
          ) {
            throw new Error('Backend Configuration Error: The institution has no payment gateway configured (Merchant Details Not Available).');
          }
          throw new Error(parseApiError(fallbackErr) || 'Merchant Details Not Available');
        }
      }
    }
  } catch (error: any) {
    throw new Error(error.message || parseApiError(error));
  }
}

function parseGatewayTable1(rawResponse: any, defaultPgType: string): GatewayInitiateResponse {
  if (typeof rawResponse === 'string' && rawResponse.includes('Merchant Details Not Available')) {
    throw new Error('Backend Configuration Error: The institution has no payment gateway configured (Merchant Details Not Available).');
  }

  const parsed = parseWcfResponse(rawResponse);
  if (typeof parsed === 'string' && (parsed.includes('Alert') || parsed.includes('Error') || parsed.includes('Problem'))) {
    throw new Error(parsed.replace(/["\\]/g, ''));
  }

  const table = parsed?.Table1 || parsed?.Table || (Array.isArray(parsed) ? parsed : []);
  if (!Array.isArray(table) || table.length === 0) {
    if (typeof parsed === 'string' && parsed.includes('Merchant Details Not Available')) {
      throw new Error('Backend Configuration Error: The institution has no payment gateway configured (Merchant Details Not Available).');
    }
    throw new Error(typeof parsed === 'string' ? parsed : 'Payment Gateway did not return transaction details.');
  }

  const row = table[0];
  let accessToken = '';
  if (row.txtToken) {
    if (typeof row.txtToken === 'object' && row.txtToken.data) {
      accessToken = row.txtToken.data;
    } else if (typeof row.txtToken === 'string') {
      try {
        const tObj = JSON.parse(row.txtToken);
        accessToken = tObj.data || row.txtToken;
      } catch (_) {
        accessToken = row.txtToken;
      }
    }
  }
  if (!accessToken && row.access_token) {
    accessToken = row.access_token;
  }
  if (!accessToken && row.paytmChecksum && (defaultPgType === 'EASEBUZZ' || row.pgtype === 'EASEBUZZ')) {
    accessToken = row.paytmChecksum;
  }

  return {
    PaymentId: row.PaymentId || '',
    generatedReceiptNo: row.generatedReceiptNo || '',
    pgTransactionID: row.pgTransactionID || '',
    pgrequestid: row.pgrequestid || '',
    PaymentTransactionID: row.PaymentTransactionID || '',
    MerchantID: row.MerchantID || '',
    paytmChecksum: row.paytmChecksum || '',
    channelId: row.channelId || '',
    website: row.website || '',
    industryTypeId: row.industryTypeId || '',
    mercunqref: row.mercunqref || '',
    txnAmount: row.txnAmount || '',
    callbackurl: (row.callbackurl || '').replace(/\\/g, ''),
    accessToken,
    pgtype: row.pgtype || defaultPgType,
    raw: row,
  };
}

