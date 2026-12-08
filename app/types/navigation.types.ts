import type { NavigatorScreenParams } from '@react-navigation/native';
export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  Parent: undefined;
  LiveClassroom: { roomId: number; isTeacher: boolean };
  LessonPlayer: {
    lessonId: number;
    courseId: number;
    isCompleted?: boolean;
    isEnrolled?: boolean;
  };
};

export type AuthStackParamList = {
  Login: undefined;
  Register: { domain?: string } | undefined;
  TenantSelection: undefined;
  ForgotPassword: undefined;
  OTPVerification: {
    email: string;
    domain: string;
    type: 'email_confirm' | 'reset_password';
    password?: string;
  };
  ResetPassword: { token: string };
  ParentLink: { code?: string } | undefined;
};

export type ParentStackParamList = {
  ParentHome: undefined;
  ParentAttendance: undefined;
  ParentExams: undefined;
  ParentHomework: undefined;
  ParentExamDetail: { studentId: number; examId: number };
  ParentHomeworkDetail: { studentId: number; homeworkId: number };
  ParentNotifications: undefined;
  ParentLink: { code?: string } | undefined;
  ParentSettings: undefined;
};

export type MainTabParamList = {
  HomeTab: undefined;
  ExamsTab: NavigatorScreenParams<ExamsStackParamList> | undefined;
  ChatTab: undefined;
  ProfileTab: undefined;
};

// Stack param lists for each tab
export type CheckoutParams = {
  courseId: number;
  title?: string;
  price?: number;
  discountPrice?: number;
  currencyCode?: string;
  image?: string;
  upgrade?: boolean;
};

export type GroupFormParams = { groupId?: number; subGroupId?: number; parentGroupId?: number } | undefined;

export type HomeStackParamList = {
  Home: undefined;
  NewsDetail: { newsId: number; newsItem?: import('./news.types').NewsItem };
  EventDetail: { eventId: number };
  CoursesList: { search?: string } | undefined;
  CourseDetail: { courseId: number };
  Checkout: CheckoutParams;
  LessonPlayer: {
    lessonId: number;
    courseId: number;
    isCompleted?: boolean;
    isEnrolled?: boolean;
  };
  Homework: undefined;
  NotificationsList: undefined;
  EnrollStudent: { courseId: number; courseName?: string };
  CourseSettings: { courseId: number; courseName?: string };
  CourseStudents: { courseId?: number; courseName?: string } | undefined;
  EnrollmentRequests: { courseId?: number; courseName?: string } | undefined;
  CourseForm: { courseId?: number; courseName?: string } | undefined;
  CourseContent: { courseId: number; courseName?: string };
  SectionForm: { courseId: number; sectionId?: number };
  LessonForm: { courseId: number; sectionId: number; lessonId?: number };
  EnrollmentCodes: { courseId: number; courseName?: string };
  GroupForm: GroupFormParams;
  SendNotification: undefined;
  CreateNews: undefined;
  StoryComposer: undefined;
  Groups: undefined;
  GroupDetail: { groupId: number };
  SubGroupDetail: { subGroupId: number; subGroupName?: string; groupId: number };
  LiveSessions: undefined;
  LiveRecordings: undefined;
  CreateLive: undefined;
  HonorBoard: undefined;
  Reports: undefined;
  Accounting: undefined;
  AttendanceDetail: { groupId: number; groupName: string };
  ExamReportDetail: { examId: number; examName: string };
  MyExams: undefined;
  ExamResult: { examId: number };
  ExamTaking: { examId: number };
};

export type CoursesStackParamList = {
  CoursesList: { search?: string } | undefined;
  CourseDetail: { courseId: number };
  Checkout: CheckoutParams;
  MyCourses: undefined;
  LessonPlayer: {
    lessonId: number;
    courseId: number;
    isCompleted?: boolean;
    isEnrolled?: boolean;
  };
};

export type ChatStackParamList = {
  ChatList: undefined;
  ChatRoom: {
    groupId: number;
    groupName: string;
    membersCount?: number;
    studentId?: number;
    staffId?: number;
    staffName?: string;
    subGroupId?: number;
    chatType?: 'group' | 'staff' | 'subgroup' | 'student';
    userId?: string | null;
    photo?: string | null;
  };
};

export type NotificationsStackParamList = {
  NotificationsList: undefined;
  NotificationDetail: { notificationId: number };
};

export type ExamsStackParamList = {
  ExamsList: undefined;
  CreateExam: undefined;
  ExamTaking: { examId: number };
  ExamResult: { examId: number; studentId?: number };
  ExamStudentsResults: { examId: number; examName: string; passMark?: number | null };
  MyExams: undefined;
};

export type HomeworkStackParamList = {
  HomeworkList: undefined;
  HomeworkDetail: { homeworkId: number };
  HomeworkSubmissions: { homeworkId: number; homeworkName?: string };
  HomeworkReview: { submissionId: number; studentName?: string };
};

export type ProfileStackParamList = {
  Profile: undefined;
  EditProfile: undefined;
  Settings: undefined;
  ChangePassword: undefined;
  DeleteAccount: undefined;
  Groups: undefined;
  GroupDetail: { groupId: number };
  SubGroupDetail: { subGroupId: number; subGroupName?: string; groupId: number };
  GroupForm: GroupFormParams;
  LiveSessions: undefined;
  LiveRecordings: undefined;
  CreateLive: undefined;
  HonorBoard: undefined;
  Homework: undefined;
  Reports: undefined;
  Accounting: undefined;
  Wallet: undefined;
  MySessions: undefined;
  Sessions: undefined;
  SessionAttendance: { sessionId: number; title: string };
  AttendanceDetail: { groupId: number; groupName: string };
  ExamReportDetail: { examId: number; examName: string };
  Students: undefined;
  StudentForm: { studentId?: number } | undefined;
  StudentDetail: { studentId: number };
  StudentDevices: { studentId: number };
  StudentReport: { reportId: number };
  StudentsBulkImport: undefined;
  StaffList: undefined;
  StaffForm: { staffId?: number } | undefined;
  StaffDetail: { staffId: number };
  StaffPermissions: { staffId: number; staffName?: string };
  ExamResult: { examId: number; studentId?: number };
  StoreShop: undefined;
  StoreProduct: { productId: number };
  StoreCart: undefined;
  StoreMyOrders: undefined;
  StoreOrderDetail: { orderId: number; mine: boolean };
  StoreOrders: undefined;
  StoreProducts: undefined;
  StoreProductForm: { productId?: number } | undefined;
  StoreCategories: undefined;
  StoreSettings: undefined;
};
