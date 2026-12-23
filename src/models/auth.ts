// TypeScript models for authentication

// --- UniCampus Generic API Models ---
export interface UniCampusProfile {
  Partnerid: string;
  UserID: string;
  PartnerName: string;
  PartnerUserId: string;
  Name: string;
  shortname: string;
  WebSiteHeaderLogo?: string;
  UserType?: string;
  RoleName?: string;
  EmployeeId?: string;
}

export interface UniCampusAcademicYear {
  AcademicYearID: string;
  FromDate: string;
  ToDate: string;
}

export interface OTPResponse {
  status: string;
  RequestId: string;
}

export interface ValidateOTPRequest {
  userid: string;
  PartnerId: string;
  RequestId: string;
  OTPPassWord: string;
}

export interface SiblingAccount {
  Fname: string;
  userid: string;
  class_name?: string;
  section_name?: string;
  class_id?: string;
  section_id?: string;
  admission_no?: string;
  school_id?: string;
  school_name?: string;
  academic_year_id?: string;
  profile_photo?: string;
  institution_logo?: string;
  is_active?: boolean;
  role?: UserRole;
  role_name?: string;
  employee_id?: string;
  teaching_class_names?: string;
}

export type UserRole = 'teacher' | 'student';

export interface User {
  user_id: string;
  name: string;
  role: UserRole;
  account_type?: string;
  school_id: string;
  partner_id?: string;
  school_name?: string;
  profile_photo?: string;
  institution_logo?: string;
  module_id?: number;
  academic_year_id?: string;
  class_id?: string;
  section_id?: string;
  class_name?: string;
  section_name?: string;
  roll_no?: string;
  admission_no?: string;
  enrollment_no?: string;
  route_id?: string;
  board_type?: string;
  employee_id?: string;
  role_name?: string;
  teaching_class_ids?: string;
  teaching_class_names?: string;
  teaching_sections?: string;
  access_modules?: string;
  mobile?: string;
  siblings?: SiblingAccount[];
  children?: SiblingAccount[];
  teacher_profiles?: SiblingAccount[];
}

export interface Session {
  token: string;
  user: User;
}
