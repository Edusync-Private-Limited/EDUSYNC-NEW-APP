import { create } from 'zustand';
import * as Storage from '../utils/storage';
import { TOKEN_KEY } from '../api/client';
import { fetchUserProfile, type UserProfileDetails } from '../api/profile';
import { fetchAcademicYear } from '../api/auth';
import { useHomeworkStore } from './homeworkStore';
import type { User, Session, SiblingAccount } from '../models/auth';

const USER_KEY = 'unicampus_user_profile';
const ACCESS_REFRESH_INTERVAL_MS = 60_000;
let lastAccessRefresh: { key: string; at: number } | null = null;
const accessRefreshRequests = new Map<string, Promise<void>>();

interface AuthStore {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;

  // Actions
  setSession: (session: Session) => void;
  updateUser: (partialUser: Partial<User>) => void;
  switchActiveStudent: (sibling: SiblingAccount) => Promise<void>;
  clearSession: () => void;
  setLoading: (loading: boolean) => void;
  initializeAuth: () => Promise<void>;
  refreshUserAccess: (force?: boolean) => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,

  setSession: (session: Session) => {
    Storage.setItemAsync(TOKEN_KEY, session.token);
    Storage.setItemAsync(USER_KEY, JSON.stringify(session.user));
    set({
      user: session.user,
      token: session.token,
      isAuthenticated: true,
    });
  },

  updateUser: (partialUser: Partial<User>) => {
    const currentUser = get().user;
    if (!currentUser) return;
    const updated = { ...currentUser, ...partialUser };
    Storage.setItemAsync(USER_KEY, JSON.stringify(updated));
    set({ user: updated });
  },

