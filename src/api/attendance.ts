import { useAuthStore } from '../state/authStore';
import {
  fetchTeacherClasses,
  fetchTeacherSections,
  fetchTeacherStudents,
  fetchAbsentStudentIds,
  submitTeacherAttendance,
} from './teacherPortal';
import type {
  Class,
  Section,
  AttendanceStudent,
  SubmitAttendancePayload,
  AttendanceSubmitResponse,
} from '../models/attendance';

/**
 * Returns the list of classes available to the signed-in teacher for attendance marking.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadClasses/` (via `fetchTeacherClasses`)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** None (reads `user.partner_id || user.school_id` and `user.teaching_class_ids` from `useAuthStore`)
 * - **Success Response:** `Promise<Class[]>` (`Array<{ class_id, class_name }>`)
 * - **Errors:** Returns `[]` if `partnerId` is missing; propagates `fetchTeacherClasses` errors
 * - **Used In:** `AttendanceHomeScreen.tsx`
 *
 * @example
 * const classes = await getClasses();
 */
export async function getClasses(): Promise<Class[]> {
  const user = useAuthStore.getState().user;
  const partnerId = user?.partner_id || user?.school_id || '';
  if (!partnerId) return [];

  const rawClasses = await fetchTeacherClasses(partnerId);

  // If teacher has assigned teaching classes, optionally prioritize/filter them
  const teachingClassIds = (user?.teaching_class_ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let filtered = rawClasses;
  if (teachingClassIds.length > 0) {
    const teachingSet = new Set(teachingClassIds);
    const matched = rawClasses.filter((c) => teachingSet.has(c.ClassId));
    if (matched.length > 0) {
      filtered = matched;
    }
  }

  return filtered.map((c) => ({
    class_id: c.ClassId,
    class_name: c.ClassName,
  }));
}

/**
 * Returns sections for a given class and the signed-in teacher's school/academic year.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetSectionsbyAcademicYear/` (via `fetchTeacherSections`)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `classId: string` (required)
 * - **Success Response:** `Promise<Section[]>` (`Array<{ section_id, section_name, class_id }>`)
 * - **Errors:** Propagates `fetchTeacherSections` errors
 * - **Used In:** `AttendanceHomeScreen.tsx`
 *
 * @example
 * const sections = await getSections('10');
 */
export async function getSections(classId: string): Promise<Section[]> {
  const user = useAuthStore.getState().user;
  const partnerId = user?.partner_id || user?.school_id || '';
  const academicYearId = user?.academic_year_id || '0';

  const rawSections = await fetchTeacherSections(classId, partnerId, academicYearId);

  return rawSections.map((s) => ({
    section_id: s.SectionId,
    section_name: s.SectionName,
    class_id: classId,
  }));
}

/**
 * Fetches students in a class/section along with their attendance status for a given date.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetStudentByClass/` & `GET /campusservice/campusservice.svc/GetMarkAbsentStudents/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `classId: string` (required), `sectionId: string` (required), `date: string` (`YYYY-MM-DD` or `DD/MM/YYYY`, required)
 * - **Success Response:** `Promise<AttendanceStudent[]>` (`Array<{ student_id, student_name, roll_number, photo_url, status }>`)
 * - **Errors:** `fetchAbsentStudentIds` swallows errors and returns `[]` (marking all students `'present'`); `fetchTeacherStudents` propagates errors
 * - **Used In:** `AttendanceHomeScreen.tsx`
 *
 * @example
 * const roster = await getStudentsForAttendance('10', '2', '2026-12-10');
 */
export async function getStudentsForAttendance(
  classId: string,
  sectionId: string,
  date: string
): Promise<AttendanceStudent[]> {
  const user = useAuthStore.getState().user;
  const partnerId = user?.partner_id || user?.school_id || '';
  const academicYearId = user?.academic_year_id || '0';

  // Format date to DD/MM/YYYY if YYYY-MM-DD was provided
  let formattedDate = date;
  if (date && date.includes('-')) {
    const parts = date.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      formattedDate = `${Number(parts[2])}/${Number(parts[1])}/${parts[0]}`;
    }
  }

  const [studentsList, absentIds] = await Promise.all([
    fetchTeacherStudents(classId, sectionId, partnerId, academicYearId),
    fetchAbsentStudentIds(classId, sectionId, formattedDate, partnerId, academicYearId),
  ]);

  const absentSet = new Set(absentIds.map((id) => id.trim().toLowerCase()));

  return studentsList.map((st) => {
    const sId = (st.UserID || '').trim();
    const isAbsent = absentSet.has(sId.toLowerCase());
    return {
      student_id: sId,
      student_name: st.StudentName || 'Student',
      roll_number: st.RollNo || 'N/A',
      photo_url: st.PhotoPath,
      status: isAbsent ? 'absent' : 'present',
    };
  });
}

/**
 * Submits marked student attendance (absent student IDs) for a date.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/MarkAllAbsentAttendance/` (via `submitTeacherAttendance`)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `payload: SubmitAttendancePayload` (required: `date`, `records`)
 * - **Success Response:** `Promise<AttendanceSubmitResponse>` (`{ success: boolean, message: string }`)
 * - **Errors:** Propagates `submitTeacherAttendance` errors
 * - **Used In:** `AttendanceReviewScreen.tsx`
 *
 * @example
 * const res = await submitAttendance({ class_id: '10', section_id: '2', date: '2026-12-10', records });
 */
export async function submitAttendance(
  payload: SubmitAttendancePayload
): Promise<AttendanceSubmitResponse> {
  const user = useAuthStore.getState().user;
  const partnerId = user?.partner_id || user?.school_id || '';
  const academicYearId = user?.academic_year_id || '0';

  // Format date to DD/MM/YYYY if YYYY-MM-DD
  let formattedDate = payload.date;
  if (formattedDate && formattedDate.includes('-')) {
    const parts = formattedDate.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      formattedDate = `${Number(parts[2])}/${Number(parts[1])}/${parts[0]}`;
    }
  }

  const absentUserIds = payload.records
    .filter((r) => r.status === 'absent')
    .map((r) => r.student_id);

  const success = await submitTeacherAttendance(
    partnerId,
    academicYearId,
    formattedDate,
    absentUserIds
  );

  return {
    success,
    message: success ? 'Attendance submitted successfully' : 'Failed to submit attendance',
  };
}
