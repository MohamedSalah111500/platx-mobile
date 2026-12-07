import apiClient from './client';
import { STUDENT_REPORT_URLS } from './endpoints';
import type { CreateStudentReport, StudentReport, StudentReportListItem } from '../../types/studentReport.types';

export const studentReportsApi = {
  list: async (studentId: number, size: number): Promise<StudentReportListItem[]> =>
    (await apiClient.get<{ items: StudentReportListItem[] }>(STUDENT_REPORT_URLS.STUDENT(studentId), { params: { page: 1, size } })).data.items,
  create: async (studentId: number, request: CreateStudentReport): Promise<StudentReport> =>
    (await apiClient.post<StudentReport>(STUDENT_REPORT_URLS.STUDENT(studentId), request)).data,
  get: async (id: number): Promise<StudentReport> => (await apiClient.get<StudentReport>(STUDENT_REPORT_URLS.ITEM(id))).data,
  poll: async (id: number): Promise<StudentReport> =>
    (await apiClient.get<StudentReport>(STUDENT_REPORT_URLS.ITEM(id), { silent: true })).data,
  analyze: async (id: number): Promise<StudentReport> => (await apiClient.post<StudentReport>(STUDENT_REPORT_URLS.ANALYZE(id), {})).data,
  remove: async (id: number): Promise<void> => {
    await apiClient.delete(STUDENT_REPORT_URLS.ITEM(id));
  },
  sendToWhatsApp: async (id: number): Promise<void> => {
    await apiClient.post(STUDENT_REPORT_URLS.SEND_WHATSAPP(id), {});
  },
  sendToChat: async (id: number): Promise<void> => {
    await apiClient.post(STUDENT_REPORT_URLS.SEND_CHAT(id), {});
  },
};
