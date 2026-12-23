import { enc, SHA256 } from 'crypto-js';
import * as Storage from '../utils/storage';
import apiClient, { TOKEN_KEY, parseApiError } from './client';
import type {
  UniCampusProfile,
  UniCampusAcademicYear,
  OTPResponse,
  ValidateOTPRequest,
  Session,
  User,
  UserRole,
  SiblingAccount
} from '../models/auth';

// --- UniCampus APIs ---

// Helper to parse double-serialized JSON from WCF services
function parseWcfResponse(data: any): any {
  if (typeof data === 'string') {
    try {
      // The Java app had a custom parser: json.replace("\\", "") etc.
      // We'll try a clean JSON.parse first.
      let clean = data.replace(/\u00a0/g, ''); // strip non-breaking spaces
      return JSON.parse(clean);
    } catch (e) {
      return data;
    }
  }
  return data;
}

/**
 * Fetches all user profiles (student, teacher, driver) registered under a mobile number.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetUsersListByNo/`
 * - **Auth & Roles:** Public (unauthenticated login discovery); all roles
 * - **Params:** `mobileNo: string` (required)
 * - **Success Response:** `Promise<UniCampusProfile[]>` (parsed from `data.Table`)
 * - **Errors:** Throws `Error(parseApiError(error))` on network/server failure; handled in `LoginScreen.tsx`
 * - **Used In:** `LoginScreen.tsx`
 *
 * @example
 * const profiles = await fetchUserProfiles('9876543210');
 */
