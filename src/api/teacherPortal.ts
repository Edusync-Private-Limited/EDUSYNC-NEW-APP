import apiClient, { parseWcfResponse, parseApiError } from './client';
import { type ParsedAttachment, parseAttachments } from '../utils/attachmentUtils';

// Helper to parse double-serialized JSON from UniCampus WCF services
function parseWcfResponseTeacher(data: any): any {
  if (typeof data === 'string') {
    try {
      let clean = data.replace(/\u00a0/g, '');
      return JSON.parse(clean);
    } catch {
      try {
        let unescaped = data.replace(/\\"/g, '"').replace(/\\r\\n/g, '\n');
        return JSON.parse(unescaped);
      } catch {
        return data;
      }
    }
  }
  return data;
}

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface TeacherClass {
  ClassId: string;
  ClassName: string;
  IsCCE?: string;
}

export interface TeacherSection {
  SectionId: string;
  SectionName: string;
}

export interface TeacherStudent {
  UserID: string;
  StudentName: string;
  RollNo: string;
  AdmissionNo?: string;
  EnrollNo?: string;
  PhotoPath?: string;
}

export interface TeacherHomework {
  HomeWorkTaskID: string;
  HomeworkTaskID?: string;
  SubjectName: string;
  ClassName?: string;
  SectionName?: string;
  ClassId?: string;
  SectionId?: string;
  SubjectId?: string;
  Type?: string;
  Title: string;
  Details: string;
  DueDate: string;
  GivenDate?: string;
  CreatedDate?: string;
  TeacherName?: string;
  AttachmentUrl?: string;
  AttachmentName?: string;
  Attachments?: ParsedAttachment[];
}

export interface FacultySubject {
  SubjectID: string;
  SubjectName: string;
  ClassID?: string;
}

export interface StaffLeaveType {
  LeaveTypeID: string;
  LeaveTypeName?: string;
  Balance?: string;
  EmployeeLeaveTypeID?: string;
  LeaveType?: string;
  LeaveBalance?: string;
}

export interface StaffLeaveRecord {
  LeaveID: string;
  LeaveType: string;
  FromDate: string;
  ToDate: string;
  Days: number;
  Reason: string;
  Status: 'Approved' | 'Pending' | 'Rejected';
  Remarks?: string;
  AppliedDate?: string;
}

export interface TeacherExam {
  ExamId: string;
  ExamName: string;
  StartDate?: string;
  EndDate?: string;
}

export interface ExamSubject {
  SubjectId: string;
  SubjectName: string;
  MaxMarks?: string;
  PassMarks?: string;
}

export interface StudentExamMarkRow {
  UserID: string;
  StudentName: string;
  RollNo: string;
  Marks: string;
  MaxMarks?: string;
  Grade?: string;
  Remarks?: string;
}

// ─── Classes & Sections ─────────────────────────────────────────────────────

/**
 * Fetches all classes configured for a school/partner.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadClasses/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string` (required)
 * - **Success Response:** `Promise<TeacherClass[]>` (parsed from `Table1` / `Table`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `attendance.ts`, `NotificationsScreen.tsx`, `ExaminationsScreen.tsx`, `StudentListScreen.tsx`, `TeacherHomeworkScreen.tsx`
 *
 * @example
 * const classes = await fetchTeacherClasses('P1');
 */
export async function fetchTeacherClasses(partnerId: string): Promise<TeacherClass[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/LoadClasses/', {
      params: { PartnerID: partnerId },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table1 || data?.Table || [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches sections for a class and academic year.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetSectionsbyAcademicYear/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `classId: string` (required), `partnerId: string` (required), `academicYearId?: string`
 * - **Success Response:** `Promise<TeacherSection[]>` (parsed from `Table1` / `Table`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `attendance.ts`, `NotificationsScreen.tsx`, `ExaminationsScreen.tsx`, `StudentListScreen.tsx`, `TeacherHomeworkScreen.tsx`
 *
 * @example
 * const sections = await fetchTeacherSections('10', 'P1', '2025');
 */
export async function fetchTeacherSections(
  classId: string,
  partnerId: string,
  academicYearId?: string
): Promise<TeacherSection[]> {
  try {
    const response = await apiClient.get(
      '/campusservice/campusservice.svc/GetSectionsbyAcademicYear/',
      {
        params: {
          ClassId: classId,
          PartnerID: partnerId,
          AcademicYearID: academicYearId || '0',
        },
      }
    );
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table1 || data?.Table || [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches the list of students enrolled in a specific class and section.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetStudentByClass/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `classId: string`, `sectionId: string`, `partnerId: string` (required); `academicYearId?: string`
 * - **Success Response:** `Promise<TeacherStudent[]>` (parsed from `Table1` / `Table`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `attendance.ts`, `MarksUpdateScreen.tsx`, `StudentListScreen.tsx`
 *
 * @example
 * const students = await fetchTeacherStudents('10', '2', 'P1', '2025');
 */
export async function fetchTeacherStudents(
  classId: string,
  sectionId: string,
  partnerId: string,
  academicYearId?: string
): Promise<TeacherStudent[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/GetStudentByClass/', {
      params: {
        ClassId: classId,
        SectionId: sectionId,
        PartnerID: partnerId,
        AcademicYearID: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table1 || data?.Table || [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── Student Attendance (Teacher Marking) ───────────────────────────────────

/**
 * Fetches IDs of students already marked absent for a class, section, and date.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetMarkAbsentStudents/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `classId: string`, `sectionId: string`, `date: string`, `partnerId: string` (required); `academicYearId?: string`
 * - **Success Response:** `Promise<string[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `attendance.ts` (`getStudentsForAttendance`)
 *
 * @example
 * const absentIds = await fetchAbsentStudentIds('10', '2', '10/12/2026', 'P1', '2025');
 */
export async function fetchAbsentStudentIds(
  classId: string,
  sectionId: string,
  date: string,
  partnerId: string,
  academicYearId?: string
): Promise<string[]> {
  try {
    const response = await apiClient.get(
      '/campusservice/campusservice.svc/GetMarkAbsentStudents/',
      {
        params: {
          ClassId: classId,
          SectionId: sectionId,
          Date: date,
          PartnerID: partnerId,
          AcademicYearID: academicYearId || '0',
        },
      }
    );
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table1 || data?.Table || [];
    if (!Array.isArray(list)) return [];
    return list.map((item: any) => item.UserID || item.StudentID || item.UserId).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Submits absent student IDs to mark daily attendance.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/MarkAllAbsentAttendance/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string`, `academicYearId: string`, `date: string`, `absentUserIds: string[]` (all required)
 * - **Success Response:** `Promise<boolean>` (`data?.status === 'true' || response.status === 200`)
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `attendance.ts` (`submitAttendance`)
 *
 * @example
 * const ok = await submitTeacherAttendance('P1', '2025', '10/12/2026', ['U1', 'U2']);
 */
export async function submitTeacherAttendance(
  partnerId: string,
  academicYearId: string,
  date: string,
  absentUserIds: string[]
): Promise<boolean> {
  try {
    const response = await apiClient.get(
      '/campusservice/campusservice.svc/MarkAllAbsentAttendance/',
      {
        params: {
          UserId: absentUserIds.join(','),
          Date: date,
          PartnerID: partnerId,
          AcademicYearID: academicYearId || '0',
        },
      }
    );
    const data = parseWcfResponseTeacher(response.data);
    return data?.status === 'true' || response.status === 200;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── Homework Manager ───────────────────────────────────────────────────────

/**
 * Fetches homework tasks assigned by or visible to a teacher, with grouped attachments.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetHomeWorkDetails/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `userId: string`, `partnerId: string`, `academicYearId: string` (required); `classId?: string`, `sectionId?: string`
 * - **Success Response:** `Promise<TeacherHomeworkItem[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `TeacherHomeworkScreen.tsx`
 *
 * @example
 * const list = await fetchTeacherHomeworkList('T1', 'P1', '2025');
 */
export async function fetchTeacherHomeworkList(
  userId: string,
  partnerId: string,
  academicYearId: string,
  classId?: string,
  sectionId?: string
): Promise<TeacherHomework[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/GetHomeWorkDetails/', {
      params: {
        UserId: userId,
        PartnerId: partnerId,
        AcademicYearId: academicYearId || '0',
        ClassId: classId || '0',
        SectionId: sectionId || '0',
        TaskId: '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const table = data?.Table || data?.Table1 || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];
    
    // Filter out deleted homeworks that the backend might still return
    const activeList = list.filter((item: any) => {
      const statusStr = String(item.StatusName || item.Status || item.StatusId || item.Status_Name || item.Status_Id || '').toLowerCase();
      
      const isDel = item.IsDeleted || item.IsDelete || item.Is_Deleted || item.Deleted || item.IsCancel || item.IsCancelled;
      const isDeleted = isDel === true || isDel === 1 || String(isDel).toLowerCase() === 'true' || String(isDel) === '1';
                        
      const isActiveProp = item.IsActive !== undefined ? item.IsActive : (item.Active !== undefined ? item.Active : (item.Is_Active !== undefined ? item.Is_Active : undefined));
      const isActive = isActiveProp !== undefined 
          ? (isActiveProp === true || isActiveProp === 1 || String(isActiveProp).toLowerCase() === 'true' || String(isActiveProp).toLowerCase() === 'y') 
          : true;
          
      // Some WCF systems use Status = 0 or -1 for deleted/inactive/removed
      const isStatusZero = String(item.Status) === '0' || String(item.StatusId) === '0' || String(item.Status_Id) === '0' || String(item.Status) === '-1' || String(item.StatusId) === '-1' || String(item.Status_Id) === '-1';
      
      return statusStr !== 'deleted' && statusStr !== 'inactive' && statusStr !== 'canceled' && statusStr !== 'cancelled' && statusStr !== 'removed' && statusStr !== '-1' && !isDeleted && isActive && !isStatusZero;
    });

    const hwMap = new Map<string, TeacherHomework>();
    activeList.forEach((item: any, idx: number) => {
      const hwId = (item.HomeWorkTaskID || item.HomeworkTaskID || item.TaskID || `hw-${idx}`).toString();
      const fileUrl = (item.AttachmentUrl || item.AttachmentPath || item.FilePath || item.AttachementUrl || '').trim();
      const parsed = parseAttachments(fileUrl, item.AttachmentName);

      if (hwMap.has(hwId)) {
        const existing = hwMap.get(hwId)!;
        existing.Attachments = [...(existing.Attachments || []), ...parsed];
      } else {
        hwMap.set(hwId, {
          HomeWorkTaskID: hwId,
          HomeworkTaskID: hwId,
          SubjectName: item.SubjectName || item.Subject || 'Homework',
          ClassName: item.ClassName || '',
          SectionName: item.SectionName || '',
          ClassId: item.ClassId?.toString(),
          SectionId: item.SectionId?.toString(),
          SubjectId: item.SubjectId?.toString(),
          Type: item.Type || '',
          Title: item.Title || item.Details || 'Assignment',
          Details: item.Details || item.Title || '',
          DueDate: item.DueDate || item.Date || '',
          GivenDate: item.GivenDate || item.CreatedDate || '',
          CreatedDate: item.CreatedDate || '',
          TeacherName: item.TeacherName || item.CreatedBy || '',
          Attachments: parsed,
          AttachmentUrl: parsed.length > 0 ? parsed[0].url : '',
          AttachmentName: parsed.length > 0 ? parsed[0].name : '',
        });
      }
    });
    return Array.from(hwMap.values());
  } catch {
    return [];
  }
}

/**
 * Fetches subjects taught by a faculty member.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetFacultySubjects/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `userId: string`, `partnerId: string` (required); `academicYearId?: string`
 * - **Success Response:** `Promise<FacultySubject[]>` (`Array<{ SubjectID, SubjectName, ClassID? }>`)
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `TeacherHomeworkScreen.tsx`
 *
 * @example
 * const subjects = await fetchFacultySubjects('T1', 'P1', '2025');
 */
export async function fetchFacultySubjects(
  userId: string,
  partnerId: string,
  academicYearId?: string
): Promise<FacultySubject[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/GetFacultySubjects/', {
      params: {
        UserId: userId,
        PartnerId: partnerId,
        AcademicYearId: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table1 || data?.Table || [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Creates or updates a homework task and optionally uploads an attachment.
 *
 * - **Method & Endpoint:**
 *   - Step 1: `GET /campusservice/campusservice.svc/InsertORUpdateTask/`
 *   - Step 2 (if `params.file` & `taskId`): `POST /campusservice/campusservice.svc/UploadAttachment/{taskId}_{cleanName}_{partnerId}_{acYearId}.{ext}/{shortName}/PI`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `params` object (required: `createdBy`, `classId`, `sectionId`, `type`, `title`, `details`, `dueDate`, `smsRequired`, `partnerId`, `academicYearId`, `subjectId`; optional: `homeWorkTaskId`, `partnerUserId`, `file`)
 * - **Success Response:** `Promise<{ success: boolean; taskId?: string }>`
 * - **Errors:** Attachment upload errors are caught and logged without failing; step 1 errors throw `Error(parseApiError(error))`
 * - **Used In:** `TeacherHomeworkScreen.tsx`
 *
 * @example
 * await submitTeacherHomework({ createdBy: 'T1', classId: '10', sectionId: '2', type: 'H', title: 'Math', details: 'Ex 1', dueDate: '12/12/2026', smsRequired: false, partnerId: 'P1', academicYearId: '2025', subjectId: 'S1' });
 */
export async function submitTeacherHomework(params: {
  homeWorkTaskId?: string;
  createdBy: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  type?: string;
  title: string;
  details?: string;
  dueDate: string;
  smsRequired?: boolean;
  partnerId: string;
  academicYearId: string;
  shortName?: string;
  file?: {
    uri: string;
    name: string;
    type?: string;
  } | null;
}): Promise<{ success: boolean; taskId: string }> {
  try {
    const typeCode = params.type === 'Project' ? 'P' : params.type === 'Assignment' ? 'A' : 'H';

    const response = await apiClient.get('/campusservice/campusservice.svc/InsertORUpdateTask/', {
      params: {
        HomeWorkTaskID: params.homeWorkTaskId || '0',
        CreatedBy: params.createdBy,
        ClassID: params.classId,
        SectionID: params.sectionId,
        Type: typeCode,
        Title: params.title,
        Details: params.details || params.title,
        DueDate: params.dueDate,
        Status: '1',
        SMSRequired: params.smsRequired ? 'True' : 'False',
        EmailRequired: 'False',
        PartnerID: params.partnerId,
        AcademicYearID: params.academicYearId || '0',
        SubjectsID: params.subjectId,
        partneruserid: params.createdBy,
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    
    // Extract task ID from WCF status (e.g. "Home work assigned saved successfully-32")
    const table = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
    let taskId = '';
    if (Array.isArray(table) && table.length > 0 && table[0]?.Status) {
      const statusStr = String(table[0].Status);
      if (statusStr.includes('-')) {
        taskId = statusStr.split('-')[1].trim();
      }
    } else if (typeof data === 'string' && data.includes('-')) {
      const parts = data.split('-');
      taskId = parts[parts.length - 1].replace(/[^0-9]/g, '');
    }

    if (params.file && taskId) {
      try {
        const fileWithex = params.file.name.split('.');
        const ext = fileWithex[fileWithex.length - 1] || 'jpg';
        const cleanName = fileWithex[0].replace(/[^a-zA-Z0-9]/g, '');
        const partnerId = params.partnerId;
        const acYearId = params.academicYearId || '0';
        const shortName = (params.shortName || 'campus').replace(/[^a-zA-Z0-9]/g, '');
        const uploadPath = `${taskId}_${cleanName}_${partnerId}_${acYearId}.${ext}`;
        const uploadUrl = `/campusservice/campusservice.svc/UploadAttachment/${uploadPath}/${shortName}/PI`;

        // The original Java app overwrote the MultipartEntity with a ByteArrayEntity,
        // so the WCF backend actually expects the raw file bytes in the request body,
        // not a multipart/form-data payload.
        const fileResp = await fetch(params.file.uri);
        const fileBlob = await fileResp.blob();

        await apiClient.post(uploadUrl, fileBlob, {
          headers: { 'Content-Type': params.file.type || 'application/octet-stream' },
        });
      } catch (uploadErr: any) {
        // UploadAttachment route might be absent on some live servers; task is already saved
        console.log('File upload notice:', uploadErr?.message);
      }
    }

    return { success: true, taskId: taskId || String(Date.now()) };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Deletes a homework task by ID.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/DeleteHomework/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `taskId: string`, `partnerId: string`, `academicYearId: string` (all required)
 * - **Success Response:** `Promise<boolean>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `TeacherHomeworkScreen.tsx`
 *
 * @example
 * await deleteTeacherHomework('1234', 'P1', '2025');
 */
export async function deleteTeacherHomework(
  taskId: string,
  partnerId: string,
  academicYearId: string
): Promise<boolean> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/DeleteHomework/', {
      params: {
        TaskID: taskId,
        PartnerId: partnerId,
        AcademicYearId: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    return data?.status === 'true' || response.status === 200;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── Staff Leave Management ─────────────────────────────────────────────────

/**
 * Fetches available leave types and balances for a staff member.
 *
 * - **Method & Endpoint:** `GET /staffservice/StaffService.svc/GetEmployeeLeaveTypes/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `employeeId: string`, `partnerId: string` (required); `academicYearId?: string`
 * - **Success Response:** `Promise<LeaveType[]>` (`Array<{ LeaveTypeID, LeaveTypeName, Balance }>`)
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `ApplyLeaveScreen.tsx`
 *
 * @example
 * const leaveTypes = await fetchStaffLeaveTypes('EMP1', 'P1', '2025');
 */
export async function fetchStaffLeaveTypes(
  employeeId: string,
  partnerId: string,
  academicYearId?: string
): Promise<StaffLeaveType[]> {
  try {
    const response = await apiClient.get('/staffservice/StaffService.svc/GetEmployeeLeaveTypes/', {
      params: {
        strEmpID: employeeId,
        partnerId: partnerId,
        academicyearid: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table || data?.Table1 || [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Fetches leave application history for a staff member.
 *
 * - **Method & Endpoint:** `GET /staffservice/StaffService.svc/GetEmployeeLeaves/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `employeeId: string`, `partnerId: string` (required); `academicYearId?: string`
 * - **Success Response:** `Promise<StaffLeaveRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `ApplyLeaveScreen.tsx`
 *
 * @example
 * const leaves = await fetchStaffLeaves('EMP1', 'P1', '2025');
 */
export async function fetchStaffLeaves(
  employeeId: string,
  partnerId: string,
  academicYearId?: string
): Promise<StaffLeaveRecord[]> {
  try {
    const response = await apiClient.get('/staffservice/StaffService.svc/GetEmployeeLeaves/', {
      params: {
        strEmpID: employeeId,
        partnerId: partnerId,
        academicyearid: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table || data?.Table1 || [];
    if (!Array.isArray(list)) return [];

    return list.map((item: any, idx: number) => {
      const rawStatus = (item.Status || item.StatusName || 'Pending').toLowerCase();
      const status: 'Approved' | 'Pending' | 'Rejected' = rawStatus.includes('app')
        ? 'Approved'
        : rawStatus.includes('rej')
        ? 'Rejected'
        : 'Pending';

      return {
        LeaveID: (item.EmployeLeaveID || item.LeaveID || `lv-${idx}`).toString(),
        LeaveType: item.LeaveType || item.LeaveTypeName || 'Casual Leave',
        FromDate: item.StartDate || item.FromDate || '',
        ToDate: item.EndDate || item.ToDate || '',
        Days: Number(item.LeaveDays || item.Days || item.NoOfDays || 1),
        Reason: item.Reason || item.Description || 'Staff Leave',
        Status: status,
        Remarks: item.Remarks || item.ApproverRemarks || '',
        AppliedDate: item.CreatedDate || item.AppliedDate || '',
      };
    });
  } catch {
    return [];
  }
}

/**
 * Submits a staff leave application.
 *
 * - **Method & Endpoint:** `GET /staffservice/StaffService.svc/SaveEmployeeLeave/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `params` object (required: `employeeId`, `partnerId`, `academicYearId`, `empLeaveTypeId`, `leaveDays`, `startDate`, `endDate`, `reason`, `processedBy`; optional: `employeLeaveID`)
 * - **Success Response:** `Promise<boolean>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `ApplyLeaveScreen.tsx`
 *
 * @example
 * await submitStaffLeave({ employeeId: 'EMP1', partnerId: 'P1', academicYearId: '2025', empLeaveTypeId: '1', leaveDays: '1', startDate: '10/12/2026', endDate: '10/12/2026', reason: 'Personal', processedBy: 'T1' });
 */
export async function submitStaffLeave(params: {
  employeeId: string;
  partnerId: string;
  academicYearId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
}): Promise<boolean> {
  try {
    const response = await apiClient.get('/staffservice/StaffService.svc/SaveEmployeeLeave/', {
      params: {
        strEmpID: params.employeeId,
        partnerId: params.partnerId,
        academicyearid: params.academicYearId || '0',
        empLeaveTypeId: params.leaveTypeId,
        leavedays: String(params.days || 1),
        employeLeaveID: params.leaveTypeId,
        startdate: params.fromDate,
        startsession: 'First Half',
        enddate: params.toDate,
        endsession: 'Second Half',
        reason: params.reason,
        totalappliedleave: String(params.days || 1),
        inchargeOrReplacement: '',
        employesToBeNotified: '',
        processedBy: params.employeeId,
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    return data?.status === 'true' || response.status === 200;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Cancels/removes a pending staff leave application.
 *
 * - **Method & Endpoint:** `GET /staffservice/StaffService.svc/RemoveEmployeeLeave/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `params` object (required: `leaveId`, `partnerId`, `academicYearId`, `employeeId`, `processedBy`; optional: `leaveDays`, `leaveDates`)
 * - **Success Response:** `Promise<boolean>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `ApplyLeaveScreen.tsx`
 *
 * @example
 * await removeStaffLeave({ leaveId: 'L1', partnerId: 'P1', academicYearId: '2025', employeeId: 'EMP1', processedBy: 'T1' });
 */
export async function removeStaffLeave(params: {
  leaveId: string;
  partnerId: string;
  academicYearId: string;
  employeeId: string;
  days?: string;
  dates?: string;
}): Promise<boolean> {
  try {
    const response = await apiClient.get('/staffservice/StaffService.svc/RemoveEmployeeLeave/', {
      params: {
        strEmpID: params.employeeId,
        partnerId: params.partnerId,
        academicyearid: params.academicYearId || '0',
        leavedays: params.days || '1',
        employeLeaveID: params.leaveId,
        leavedates: params.dates || '',
        processedBy: params.employeeId,
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    return data?.status === 'true' || response.status === 200;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── Examinations & Marks Entry ─────────────────────────────────────────────

/**
 * Fetches scheduled exams for a class (teacher portal).
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadScheduleExams/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string`, `academicYearId: string`, `classId: string` (all required)
 * - **Success Response:** `Promise<TeacherExamItem[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `ExaminationsScreen.tsx`
 *
 * @example
 * const exams = await fetchTeacherExams('P1', '2025', '10');
 */
export async function fetchTeacherExams(
  partnerId: string,
  academicYearId: string,
  classId: string,
  _sectionId?: string
): Promise<TeacherExam[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/LoadScheduleExams/', {
      params: {
        ClassId: classId,
        PartnerID: partnerId,
        acdemicId: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table || data?.Table1 || [];
    if (!Array.isArray(list)) return [];
    return list.map((item: any) => ({
      ExamId: (item.ExaminationID || item.ExamId || item.ScheduleExamId || '').toString(),
      ExamName: item.Examination || item.ExamName || item.ScheduleExamName || 'Scheduled Exam',
      StartDate: item.StartDate || item.ExamDate,
      EndDate: item.EndDate,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetches subjects configured for a specific exam, class, and section.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/examWiseSubjects/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string`, `academicYearId: string`, `classId: string`, `sectionId: string`, `examId: string` (required); `examName?: string`, `facultyUserId?: string`
 * - **Success Response:** `Promise<ExamSubjectItem[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `MarksUpdateScreen.tsx`
 *
 * @example
 * const subjects = await fetchExamSubjects('P1', '2025', '10', '2', 'E1');
 */
export async function fetchExamSubjects(
  partnerId: string,
  academicYearId: string,
  classId: string,
  sectionId: string,
  examId: string,
  examName?: string,
  facultyUserId?: string
): Promise<ExamSubject[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/examWiseSubjects/', {
      params: {
        facultyUserId: facultyUserId || '',
        facultyType: '3',
        classId,
        sectionId,
        examinationId: examId,
        PartnerID: partnerId,
        SelectedExam: examName || '',
        AcademicYearID: academicYearId || '0',
      },
    });
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table || data?.Table1 || [];
    if (!Array.isArray(list)) return [];
    return list.map((item: any) => ({
      SubjectId: (item.SubjectID || item.SubjectId || '').toString(),
      SubjectName: item.SubjectName || item.Subject || 'Subject',
      MaxMarks: item.MaxMarks || '100',
      PassMarks: item.PassMarks || '35',
    }));
  } catch {
    return [];
  }
}

/**
 * Fetches student marks for a specific subject and exam.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/getStudentMarksSubjectWise/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string`, `academicYearId: string`, `classId: string`, `sectionId: string`, `examId: string`, `subjectId: string` (all required)
 * - **Success Response:** `Promise<StudentMarkRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `MarksUpdateScreen.tsx`
 *
 * @example
 * const marks = await fetchStudentMarksSubjectWise('P1', '2025', '10', '2', 'E1', 'S1');
 */
export async function fetchStudentMarksSubjectWise(
  partnerId: string,
  academicYearId: string,
  classId: string,
  sectionId: string,
  examId: string,
  subjectId: string
): Promise<StudentExamMarkRow[]> {
  try {
    const response = await apiClient.get(
      '/campusservice/campusservice.svc/getStudentMarksSubjectWise/',
      {
        params: {
          classId,
          sectionId,
          examinationId: examId,
          subjectId,
          PartnerID: partnerId,
          AcademicYearID: academicYearId || '0',
        },
      }
    );
    const data = parseWcfResponseTeacher(response.data);
    const list = data?.Table || data?.Table1 || [];
    if (!Array.isArray(list)) return [];
    return list.map((item: any) => ({
      UserID: (item.UserId || item.UserID || item.StudentID || '').toString(),
      StudentName: item['Student Name'] || item.StudentName || item.Name || 'Student',
      RollNo: (item['Roll No'] || item.RollNo || item.RollNumber || '').toString(),
      AdmissionNo: (item['Admission No'] || item.AdmissionNo || '').toString(),
      Marks: (item.Marks || item.SecuredMarks || '').toString(),
      MaxMarks: (item.MaxMarks || '100').toString(),
      Grade: item.Grade || '',
      Remarks: item.Remarks || '',
    }));
  } catch (error) {
    return [];
  }
}

/**
 * Updates exam marks sequentially for each student in `params.marksData`.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/updateExamMarks/` (called once per student)
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `params` object (required: `partnerId`, `academicYearId`, `classId`, `sectionId`, `examId`, `subjectId`, `facultyUserId`, `marksData`; optional: `maxMarks`)
 * - **Success Response:** `Promise<boolean>` (`true` when all requests complete)
 * - **Errors:** Throws `Error(parseApiError(error))` if any request fails (non-atomic)
 * - **Used In:** `MarksUpdateScreen.tsx`
 *
 * @example
 * await updateStudentExamMarks({ partnerId: 'P1', academicYearId: '2025', classId: '10', sectionId: '2', examId: 'E1', subjectId: 'S1', facultyUserId: 'T1', marksData: [{ userId: 'U1', marks: '92' }] });
 */
export async function updateStudentExamMarks(params: {
  partnerId: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  examId: string;
  subjectId: string;
  maxMarks: string;
  facultyUserId: string;
  marksData: { userId: string; marks: string }[];
}): Promise<boolean> {
  try {
    for (const m of params.marksData) {
      if (!m.userId || !m.marks) continue;
      await apiClient.get('/campusservice/campusservice.svc/updateExamMarks/', {
        params: {
          studentUserId: m.userId,
          classId: params.classId,
          sectionId: params.sectionId,
          subjectId: params.subjectId,
          examinationId: params.examId,
          secMarks: m.marks,
          maxMarks: params.maxMarks || '100',
          PartnerID: params.partnerId,
          AcademicYearID: params.academicYearId || '0',
          facultyUserId: params.facultyUserId,
        },
      });
    }
    return true;
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

export interface TeacherNoticeRecord {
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

/**
 * Fetches school and staff notices with grouped attachments.
 *
 * - **Method & Endpoint:** `GET /staffservice/StaffService.svc/GetAllTaskNoticesStudent/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `userId: string`, `partnerId: string`, `academicYearId: string` (required); `classId?: string`, `sectionId?: string`
 * - **Success Response:** `Promise<TeacherNoticeItem[]>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure; handled in `NotificationsScreen.tsx`
 * - **Used In:** `NotificationsScreen.tsx`
 *
 * @example
 * const notices = await fetchTeacherNotices('T1', 'P1', '2025');
 */
export async function fetchTeacherNotices(
  userId: string,
  partnerId: string,
  academicYearId: string,
  classId?: string,
  sectionId?: string
): Promise<TeacherNoticeRecord[]> {
  try {
    const response = await apiClient.get('/staffservice/StaffService.svc/GetAllTaskNoticesStudent/', {
      params: {
        UserId: userId,
        ClassId: classId || '0',
        SectionId: sectionId || '0',
        TaskId: '0',
        PartnerId: partnerId,
        AcademicYearId: academicYearId || '0',
        TaskOrNotice: 'n',
      },
    });

    const data = parseWcfResponseTeacher(response.data);
    // The WCF response wraps results as:
    // { GetAllTaskNoticesStudentResult: { Table: [...] } }
    // OR returns a string error like "kindly provide valid details"
    let list: any[] = [];
    const result = data?.GetAllTaskNoticesStudentResult;
    if (result && typeof result === 'object') {
      // Normal success: result is an object with Table key
      const table = result.Table;
      list = Array.isArray(table) ? table : [];
    } else if (result && typeof result === 'string') {
      // Error string from server — not a real error, just empty data
      console.log('Notice API message:', result);
      list = [];
    } else {
      // Fallback: try root-level Table
      list = data?.Rows || data?.Table || (Array.isArray(data) ? data : []);
    }

    // Filter out deleted notices that the backend might still return
    const activeList = list.filter((item: any) => {
      const statusStr = String(item.StatusName || item.Status || item.StatusId || item.Status_Name || item.Status_Id || '').toLowerCase();
      
      const isDel = item.IsDeleted || item.IsDelete || item.Is_Deleted || item.Deleted || item.IsCancel || item.IsCancelled;
      const isDeleted = isDel === true || isDel === 1 || String(isDel).toLowerCase() === 'true' || String(isDel) === '1';
                        
      const isActiveProp = item.IsActive !== undefined ? item.IsActive : (item.Active !== undefined ? item.Active : (item.Is_Active !== undefined ? item.Is_Active : undefined));
      const isActive = isActiveProp !== undefined 
          ? (isActiveProp === true || isActiveProp === 1 || String(isActiveProp).toLowerCase() === 'true' || String(isActiveProp).toLowerCase() === 'y') 
          : true;
          
      const isStatusZero = String(item.Status) === '0' || String(item.StatusId) === '0' || String(item.Status_Id) === '0' || String(item.Status) === '-1' || String(item.StatusId) === '-1' || String(item.Status_Id) === '-1';
      
      return statusStr !== 'deleted' && statusStr !== 'inactive' && statusStr !== 'canceled' && statusStr !== 'cancelled' && statusStr !== 'removed' && statusStr !== '-1' && !isDeleted && isActive && !isStatusZero;
    });

    const noticeMap = new Map<string, TeacherNoticeRecord>();
    activeList.forEach((item: any, idx: number) => {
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

/**
 * Publishes a new school/class notice with an optional file attachment.
 *
 * - **Method & Endpoint:** `POST /staffservice/StaffService.svc/PrepareNewNotice`
 * - **Auth & Roles:** WCF custom headers (`userid`, `partnerid`, `createdby`, etc.; no Bearer header); Teacher/Staff/Admin
 * - **Params:** `params` object (required: `createdBy`, `classId`, `sectionId`, `title`, `details`, `dueDate`, `smsRequired`, `partnerId`, `academicYearId`; optional: `file`)
 * - **Body:** Raw file `Blob` when `params.file` is provided, else empty `FormData`
 * - **Success Response:** `Promise<{ success: boolean; result: string }>`
 * - **Errors:** Throws `Error(parseApiError(error))` on failure
 * - **Used In:** `NotificationsScreen.tsx`
 *
 * @example
 * await submitTeacherNotice({ createdBy: 'T1', classId: '10', sectionId: '2', title: 'Holiday', details: 'School closed', dueDate: '12/12/2026', smsRequired: false, partnerId: 'P1', academicYearId: '2025' });
 */
export async function submitTeacherNotice(params: {
  createdBy: string;
  classId: string;
  sectionId: string;
  title: string;
  details: string;
  dueDate: string;
  smsRequired?: boolean;
  partnerId: string;
  academicYearId: string;
  file?: {
    uri: string;
    name: string;
    type?: string;
  } | null;
}): Promise<{ success: boolean; result: string }> {
  try {
    const uploadUrl = '/staffservice/StaffService.svc/PrepareNewNotice';
    const ext = params.file ? params.file.name.substring(params.file.name.lastIndexOf('.')) : '';

    const headers: Record<string, string> = {
      userid: params.createdBy,
      filename: params.file?.name || '',
      homeworktaskid: '0',
      createdby: params.createdBy,
      classid: params.classId || '0',
      sectionids: params.sectionId || '0',
      type: 'notice',
      title: params.title,
      details: params.details,
      duedate: params.dueDate,
      status: '1',
      smsrequired: params.smsRequired ? 'True' : 'False',
      emailrequired: 'False',
      reminder: 'False',
      remainderdate: '',
      color: 'red',
      attachmentname: params.file?.name || '',
      attachmentextension: ext,
      attachmentid: '0',
      partnerid: params.partnerId,
      academicyearid: params.academicYearId || '0',
    };

    let response;
    if (params.file) {
      const fileResp = await fetch(params.file.uri);
      const fileBlob = await fileResp.blob();
      headers['Content-Type'] = params.file.type || 'application/octet-stream';

      response = await apiClient.post(uploadUrl, fileBlob, { headers });
    } else {
      headers['Content-Type'] = 'multipart/form-data';
      response = await apiClient.post(uploadUrl, new FormData(), { headers });
    }

    return { success: true, result: typeof response.data === 'string' ? response.data : JSON.stringify(response.data) };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

// ─── TEACHER FEES & COLLECTION APIS ─────────────────────────────────────────

export interface ClassFeeDueRecord {
  id: string;
  StudentId?: string;
  AdmissionNo?: string;
  name: string;
  rollNo: string;
  totalFee: number;
  paidAmount: number;
  dueAmount: number;
  status: 'Paid' | 'Partial' | 'Overdue';
  dueDate: string;
  raw?: any;
}

/**
 * Fetches class-wise student fee dues summary.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/ClassWiseFeeDues/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `partnerId: string`, `classId: string`, `sectionId: string`, `academicYearId: string` (all required)
 * - **Success Response:** `Promise<ClassWiseFeeDueRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `FeesScreen.tsx`
 *
 * @example
 * const dues = await fetchClassWiseFeeDues('P1', '10', '2', '2025');
 */
export async function fetchClassWiseFeeDues(
  partnerId: string,
  classId: string,
  sectionId: string,
  academicYearId: string
): Promise<ClassFeeDueRecord[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/ClassWiseFeeDues/', {
      params: {
        PartnerID: partnerId,
        ClassId: classId || '0',
        SectionId: sectionId || '0',
        AcademicYearID: academicYearId || '0',
      },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table || data?.Table1 || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];

    return list.map((item: any, idx: number) => {
      const total = Number(item.TotalAmount ?? item.HeadAmount ?? item.Amount ?? 0);
      const paid = Number(item.PaidAmount ?? item.AmountPaid ?? item.Paid ?? 0);
      const due = Number(item.DueAmount ?? item.AmountDue ?? item.Balance ?? Math.max(0, total - paid));

      let status: 'Paid' | 'Partial' | 'Overdue' = 'Paid';
      if (due > 0 && paid > 0) {
        status = 'Partial';
      } else if (due > 0) {
        status = 'Overdue';
      }

      return {
        id: (item.StudentId || item.AdmissionNo || item.RollNo || `fee-${idx}`).toString(),
        StudentId: item.StudentId?.toString(),
        AdmissionNo: item.AdmissionNo || item.AdminNo,
        name: item.StudentName || item.Name || item.Fname || 'Student',
        rollNo: (item.RollNo || item.RollNumber || (idx + 1)).toString(),
        totalFee: total,
        paidAmount: paid,
        dueAmount: due,
        status,
        dueDate: item.DueDate || item.DUEDATE || 'N/A',
        raw: item,
      };
    });
  } catch (error) {
    console.warn('[fetchClassWiseFeeDues] Error fetching class fee dues:', error);
    return [];
  }
}

export interface DailyFeeCollectionRecord {
  id: string;
  receiptNo: string;
  studentName: string;
  rollNo: string;
  date: string;
  amount: number;
  paymentMode: 'UPI' | 'Net Banking' | 'Cash' | 'Cheque';
  status: 'Success' | 'Processing';
  term: string;
  raw?: any;
}

/**
 * Fetches daily fee collection and expense records for a staff/admin user.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetDailyFeeCollectionExpenses/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `userId: string` (required)
 * - **Success Response:** `Promise<DailyFeeCollectionRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `PaymentHistoryScreen.tsx`
 *
 * @example
 * const collections = await fetchDailyFeeExpenses('T1');
 */
export async function fetchDailyFeeExpenses(userId: string): Promise<DailyFeeCollectionRecord[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/GetDailyFeeCollectionExpenses/', {
      params: { UserId: userId },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table || data?.Table1 || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];

    return list.map((item: any, idx: number) => {
      const modeRaw = (item.PaymentMode || item.ModeOfPayment || 'Cash').toUpperCase();
      let paymentMode: 'UPI' | 'Net Banking' | 'Cash' | 'Cheque' = 'Cash';
      if (modeRaw.includes('UPI')) paymentMode = 'UPI';
      else if (modeRaw.includes('NET') || modeRaw.includes('ONLINE')) paymentMode = 'Net Banking';
      else if (modeRaw.includes('CHEQUE')) paymentMode = 'Cheque';

      return {
        id: (item.ReceiptNo || item.PaymentId || `rcpt-${idx}`).toString(),
        receiptNo: item.ReceiptNo || item.ReceiptNumber || `REC-${idx + 1}`,
        studentName: item.StudentName || item.Name || 'Student',
        rollNo: (item.RollNo || idx + 1).toString(),
        date: item.PaymentDate || item.Date || item.CreatedDate || 'N/A',
        amount: Number(item.Amount ?? item.PaidAmount ?? 0),
        paymentMode,
        status: 'Success',
        term: item.FeeHeadName || item.TermName || 'Fee Collection',
        raw: item,
      };
    });
  } catch (error) {
    console.warn('[fetchDailyFeeExpenses] Error fetching daily fee expenses:', error);
    return [];
  }
}

// ─── TEACHER MESSAGES APIS ──────────────────────────────────────────────────

export interface TeacherMessageThread {
  id: string;
  studentName: string;
  parentName: string;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  rollNo: string;
  raw?: any;
}

/**
 * Fetches teacher-parent message threads for a staff member.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/LoadMsgs/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); Teacher/Staff/Admin
 * - **Params:** `userId: string`, `partnerId: string`, `academicYearId: string` (all required)
 * - **Success Response:** `Promise<TeacherMessageRecord[]>`
 * - **Errors:** Swallows errors and returns `[]`
 * - **Used In:** `MessagesScreen.tsx`
 *
 * @example
 * const messages = await fetchTeacherMessages('T1', 'P1', '2025');
 */
export async function fetchTeacherMessages(
  userId: string,
  partnerId: string,
  academicYearId: string
): Promise<TeacherMessageThread[]> {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/LoadMsgs/', {
      params: {
        UserId: userId,
        PartnerID: partnerId,
        acdemicId: academicYearId || '0',
      },
    });

    const data = parseWcfResponse(response.data);
    const table = data?.Table || data?.Table1 || (Array.isArray(data) ? data : []);
    const list = Array.isArray(table) ? table : [];

    return list.map((item: any, idx: number) => ({
      id: (item.MessageId || item.MsgId || item.Id || `msg-${idx}`).toString(),
      studentName: item.StudentName || item.SenderName || 'Student Parent',
      parentName: item.ParentName || item.CreatedBy || 'Parent',
      lastMessage: item.Message || item.Details || item.Subject || 'No message content',
      timestamp: item.MessageDate || item.Date || item.CreatedDate || 'N/A',
      unreadCount: Number(item.IsRead === false || item.IsRead === 0 || item.IsRead === 'False' ? 1 : 0),
      rollNo: (item.RollNo || idx + 1).toString(),
      raw: item,
    }));
  } catch (error) {
    console.warn('[fetchTeacherMessages] Error fetching teacher messages:', error);
    return [];
  }
}

