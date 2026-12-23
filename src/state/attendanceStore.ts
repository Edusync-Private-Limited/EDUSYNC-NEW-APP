import { create } from 'zustand';
import type { AttendanceStudent, AttendanceStatus, Class, Section } from '../models/attendance';

interface AttendanceStore {
  // Filter state
  selectedClass: Class | null;
  selectedSection: Section | null;
  selectedDate: string;

  // Data state
  students: AttendanceStudent[];
  classes: Class[];
  sections: Section[];

  // Loading/error state
  isLoadingClasses: boolean;
  isLoadingSections: boolean;
  isLoadingStudents: boolean;
  isSubmitting: boolean;
  loadError: string | null;
  submitError: string | null;

  // Actions
  setClasses: (classes: Class[]) => void;
  setSections: (sections: Section[]) => void;
  setStudents: (students: AttendanceStudent[]) => void;
  setSelectedClass: (c: Class | null) => void;
  setSelectedSection: (s: Section | null) => void;
  setSelectedDate: (date: string) => void;
  markStudent: (studentId: string, status: AttendanceStatus) => void;
  markAll: (status: AttendanceStatus) => void;
  resetMarks: () => void;
  resetAttendanceSession: () => void;
  setLoadingClasses: (v: boolean) => void;
  setLoadingSections: (v: boolean) => void;
  setLoadingStudents: (v: boolean) => void;
  setSubmitting: (v: boolean) => void;
  setLoadError: (error: string | null) => void;
  setSubmitError: (error: string | null) => void;

  // Computed helpers
  getSummary: () => { present: number; absent: number; unmarked: number; total: number };
  canSubmit: () => boolean;
}

function todayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const useAttendanceStore = create<AttendanceStore>((set, get) => ({
  selectedClass: null,
  selectedSection: null,
  selectedDate: todayString(),
  students: [],
  classes: [],
  sections: [],
  isLoadingClasses: false,
  isLoadingSections: false,
  isLoadingStudents: false,
  isSubmitting: false,
  loadError: null,
  submitError: null,

  setClasses: (classes) => set({ classes }),
  setSections: (sections) => set({ sections }),
  setStudents: (students) => set({ students }),

  setSelectedClass: (c) =>
    set({ selectedClass: c, selectedSection: null, sections: [], students: [] }),

  setSelectedSection: (s) =>
    set({ selectedSection: s, students: [] }),

  setSelectedDate: (date) => set({ selectedDate: date }),

  markStudent: (studentId, status) =>
    set((state) => ({
      students: state.students.map((s) =>
        s.student_id === studentId ? { ...s, status } : s
      ),
    })),

  markAll: (status) =>
    set((state) => ({
      students: state.students.map((s) => ({ ...s, status })),
    })),

  resetMarks: () =>
    set((state) => ({
      students: state.students.map((s) => ({ ...s, status: 'unmarked' as AttendanceStatus })),
    })),

  resetAttendanceSession: () =>
    set({
      selectedClass: null,
      selectedSection: null,
      students: [],
      sections: [],
      loadError: null,
      submitError: null,
    }),

  setLoadingClasses: (v) => set({ isLoadingClasses: v }),
  setLoadingSections: (v) => set({ isLoadingSections: v }),
  setLoadingStudents: (v) => set({ isLoadingStudents: v }),
  setSubmitting: (v) => set({ isSubmitting: v }),
  setLoadError: (error) => set({ loadError: error }),
  setSubmitError: (error) => set({ submitError: error }),

  getSummary: () => {
    const students = get().students;
    const present = students.filter((s) => s.status === 'present').length;
    const absent = students.filter((s) => s.status === 'absent').length;
    const unmarked = students.filter((s) => s.status === 'unmarked').length;
    return { present, absent, unmarked, total: students.length };
  },

  canSubmit: () => {
    const students = get().students;
    return students.length > 0 && students.every((s) => s.status !== 'unmarked');
  },
}));
