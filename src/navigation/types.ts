import type { StackScreenProps } from '@react-navigation/stack';
import type { UniCampusProfile } from '../models/auth';

// ─── AUTH STACK PARAMETERS ──────────────────────────────────────────────────
export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  ForgotPassword: { profile: UniCampusProfile; academicYearId: string };
};

// ─── TEACHER / STAFF STACK PARAMETERS ───────────────────────────────────────
export type TeacherStackParamList = {
  TeacherDashboard: undefined;
  AttendanceHome: undefined;
  AttendanceMark: undefined;
  AttendanceReview: undefined;
  Students: undefined;
  StudentProfile: { studentId?: string; studentData?: any } | undefined;
  Timetable: undefined;
  Schedule: undefined;
  Examinations: undefined;
  MarksUpdate: {
    examId: string;
    examName?: string;
    classId?: string;
    sectionId?: string;
    className?: string;
    sectionName?: string;
  };
  TeacherHomework: undefined;
  Fees: undefined;
  FeePayment: { studentId: string };
  PaymentHistory: undefined;
  Messages: undefined;
  Notifications: { initialCategory?: string } | undefined;
  BusMap: { mode?: 'history' } | undefined;
  ApplyLeave: undefined;
  Analytics: undefined;
  Profile: undefined;
  ChangePassword: undefined;
  Siblings: undefined;
};

// ─── STUDENT / PARENT STACK PARAMETERS ──────────────────────────────────────
export type StudentStackParamList = {
  StudentDashboard: undefined;
  StudentAttendance: undefined;
  StudentHomework: undefined;
  Timetable: undefined;
  StudentMarks: undefined;
  TermReport: undefined;
  ChangePassword: undefined;
  StudentFees: undefined;
  StudentMessages: undefined;
  StudentNotices: undefined;
  StudentEvents: undefined;
  Notifications: { initialCategory?: string } | undefined;
  BusMap: { mode?: 'history' } | undefined;
  StudentLeave: undefined;
  StudentProfile: { studentId?: string } | undefined;
  Siblings: undefined;
  Analytics: undefined;
};

// ─── ROOT APP STACK PARAMETERS ──────────────────────────────────────────────
export type RootStackParamList = {
  Auth: undefined;
  TeacherApp: undefined;
  DriverApp: undefined;
  StudentApp: undefined;
  App: undefined; // Backwards compatible fallback
};

// Backwards-compatible combined params for any legacy imports
export type AppStackParamList = TeacherStackParamList & StudentStackParamList & {
  Dashboard: undefined;
  PaymentGateway: { url: string; title: string };
};

// ─── SCREEN PROPS HELPERS ───────────────────────────────────────────────────
export type AuthScreenProps<T extends keyof AuthStackParamList> =
  StackScreenProps<AuthStackParamList, T>;

export type TeacherScreenProps<T extends keyof TeacherStackParamList> =
  StackScreenProps<TeacherStackParamList, T>;

export type StudentScreenProps<T extends keyof StudentStackParamList> =
  StackScreenProps<StudentStackParamList, T>;

export type AppScreenProps<T extends keyof AppStackParamList> =
  StackScreenProps<AppStackParamList, T>;
