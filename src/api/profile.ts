import apiClient, { parseApiError, parseWcfResponse } from './client';
import type { SiblingAccount } from '../models/auth';

export interface UserProfileDetails {
  Name?: string;
  EnrollNo?: string;
  AdmissionNo?: string;
  ClassId?: string;
  SectionId?: string;
  ClassName?: string;
  SectionName?: string;
  SchoolName?: string;
  SchoolAdress?: string;
  AcademicYear?: string;
  EmployeeId?: string;
  RoleName?: string;
  MobileNo?: string;
  EmailId?: string;
  PhotoPath?: string;
  RouteID?: string;
  boardtype?: string;
  AccessModules?: string;
  TeachingClassNames?: string;
  TeachingClassIds?: string;
  teachingsections?: string;
}

export interface UserProfileResult {
  profile: UserProfileDetails | null;
  siblings: SiblingAccount[];
  children: SiblingAccount[];
}

/**
 * Fetches full user profile details along with linked sibling and child accounts.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetUserProfile/`
 * - **Auth & Roles:** WCF query-param identity (no Bearer header); used by Student/Parent, Teacher/Staff/Admin
 * - **Params:**
 *   - `userId: string` (required)
 *   - `partnerId: string` (required)
 *   - `academicId: string` (required)
 * - **Success Response:** `Promise<UserProfileResult>` (`{ profile, siblings, children }` parsed from `Table1`/`Table`, `Table2`, `Table3`)
 * - **Errors:** Throws `Error(parseApiError(error))` on network/server failure; callers typically catch or warn
 * - **Used In:** `auth.ts` (`createSession`), `authStore.ts` (`switchActiveStudent`), `ProfileScreen.tsx`, `TimetableScreen.tsx`
 *
 * @example
 * const { profile, siblings, children } = await fetchUserProfile('U123', 'P1', '2025');
 */
export async function fetchUserProfile(
  userId: string,
  partnerId: string,
  academicId: string
): Promise<UserProfileResult> {
  try {
    const response = await apiClient.get(`/campusservice/campusservice.svc/GetUserProfile/`, {
      params: { 
        UserId: userId,
        partnerId: partnerId,
        acdemicId: academicId
      }
    });
    
    const data = parseWcfResponse(response.data);
    
    // Table1 contains primary user details
    const table = data?.Table1 || data?.Table || [];
    let profile: UserProfileDetails | null = null;
    if (table.length > 0) {
      const p = table[0];
      profile = {
        ...p,
        ClassName: p.ClassName || p.class_name || p.className || p.Class || p.class || '',
        SectionName: p.SectionName || p.section_name || p.sectionName || p.Section || p.section || '',
        ClassId: p.ClassId || p.class_id || p.classId || '',
        SectionId: p.SectionId || p.section_id || p.sectionId || '',
        Name: p.Name || p.name || p.StudentName || p.studentName || '',
      };
    }

    // Table2 contains siblings
    const siblingsRaw = data?.Table2 || [];
    const siblings: SiblingAccount[] = Array.isArray(siblingsRaw)
      ? siblingsRaw.map((s: any) => ({
          Fname: s.Fname || s.Name || '',
          userid: s.userid || s.UserId || '',
          class_name: s.ClassName || s.class_name || '',
          is_active: s.userid === userId || s.UserId === userId,
        }))
      : [];

    // Table3 contains children (for parent accounts)
    const childrenRaw = data?.Table3 || [];
    const children: SiblingAccount[] = Array.isArray(childrenRaw)
      ? childrenRaw.map((c: any) => ({
          Fname: c.Fname || c.Name || '',
          userid: c.userid || c.UserId || '',
          class_name: c.ClassName || c.class_name || '',
          is_active: c.userid === userId || c.UserId === userId,
        }))
      : [];

    return { profile, siblings, children };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

export interface UploadProfilePhotoParams {
  userId: string;
  partnerId: string;
  academicYearId?: string;
  file: {
    uri: string;
    name: string;
    type?: string;
  };
}

/**
 * Uploads a user's profile photo to the campus attachment endpoint.
 *
 * - **Method & Endpoint:** `POST /campusservice/campusservice.svc/UploadAttachment/{uploadPath}/campus/PI`
 * - **Auth & Roles:** WCF path-param identity (no Bearer header); used by Student/Parent, Teacher/Staff/Admin
 * - **Params:** `params: UploadProfilePhotoParams` (required: `userId`, `partnerId`, `file: { uri, name, type? }`; optional: `academicYearId`)
 * - **Body:** Raw file `Blob` fetched from `params.file.uri` with `Content-Type` header
 * - **Success Response:** `Promise<{ photoUrl: string }>` (returns local `params.file.uri`)
 * - **Errors:** Inner upload failure is caught and logged via `console.log` without throwing; outer validation/sync errors throw `Error(parseApiError(error))`
 * - **Used In:** `ProfileScreen.tsx`
 *
 * @example
 * const { photoUrl } = await uploadUserProfilePhoto({ userId: 'U1', partnerId: 'P1', file: { uri, name: 'avatar.jpg' } });
 */
export async function uploadUserProfilePhoto(params: UploadProfilePhotoParams): Promise<{ photoUrl: string }> {
  try {
    const fileWithex = params.file.name.split('.');
    const ext = fileWithex[fileWithex.length - 1] || 'jpg';
    const cleanName = fileWithex[0].replace(/[^a-zA-Z0-9]/g, '') || 'profile';
    const partnerId = params.partnerId;
    const acYearId = params.academicYearId || '0';
    const uploadPath = `profile_${params.userId}_${cleanName}_${partnerId}_${acYearId}.${ext}`;
    const uploadUrl = `/campusservice/campusservice.svc/UploadAttachment/${uploadPath}/campus/PI`;

    try {
      const fileResp = await fetch(params.file.uri);
      const fileBlob = await fileResp.blob();

      await apiClient.post(uploadUrl, fileBlob, {
        headers: { 'Content-Type': params.file.type || 'image/jpeg' },
      });
    } catch (uploadErr: any) {
      console.log('Profile photo backend upload notice:', uploadErr?.message);
    }

    return { photoUrl: params.file.uri };
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

