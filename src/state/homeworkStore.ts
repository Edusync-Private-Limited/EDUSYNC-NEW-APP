import { create } from 'zustand';

export interface Attachment {
  name: string;
  size: string;
  type: 'pdf' | 'image' | 'doc';
  url?: string;
}

export interface StudentSubmission {
  id: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  submittedAt: string;
  fileName: string;
  fileSize: string;
  status: 'Submitted' | 'Reviewed' | 'Graded';
  grade?: string;
  teacherRemarks?: string;
}

export interface HomeworkItem {
  id: string;
  subject: string;
  title: string;
  description: string;
  assignedDate: string;
  dueDate: string;
  teacher: string;
  targetClass: string;
  isCompleted: boolean;
  tagColor: string;
  attachments: Attachment[];
  submissions: StudentSubmission[];
  raw?: any;
}

const INITIAL_HOMEWORK: HomeworkItem[] = [];

interface HomeworkStore {
  homeworkList: HomeworkItem[];
  setHomeworkList: (items: HomeworkItem[]) => void;
  addHomework: (item: Omit<HomeworkItem, 'id' | 'submissions' | 'isCompleted'>) => void;
  deleteHomework: (id: string) => void;
  toggleCompletion: (id: string) => void;
  submitHomeworkSolution: (
    homeworkId: string,
    submission: { studentName: string; rollNo: string; fileName: string; fileSize: string; studentId?: string }
  ) => void;
}

export const useHomeworkStore = create<HomeworkStore>((set) => ({
  homeworkList: INITIAL_HOMEWORK,

  setHomeworkList: (homeworkList) => set({ homeworkList }),

  addHomework: (item) => {
    const newItem: HomeworkItem = {
      ...item,
      id: `hw-${Date.now()}`,
      isCompleted: false,
      submissions: [],
    };
    set((state) => ({
      homeworkList: [newItem, ...state.homeworkList],
    }));
  },

  deleteHomework: (id) => {
    set((state) => ({
      homeworkList: state.homeworkList.filter((h) => h.id !== id),
    }));
  },

  toggleCompletion: (id) => {
    set((state) => ({
      homeworkList: state.homeworkList.map((h) =>
        h.id === id ? { ...h, isCompleted: !h.isCompleted } : h
      ),
    }));
  },

  submitHomeworkSolution: (homeworkId, submission) => {
    const newSubmission: StudentSubmission = {
      id: `sub-${Date.now()}`,
      studentId: submission.studentId || 'std',
      studentName: submission.studentName,
      rollNo: submission.rollNo,
      submittedAt: 'Just now',
      fileName: submission.fileName,
      fileSize: submission.fileSize,
      status: 'Submitted',
    };

    set((state) => ({
      homeworkList: state.homeworkList.map((h) => {
        if (h.id === homeworkId) {
          return {
            ...h,
            isCompleted: true,
            submissions: [newSubmission, ...h.submissions.filter((s) => s.studentName !== submission.studentName)],
          };
        }
        return h;
      }),
    }));
  },
}));
