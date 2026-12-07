export const STUDENT_REPORT_AI_STATUS = { None: 0, Pending: 1, Done: 2, Failed: 3 } as const;
export type StudentReportAiStatus = (typeof STUDENT_REPORT_AI_STATUS)[keyof typeof STUDENT_REPORT_AI_STATUS];

export const STUDENT_REPORT_KIND = { Manual: 0, Weekly: 1 } as const;
export type StudentReportKind = (typeof STUDENT_REPORT_KIND)[keyof typeof STUDENT_REPORT_KIND];

export const REPORT_EXAM_RESULT = { Pass: 'Pass', Fail: 'Fail', Pending: 'Pending' } as const;
export type ReportExamResult = (typeof REPORT_EXAM_RESULT)[keyof typeof REPORT_EXAM_RESULT];

export const REPORT_HOMEWORK_STATUS = { Graded: 'Graded', Submitted: 'Submitted', Missing: 'Missing', Open: 'Open' } as const;
export type ReportHomeworkStatus = (typeof REPORT_HOMEWORK_STATUS)[keyof typeof REPORT_HOMEWORK_STATUS];

export const REPORT_TREND = { Up: 'Up', Down: 'Down', Stable: 'Stable' } as const;
export type ReportTrend = (typeof REPORT_TREND)[keyof typeof REPORT_TREND];

export const REPORT_ATTENDANCE_STATUS = { Late: 2, Absent: 3 } as const;
export type ReportAttendanceStatus = (typeof REPORT_ATTENDANCE_STATUS)[keyof typeof REPORT_ATTENDANCE_STATUS];

export const MAX_REPORTS_PER_STUDENT = 10;
export const MAX_REPORT_MISTAKES = 20;

export interface StudentReportMistake {
  examId: number;
  examTitle: string;
  question: string;
  studentAnswer: string[];
  correctAnswer: string[];
}
export const REPORT_POLL_INTERVAL_MS = 5000;
export const REPORT_MAX_POLLS = 120;

export const REPORT_PERIOD_PRESETS = [
  { days: 7, key: 'studentReport.lastWeek' },
  { days: 30, key: 'studentReport.lastMonth' },
  { days: 90, key: 'studentReport.last3Months' },
] as const;

export interface StudentReportExamRow {
  examId: number;
  title: string;
  date: string;
  score: number;
  max: number;
  percent: number;
  classAverage: number | null;
  status: ReportExamResult;
}

export interface StudentReportHomeworkRow {
  homeworkId: number;
  title: string;
  dueDate: string | null;
  status: ReportHomeworkStatus;
  percent: number | null;
  late: boolean;
}

export interface StudentReportData {
  studentName: string;
  exams: {
    taken: number;
    missed: number;
    average: number | null;
    passed: number;
    failed: number;
    pending: number;
    trend: ReportTrend | null;
    weakest: StudentReportExamRow[];
    strongest: StudentReportExamRow[];
    items: StudentReportExamRow[];
    missedItems: { examId: number; title: string; date: string }[];
    mistakes?: StudentReportMistake[] | null;
  };
  homework: {
    assigned: number;
    submitted: number;
    graded: number;
    missing: number;
    late: number;
    average: number | null;
    items: StudentReportHomeworkRow[];
  };
  attendance: {
    recorded: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    rate: number | null;
    absences: { title: string; date: string; status: ReportAttendanceStatus }[];
  };
  courses: { courseId: number; course: string; completed: number; total: number; lastAccess: string | null }[];
}

export interface StudentReportAi {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  studentMessage: string;
  guardianMessage: string;
}

export interface StudentReportPrevious {
  from: string;
  to: string;
  examAverage: number | null;
  homeworkSubmitted: number;
  homeworkAssigned: number;
  attendanceRate: number | null;
}

export interface StudentReportListItem {
  id: number;
  kind: StudentReportKind;
  from: string;
  to: string;
  createdAt: string;
  aiStatus: StudentReportAiStatus;
}

export interface StudentReport extends StudentReportListItem {
  studentId: number;
  data: StudentReportData;
  ai: StudentReportAi | null;
  previous: StudentReportPrevious | null;
}

export interface CreateStudentReport {
  from: string;
  to: string;
  withAi: boolean;
}