  switchActiveStudent: async (sibling: SiblingAccount) => {
    const currentUser = get().user;
    if (!currentUser) return;

    try {
      set({ isLoading: true });

      // 1. Snapshot previous active account so they remain switchable
      const previousActiveAccount: SiblingAccount = {
        Fname: currentUser.name,
        userid: currentUser.user_id,
        school_id: currentUser.school_id,
        school_name: currentUser.school_name,
        academic_year_id: currentUser.academic_year_id,
        class_id: currentUser.class_id,
        section_id: currentUser.section_id,
        class_name: currentUser.class_name,
        section_name: currentUser.section_name,
        admission_no: currentUser.admission_no || currentUser.enrollment_no || currentUser.user_id,
        profile_photo: currentUser.profile_photo,
        institution_logo: currentUser.institution_logo,
        is_active: false,
        role: currentUser.role,
        role_name: currentUser.role_name,
        employee_id: currentUser.employee_id,
        teaching_class_names: currentUser.teaching_class_names,
      };

      // 2. Resolve target school ID and academic year ID
      const targetSchoolId = sibling.school_id || currentUser.school_id;
      const targetSchoolName = sibling.school_name || currentUser.school_name;
      let targetAcademicYearId = sibling.academic_year_id || currentUser.academic_year_id || '';

      if (!targetAcademicYearId || (sibling.school_id && sibling.school_id !== currentUser.school_id)) {
        try {
          const ac = await fetchAcademicYear(targetSchoolId);
          if (ac?.AcademicYearID) {
            targetAcademicYearId = ac.AcademicYearID.toString();
          }
        } catch (_) {}
      }

      // 3. Invalidate student stores / caches before populating new data
      try {
        useHomeworkStore.getState().setHomeworkList([]);
      } catch (_) {}

      // 4. Enrich profile for the target account using existing API (GetUserProfile)
      let p: UserProfileDetails | null = null;
      let profileSiblings: SiblingAccount[] = [];
      let profileChildren: SiblingAccount[] = [];
      try {
        const result = await fetchUserProfile(
          sibling.userid,
          targetSchoolId,
          targetAcademicYearId
        );
        if (result.profile) {
          p = result.profile;
        }
        if (result.siblings) {
          profileSiblings = result.siblings;
        }
        if (result.children) {
          profileChildren = result.children;
        }
      } catch (_) {}

      // 5. Determine whether the target account is a Teacher or Student
      const isTargetTeacher =
        sibling.role === 'teacher' ||
        (sibling.role_name && sibling.role_name.toLowerCase().includes('teacher')) ||
        !!p?.TeachingClassIds ||
        !!p?.EmployeeId ||
        (p?.RoleName && p.RoleName.toLowerCase() !== 'student');

      const targetRole: 'teacher' | 'student' = isTargetTeacher ? 'teacher' : 'student';
      const targetModuleId = isTargetTeacher ? 6 : 0; // MODULE=6 for teacher, 0 for student (matching old app)

      // 6. Gather and maintain switchable accounts
      const targetUserId = sibling.userid.trim().toLowerCase();

      const allKnownStudents = [
        ...(currentUser.role === 'student' ? [previousActiveAccount] : []),
        ...(currentUser.siblings || []),
        ...(currentUser.children || []),
        ...profileSiblings,
        ...profileChildren,
      ];
      const newSiblingsList = allKnownStudents.filter(
        (item, index, self) =>
          item.userid &&
          item.userid.trim().toLowerCase() !== targetUserId &&
          item.role !== 'teacher' &&
          self.findIndex(s => s.userid.trim().toLowerCase() === item.userid.trim().toLowerCase()) === index
      );

      const allKnownTeachers = [
        ...(currentUser.role === 'teacher' ? [previousActiveAccount] : []),
        ...(currentUser.teacher_profiles || []),
      ];
      const newTeacherList = allKnownTeachers.filter(
        (item, index, self) =>
          item.userid &&
          item.userid.trim().toLowerCase() !== targetUserId &&
          self.findIndex(t => t.userid.trim().toLowerCase() === item.userid.trim().toLowerCase()) === index
      );

      const updatedUser: User = {
        ...currentUser,
        user_id: sibling.userid,
        name: p?.Name || sibling.Fname || currentUser.name,
        role: targetRole,
        account_type: undefined,
        module_id: targetModuleId,
        school_id: targetSchoolId,
        partner_id: targetSchoolId,
        school_name: targetSchoolName,
        academic_year_id: targetAcademicYearId,
        admission_no: isTargetTeacher ? undefined : (p?.AdmissionNo || p?.EnrollNo || sibling.admission_no || sibling.userid),
        enrollment_no: isTargetTeacher ? undefined : (p?.EnrollNo || sibling.admission_no || sibling.userid),
        class_id: isTargetTeacher ? undefined : (p?.ClassId || sibling.class_id || ''),
        section_id: isTargetTeacher ? undefined : (p?.SectionId || sibling.section_id || ''),
        class_name: isTargetTeacher ? undefined : (p?.ClassName || sibling.class_name || ''),
        section_name: isTargetTeacher ? undefined : (p?.SectionName || sibling.section_name || ''),
        route_id: isTargetTeacher ? undefined : (p?.RouteID || ''),
        board_type: p?.boardtype || currentUser.board_type,
        profile_photo: p?.PhotoPath || sibling.profile_photo || currentUser.profile_photo,
        institution_logo: sibling.institution_logo || (targetSchoolId === currentUser.school_id ? currentUser.institution_logo : undefined),
        employee_id: isTargetTeacher ? (p?.EmployeeId || sibling.employee_id || sibling.userid) : undefined,
        role_name: isTargetTeacher ? (p?.RoleName || sibling.role_name || 'Teacher') : 'Student',
        teaching_class_ids: isTargetTeacher ? (p?.TeachingClassIds || currentUser.teaching_class_ids) : undefined,
        teaching_class_names: isTargetTeacher ? (p?.TeachingClassNames || currentUser.teaching_class_names) : undefined,
        teaching_sections: isTargetTeacher ? (p?.teachingsections || currentUser.teaching_sections) : undefined,
        access_modules: p?.AccessModules,
        mobile: p?.MobileNo || currentUser.mobile,
        siblings: newSiblingsList,
        children: [],
        teacher_profiles: newTeacherList,
      };

      await Storage.setItemAsync(USER_KEY, JSON.stringify(updatedUser));
      set({ user: updatedUser, isLoading: false });
    } catch {
      // Invalidate stores in fallback path as well
      try {
        useHomeworkStore.getState().setHomeworkList([]);
      } catch (_) {}

      // Fallback switch
      const isTargetTeacherFallback =
        sibling.role === 'teacher' ||
        (sibling.role_name && sibling.role_name.toLowerCase().includes('teacher'));

      const targetUserId = sibling.userid.trim().toLowerCase();
      const previousActiveAccount: SiblingAccount = {
        Fname: currentUser.name,
        userid: currentUser.user_id,
        school_id: currentUser.school_id,
        school_name: currentUser.school_name,
        academic_year_id: currentUser.academic_year_id,
        class_id: currentUser.class_id,
        section_id: currentUser.section_id,
        class_name: currentUser.class_name,
        section_name: currentUser.section_name,
        admission_no: currentUser.admission_no || currentUser.enrollment_no || currentUser.user_id,
        profile_photo: currentUser.profile_photo,
        institution_logo: currentUser.institution_logo,
        is_active: false,
        role: currentUser.role,
        role_name: currentUser.role_name,
        employee_id: currentUser.employee_id,
        teaching_class_names: currentUser.teaching_class_names,
      };

      const allKnownStudents = [
        ...(currentUser.role === 'student' ? [previousActiveAccount] : []),
        ...(currentUser.siblings || []),
        ...(currentUser.children || []),
      ];
      const newSiblingsList = allKnownStudents.filter(
        (item, index, self) =>
          item.userid &&
          item.userid.trim().toLowerCase() !== targetUserId &&
          item.role !== 'teacher' &&
          self.findIndex(s => s.userid.trim().toLowerCase() === item.userid.trim().toLowerCase()) === index
      );

      const allKnownTeachers = [
        ...(currentUser.role === 'teacher' ? [previousActiveAccount] : []),
        ...(currentUser.teacher_profiles || []),
      ];
      const newTeacherList = allKnownTeachers.filter(
        (item, index, self) =>
          item.userid &&
          item.userid.trim().toLowerCase() !== targetUserId &&
          self.findIndex(t => t.userid.trim().toLowerCase() === item.userid.trim().toLowerCase()) === index
      );

      const updatedUser: User = {
        ...currentUser,
        user_id: sibling.userid,
        name: sibling.Fname || currentUser.name,
        role: isTargetTeacherFallback ? 'teacher' : 'student',
        account_type: undefined,
        access_modules: undefined,
        route_id: undefined,
        partner_id: sibling.school_id || currentUser.school_id,
        module_id: isTargetTeacherFallback ? 6 : 0,
        school_id: sibling.school_id || currentUser.school_id,
        school_name: sibling.school_name || currentUser.school_name,
        institution_logo: sibling.institution_logo || (sibling.school_id === currentUser.school_id ? currentUser.institution_logo : undefined),
        academic_year_id: sibling.academic_year_id || currentUser.academic_year_id,
        admission_no: isTargetTeacherFallback ? undefined : (sibling.admission_no || sibling.userid),
        enrollment_no: isTargetTeacherFallback ? undefined : (sibling.admission_no || sibling.userid),
        class_id: isTargetTeacherFallback ? undefined : (sibling.class_id || ''),
        section_id: isTargetTeacherFallback ? undefined : (sibling.section_id || ''),
        class_name: isTargetTeacherFallback ? undefined : (sibling.class_name || ''),
        section_name: isTargetTeacherFallback ? undefined : (sibling.section_name || ''),
        employee_id: isTargetTeacherFallback ? (sibling.employee_id || sibling.userid) : undefined,
        role_name: isTargetTeacherFallback ? (sibling.role_name || 'Teacher') : 'Student',
        siblings: newSiblingsList,
        children: [],
        teacher_profiles: newTeacherList,
      };
      await Storage.setItemAsync(USER_KEY, JSON.stringify(updatedUser));
      set({ user: updatedUser, isLoading: false });
    }
  },

