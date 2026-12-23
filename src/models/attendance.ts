// TypeScript models for attendance

export type AttendanceStatus = 'present' | 'absent' | 'unmarked';

export interface Class {
  class_id: string;
  class_name: string;
  // Add more fields as verified from backend
}

export interface Section {
  section_id: string;
  section_name: string;
  class_id: string;
}

export interface AttendanceStudent {
  student_id: string;
  student_name: string;
  roll_number: string;
  photo_url?: string;
  status: AttendanceStatus;
  // Add more fields as verified
}

export interface AttendanceRecord {
  student_id: string;
  status: AttendanceStatus;
  // Backend field names must be verified before use
}

export interface SubmitAttendancePayload {
  // VERIFY ALL FIELD NAMES with backend before using
  class_id: string;
  section_id: string;
  date: string; // format to be verified: 'YYYY-MM-DD' or 'DD/MM/YYYY'
  records: AttendanceRecord[];
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  unmarked: number;
  total: number;
}

export interface AttendanceSubmitResponse {
  success: boolean;
  message: string;
  // Add more fields as verified from backend
}

export interface AttendanceFilters {
  class_id: string;
  section_id: string;
  date: string;
}