export async function fetchUserProfiles(mobileNo: string): Promise<UniCampusProfile[]> {
  try {
    // Uses GET with query parameter based on analysis
    const response = await apiClient.get(`/campusservice/campusservice.svc/GetUsersListByNo/`, {
      params: { MobileNo: mobileNo }
    });

    // The response has a "Table" array but might be double-serialized
    const data = parseWcfResponse(response.data);
    if (data && data.Table) {
      return data.Table as UniCampusProfile[];
    }
    return [];
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

/**
 * Fetches the current academic year for a school/partner.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetAcyears/`
 * - **Auth & Roles:** Public / WCF query-param identity (no Bearer header); all roles
 * - **Params:** `partnerId: string` (required)
 * - **Success Response:** `Promise<UniCampusAcademicYear | null>` (prefers row where `IsCurrent === 'yes'`, else first row)
 * - **Errors:** Swallows errors and returns `null` so login/portal flows do not fail
 * - **Used In:** `LoginScreen.tsx`, `TimetableScreen.tsx`, `authStore.ts`, `studentPortal.ts`
 *
 * @example
 * const acYear = await fetchAcademicYear('101');
 */
const academicYearCache = new Map<string, { expiresAt: number; value: UniCampusAcademicYear | null }>();
const academicYearRequests = new Map<string, Promise<UniCampusAcademicYear | null>>();

export async function fetchAcademicYear(partnerId: string): Promise<UniCampusAcademicYear | null> {
  const cached = academicYearCache.get(partnerId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = academicYearRequests.get(partnerId);
  if (pending) return pending;
  const request = loadAcademicYear(partnerId);
  academicYearRequests.set(partnerId, request);
  try {
    const value = await request;
    if (value) academicYearCache.set(partnerId, { value, expiresAt: Date.now() + 5 * 60_000 });
    return value;
  } finally {
    academicYearRequests.delete(partnerId);
  }
}

async function loadAcademicYear(partnerId: string): Promise<UniCampusAcademicYear | null> {
  try {
    const response = await apiClient.get(`/campusservice/campusservice.svc/GetAcyears/`, {
      params: { PartnerID: partnerId }
    });
    const data = parseWcfResponse(response.data);
    const table = data?.Table1 || data?.Table || (Array.isArray(data) ? data : []);
    if (Array.isArray(table) && table.length > 0) {
      const currentYear = table.find((y: any) => String(y.IsCurrent).toLowerCase() === 'yes') || table[0];
      return currentYear as UniCampusAcademicYear;
    }
    return null;
  } catch (error) {
    return null; // Don't fail the whole login if this fails
  }
}

/**
 * Generates and sends a one-time password (OTP) to the user's registered mobile number.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GenerateOTP/`
 * - **Auth & Roles:** Public (unauthenticated login / password reset); all roles
 * - **Params:** `userid: string`, `partnerId: string`, `partnerName: string`, `acYearId: string` (all required)
 * - **Success Response:** `Promise<OTPResponse>` (`{ status: string, RequestId: string }` from `data.Table1[0]`)
 * - **Errors:** Throws `Error` if `status !== 'success'`, response is invalid, or `apiClient` fails; caught in UI
 * - **Used In:** `LoginScreen.tsx`, `ForgotPasswordScreen.tsx`
 *
 * @example
 * const { RequestId } = await generateOTP('U123', 'P1', 'School Name', '2025');
 */
export async function generateOTP(userid: string, partnerId: string, partnerName: string, acYearId: string): Promise<OTPResponse> {
  try {
    const response = await apiClient.get(`/campusservice/campusservice.svc/GenerateOTP/`, {
      params: {
        userid,
        PartnerId: partnerId,
        PartnerName: partnerName,
        AcYearID: acYearId
      }
    });

    const data = parseWcfResponse(response.data);
    if (data && data.Table1 && data.Table1.length > 0) {
      const result = data.Table1[0];
      if (result.status && result.status.toLowerCase() === 'success') {
         return {
           status: result.status,
           RequestId: result.RequestId
         };
      }
      throw new Error(result.status || 'Failed to generate OTP');
    }
    throw new Error('Invalid response from OTP generation');
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

import { fetchUserProfile } from './profile';

/**
 * Validates an OTP and creates a signed-in user session with enriched profile data.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/SAdminValidateOTP/` (plus `GetUserProfile/`)
 * - **Auth & Roles:** Public (completes OTP sign-in); all roles
 * - **Params:** `request: ValidateOTPRequest` (required), `acYearId: string` (required), `profile: UniCampusProfile` (required), `allProfiles?: UniCampusProfile[]`
 * - **Success Response:** `Promise<Session>` (`{ token: string, user: User }`, persists token in storage)
 * - **Errors:** Throws `Error(parseApiError(error))` on declined OTP or network failure; handled in `LoginScreen.tsx`
 * - **Used In:** `LoginScreen.tsx`
 *
 * @example
 * const session = await validateOTPAndLogin({ userid, PartnerId, RequestId, OTPPassWord: '1234' }, '2025', profile, allProfiles);
 */
export async function validateOTPAndLogin(
  request: ValidateOTPRequest,
  acYearId: string,
  profile: UniCampusProfile,
  allProfiles?: UniCampusProfile[]
): Promise<Session> {
  try {
    const response = await apiClient.get(`/campusservice/campusservice.svc/SAdminValidateOTP/`, {
      params: {
        userid: request.userid,
        PartnerId: request.PartnerId,
        RequestId: request.RequestId,
        OTPPassWord: request.OTPPassWord
      }
    });

    const data = parseWcfResponse(response.data);
    return await createSession(data?.Table1?.[0]?.status, request.RequestId, acYearId, profile, allProfiles);
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

async function fetchPasswordChallenge(partnerId: string, userId: string, academicYearId: string) {
  const start = await apiClient.get('/campusservice/campusservice.svc/IntiateLogin/', {
    params: { PartnerID: partnerId, UserId: userId, acdemicId: academicYearId },
  });
  const challenge = parseWcfResponse(start.data)?.Table1?.[0]?.JsessionId;
  if (typeof challenge !== 'string' || !challenge.trim()) {
    throw new Error('Could not start password sign-in. Try again or use a one-time code.');
  }
  return challenge;
}

/**
 * Signs in a user with a password using a server-issued challenge and SHA-256 Base64 digests.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/IntiateLogin/` followed by `GET /campusservice/campusservice.svc/AppStudentLogin/`
 * - **Auth & Roles:** Public (completes password sign-in); all roles
 * - **Params:** `password: string`, `academicYearId: string`, `profile: UniCampusProfile`, `allProfiles: UniCampusProfile[]` (all required)
 * - **Success Response:** `Promise<Session>` (`{ token: string, user: User }`, persists token in storage)
 * - **Errors:** Throws `Error` if challenge fails, first-login password setup is required, or credentials are declined; handled in `LoginScreen.tsx`
 * - **Used In:** `LoginScreen.tsx`
 *
 * @example
 * const session = await signInWithPassword(password, '2025', profile, allProfiles);
 */
export async function signInWithPassword(
  password: string,
  academicYearId: string,
  profile: UniCampusProfile,
  allProfiles: UniCampusProfile[],
): Promise<Session> {
  const challenge = await fetchPasswordChallenge(profile.Partnerid, profile.UserID, academicYearId);

  const securedpwd = SHA256(password).toString(enc.Base64);
  const sessionwithsecpwd = SHA256(challenge + securedpwd).toString(enc.Base64);
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/AppStudentLogin/', {
      params: {
        userId: profile.UserID,
        sessionwithsecpwd,
        securedpwd,
        partnerId: profile.Partnerid,
        AcYearID: academicYearId,
        DeviceId: '',
      },
    });
    const status = parseWcfResponse(response.data)?.Table1?.[0]?.status;
    if (typeof status === 'string' && /first login/i.test(status)) {
      throw new Error('Set a password for this account using Reset password.');
    }
    return await createSession(status, challenge, academicYearId, profile, allProfiles);
  } catch (error) {
    throw new Error(parseApiError(error));
  }
}

async function createSession(
  status: unknown,
  sessionId: string,
  acYearId: string,
  profile: UniCampusProfile,
  allProfiles?: UniCampusProfile[],
): Promise<Session> {
  const parts = typeof status === 'string' ? status.split('::').map(part => part.trim()) : [];
  if (!/^(?:sucess|success|true)$/i.test(parts[0] || '')) {
    throw new Error('Sign-in was declined. Check your details and try again.');
  }

  // Parse the status string which looks like:
  // "Sucess::11::USER_PARTNER::1.0::No"
  const moduleId = parts.length > 1 ? parseInt(parts[1], 10) : 0;
  const userType = (parts[2] || profile.UserType || '').trim().toUpperCase();

  let role: UserRole = 'student';
  if (
    userType === 'USER_PARTNER' ||
    userType === 'USER_ADMIN' ||
    userType === 'USER_TEACHER' ||
    userType === 'DRIVER' ||
    moduleId === 6 ||
    moduleId === 1 ||
    moduleId === 11
  ) {
    role = 'teacher';
  }

  let user: User = {
    user_id: profile.UserID,
    name: profile.Name,
    role,
    account_type: userType || undefined,
    school_id: profile.Partnerid,
    partner_id: profile.Partnerid,
    school_name: profile.PartnerName,
    profile_photo: profile.WebSiteHeaderLogo,
    institution_logo: profile.WebSiteHeaderLogo,
    module_id: moduleId,
    access_modules: parts.length === 6 && /[a-z]/i.test(parts[5]) ? parts[5] : undefined,
    academic_year_id: acYearId
  };

  try {
    const profileData = await fetchUserProfile(profile.UserID, profile.Partnerid, acYearId);
    if (profileData.profile) {
      const p = profileData.profile;
      const roleName = p.RoleName?.trim().toLowerCase() || '';
      const isFamily = ['student', 'parent', 'guardian'].some(name => roleName.includes(name));
      const isTeacherStaff = role === 'teacher' || (!isFamily && Boolean(p.TeachingClassIds || p.EmployeeId || roleName));

      user = {
        ...user,
        name: p.Name || user.name,
        role: isTeacherStaff ? 'teacher' : 'student',
        admission_no: p.AdmissionNo,
        enrollment_no: p.EnrollNo,
        class_id: p.ClassId,
        section_id: p.SectionId,
        class_name: p.ClassName,
        section_name: p.SectionName,
        route_id: p.RouteID,
        board_type: p.boardtype,
        profile_photo: p.PhotoPath || user.profile_photo,
        institution_logo: user.institution_logo,
        employee_id: p.EmployeeId,
        role_name: p.RoleName,
        teaching_class_ids: p.TeachingClassIds,
        teaching_class_names: p.TeachingClassNames,
        teaching_sections: p.teachingsections,
        access_modules: p.AccessModules?.trim() || user.access_modules,
        mobile: p.MobileNo || '',
        siblings: profileData.siblings,
        children: profileData.children,
      };
    }
  } catch (e) {
    console.warn('Unable to enrich profile upon login:', e);
  }

  // Merge sibling/child accounts from phone profile list (GetUsersListByNo)
  // Ensure data isolation by only including siblings from the same Partnerid (campus/client context).
  const phoneSiblings: SiblingAccount[] = (allProfiles || [])
    .filter((p) =>
      p.UserID &&
      p.UserID.trim().toLowerCase() !== profile.UserID.trim().toLowerCase() &&
      String(p.Partnerid).trim() === String(profile.Partnerid).trim()
    )
    .map((p) => ({
      Fname: p.Name,
      userid: p.UserID,
      school_id: p.Partnerid,
      school_name: p.PartnerName,
      profile_photo: p.WebSiteHeaderLogo,
      institution_logo: p.WebSiteHeaderLogo,
      admission_no: p.UserID,
      is_active: false,
    }));

  const existingSiblings = user.siblings || [];
  const combined = [...existingSiblings, ...phoneSiblings];
  const unique = combined.filter((s, idx, self) =>
    s.userid && self.findIndex(item => item.userid.trim().toLowerCase() === s.userid.trim().toLowerCase()) === idx
  );
  user.siblings = unique;
  // Linked teacher profiles from allProfiles (GetUsersListByNo)
  user.teacher_profiles = (allProfiles || [])
    .filter((p) => {
      const isNotCurrent = p.UserID && p.UserID.trim().toLowerCase() !== profile.UserID.trim().toLowerCase();
      const sameSchool = String(p.Partnerid).trim() === String(profile.Partnerid).trim();
      const ut = (p.UserType || '').toUpperCase();
      const rn = (p.RoleName || '').toLowerCase();
      const isTeacher =
        ut === 'USER_TEACHER' ||
        ut === 'USER_PARTNER' ||
        ut === 'USER_ADMIN' ||
        rn.includes('teacher') ||
        rn.includes('staff') ||
        rn.includes('faculty');
      return isNotCurrent && sameSchool && isTeacher;
    })
    .map((p) => ({
      Fname: p.Name,
      userid: p.UserID,
      school_id: p.Partnerid,
      school_name: p.PartnerName,
      profile_photo: p.WebSiteHeaderLogo,
      institution_logo: p.WebSiteHeaderLogo,
      role: 'teacher' as UserRole,
      role_name: p.RoleName || 'Teacher',
      employee_id: p.EmployeeId || p.PartnerUserId || p.UserID,
      is_active: false,
    }));


  const token = 'token_' + sessionId + '_' + profile.UserID;
  await Storage.setItemAsync(TOKEN_KEY, token);
  return { token, user };
}

/**
 * Verifies an OTP code during the forgot-password recovery flow.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/ValidateOTP/`
 * - **Auth & Roles:** Public (password reset flow); all roles
 * - **Params:** `profile: UniCampusProfile`, `requestId: string`, `code: string` (all required)
 * - **Success Response:** `Promise<void>` (resolves when `Table1[0].status` matches `success`/`sucess`)
 * - **Errors:** Throws generic `Error` on network failure or declined code; caught in `ForgotPasswordScreen.tsx`
 * - **Used In:** `ForgotPasswordScreen.tsx`
 *
 * @example
 * await verifyPasswordResetCode(profile, requestId, '1234');
 */
export async function verifyPasswordResetCode(profile: UniCampusProfile, requestId: string, code: string) {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/ValidateOTP/', {
      params: { userid: profile.UserID, PartnerId: profile.Partnerid, RequestId: requestId, OTPPassWord: code },
    });
    const status = parseWcfResponse(response.data)?.Table1?.[0]?.status;
    if (typeof status === 'string' && /^(sucess|success)(?:::|$)/i.test(status.trim())) return;
  } catch {
    throw new Error('Could not verify the code. Try again.');
  }
  throw new Error('The code was declined. Check it and try again.');
}

/**
 * Sets a new password after OTP verification in the forgot-password flow.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/FGTPwdChange/`
 * - **Auth & Roles:** Public (password reset flow); all roles
 * - **Params:** `profile: UniCampusProfile`, `requestId: string`, `password: string` (all required)
 * - **Success Response:** `Promise<void>` (resolves when `Table1[0].status` is `'password changed successfully'`)
 * - **Errors:** Throws `Error` on network failure or school rejection; caught in `ForgotPasswordScreen.tsx`
 * - **Used In:** `ForgotPasswordScreen.tsx`
 *
 * @example
 * await setPasswordAfterVerification(profile, requestId, newPassword);
 */
export async function setPasswordAfterVerification(profile: UniCampusProfile, requestId: string, password: string) {
  try {
    const response = await apiClient.get('/campusservice/campusservice.svc/FGTPwdChange/', {
      params: { userid: profile.UserID, PartnerId: profile.Partnerid, RequestId: requestId, newpassWord: password },
    });
    const status = parseWcfResponse(response.data)?.Table1?.[0]?.status;
    if (typeof status === 'string' && status.trim().toLowerCase() === 'password changed successfully') return;
  } catch {
    throw new Error('Could not save the password. Try again.');
  }
  throw new Error('The school declined the password change. Check your new password and try again.');
}

/**
 * Changes the password for a currently signed-in user using challenge-salted SHA-256 digests.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/IntiateLogin/` followed by `GET /campusservice/campusservice.svc/ChangeLogin/`
 * - **Auth & Roles:** Signed-in user (WCF query-param identity); Student/Parent, Teacher/Staff/Admin
 * - **Params:** `user: User`, `current: string`, `next: string` (all required)
 * - **Success Response:** `Promise<void>` (resolves when `Table1[0].status` is `'password changed successfully'`)
 * - **Errors:** Throws `Error` on network failure or invalid current password; caught in `ChangePasswordScreen.tsx`
 * - **Used In:** `ChangePasswordScreen.tsx`
 *
 * @example
 * await changeAccountPassword(user, currentPassword, newPassword);
 */
export async function changeAccountPassword(user: User, current: string, next: string) {
  const partnerId = user.partner_id || user.school_id;
  const acYearId = user.academic_year_id || '0';
  try {
    const challenge = await fetchPasswordChallenge(partnerId, user.user_id, acYearId);
    const oldDigest = SHA256(current).toString(enc.Base64);
    const newDigest = SHA256(next).toString(enc.Base64);
    const response = await apiClient.get('/campusservice/campusservice.svc/ChangeLogin/', {
      params: {
        userId: user.user_id,
        ovalsessionwithsecpwd: SHA256(challenge + oldDigest).toString(enc.Base64),
        ovalsecuredpwd: oldDigest,
        nvalsecuredpwd: newDigest,
        nvalsessionwithsecpwd: SHA256(challenge + newDigest).toString(enc.Base64),
        partnerId,
        AcYearID: acYearId,
      },
    });
    const status = parseWcfResponse(response.data)?.Table1?.[0]?.status;
    if (typeof status === 'string' && status.trim().toLowerCase() === 'password changed successfully') return;
  } catch {
    throw new Error('Could not change your password. Try again.');
  }
  throw new Error('The school declined the change. Check your current password and try again.');
}

/**
 * Clears the stored auth token from local secure storage.
 *
 * - **Method & Endpoint:** N/A (local storage cleanup)
 * - **Auth & Roles:** Authenticated sessions (all roles)
 * - **Params:** None
 * - **Success Response:** `Promise<void>`
 * - **Errors:** Swallows storage deletion errors
 * - **Used In:** `StudentDashboardScreen.tsx`, `TeacherDashboardScreen.tsx`, `ProfileScreen.tsx`
 *
 * @example
 * await logout();
 */
export async function logout(): Promise<void> {
  try {
    await Storage.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Ignore
  }
}