  clearSession: async () => {
    lastAccessRefresh = null;
    accessRefreshRequests.clear();
    try {
      await Storage.deleteItemAsync(TOKEN_KEY);
      await Storage.deleteItemAsync(USER_KEY);
    } catch {
      // Ignore
    }
    set({ user: null, token: null, isAuthenticated: false });
  },

  setLoading: (loading: boolean) => set({ isLoading: loading }),

  // Call this on app startup to restore session if token exists
  initializeAuth: async () => {
    try {
      set({ isLoading: true });
      const token = await Storage.getItemAsync(TOKEN_KEY);
      const userStr = await Storage.getItemAsync(USER_KEY);

      if (!token) {
        set({ isLoading: false, isAuthenticated: false, user: null });
        return;
      }

      let parsedUser: User | null = null;
      if (userStr) {
        try {
          parsedUser = JSON.parse(userStr);
        } catch {}
      }

      set({
        token,
        user: parsedUser,
        isAuthenticated: true,
        isLoading: false,
      });

      // Background refresh of user profile and module permissions
      if (parsedUser?.user_id) {
        get().refreshUserAccess().catch(() => {});
      }
    } catch {
      set({ isLoading: false, isAuthenticated: false, user: null });
    }
  },

  refreshUserAccess: async (force = false) => {
    const currentUser = get().user;
    if (!currentUser || !currentUser.user_id) return;
    const key = `${currentUser.user_id}|${currentUser.school_id}|${currentUser.academic_year_id}`;
    const pending = accessRefreshRequests.get(key);
    if (pending) return pending;
    if (!force && lastAccessRefresh?.key === key && Date.now() - lastAccessRefresh.at < ACCESS_REFRESH_INTERVAL_MS) return;
    const request = (async () => {
    try {
      const partnerId = currentUser.school_id || currentUser.partner_id || '0';
      const academicId = currentUser.academic_year_id || '0';
      const result = await fetchUserProfile(currentUser.user_id, partnerId, academicId);
      if (result?.profile && get().user?.user_id === currentUser.user_id && get().user?.school_id === currentUser.school_id) {
        const p = result.profile;
          const newAccess = currentUser.role === 'teacher'
            ? p.AccessModules?.trim() || currentUser.access_modules
            : p.AccessModules !== undefined ? p.AccessModules : currentUser.access_modules;
        const newClassId = p.ClassId || currentUser.class_id;
        const newSectionId = p.SectionId || currentUser.section_id;
        const newClassName = p.ClassName || currentUser.class_name;
        const newSectionName = p.SectionName || currentUser.section_name;

        // Only update user state if values actually changed to avoid re-render loops
        const hasChanged =
          newAccess !== currentUser.access_modules ||
          newClassId !== currentUser.class_id ||
          newSectionId !== currentUser.section_id ||
          newClassName !== currentUser.class_name ||
          newSectionName !== currentUser.section_name;

        if (hasChanged) {
          get().updateUser({
            access_modules: newAccess,
            class_id: newClassId,
            section_id: newSectionId,
            class_name: newClassName,
            section_name: newSectionName,
          });
        }
        lastAccessRefresh = { key, at: Date.now() };
      }
    } catch (e) {
      console.warn('refreshUserAccess non-fatal error:', e);
    }
    })();
    accessRefreshRequests.set(key, request);
    try { await request; } finally { accessRefreshRequests.delete(key); }
  },
}));
