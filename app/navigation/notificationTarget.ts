import type Ionicons from '@expo/vector-icons/Ionicons';
import { NOTIFICATION_ENTITY_TYPE } from '../types/notification.types';

export type HomeRoute = { name: string; params?: object };

export function notificationRoute(entityType?: number | null, entityId?: number | null): HomeRoute | null {
  if (!entityType || !entityId) return null;
  switch (entityType) {
    case NOTIFICATION_ENTITY_TYPE.Course:
    case NOTIFICATION_ENTITY_TYPE.LessonAdded:
      return { name: 'CourseDetail', params: { courseId: entityId } };
    case NOTIFICATION_ENTITY_TYPE.ExamAssigned:
    case NOTIFICATION_ENTITY_TYPE.ExamResult:
      return { name: 'ExamTaking', params: { examId: entityId } };
    case NOTIFICATION_ENTITY_TYPE.HomeworkAssigned:
    case NOTIFICATION_ENTITY_TYPE.HomeworkResult:
      return { name: 'Homework', params: { screen: 'HomeworkDetail', params: { homeworkId: entityId }, initial: false } };
    case NOTIFICATION_ENTITY_TYPE.News:
      return { name: 'NewsDetail', params: { newsId: entityId } };
    default:
      return null;
  }
}

export function notificationIcon(entityType?: number | null): keyof typeof Ionicons.glyphMap {
  switch (entityType) {
    case NOTIFICATION_ENTITY_TYPE.Course:
      return 'book';
    case NOTIFICATION_ENTITY_TYPE.LessonAdded:
      return 'play-circle';
    case NOTIFICATION_ENTITY_TYPE.ExamAssigned:
      return 'clipboard';
    case NOTIFICATION_ENTITY_TYPE.HomeworkAssigned:
      return 'document-text';
    case NOTIFICATION_ENTITY_TYPE.ExamResult:
    case NOTIFICATION_ENTITY_TYPE.HomeworkResult:
      return 'ribbon';
    case NOTIFICATION_ENTITY_TYPE.News:
      return 'newspaper';
    default:
      return 'notifications';
  }
}
