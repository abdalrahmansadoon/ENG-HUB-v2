import type { LogAction, Perm } from '../../data/types';
import type { Key } from '../../lib/i18n';
import type { EntryStatus } from '../../lib/members';

export const permKeys: Record<Perm, Key> = { content: 'permContent', tasks: 'permTasks', quizzes: 'permQuizzes', announce: 'permAnnounce', chat: 'permChat', members: 'permMembers' };
export const permHints: Record<Perm, Key> = { content: 'permContentHint', tasks: 'permTasksHint', quizzes: 'permQuizzesHint', announce: 'permAnnounceHint', chat: 'permChatHint', members: 'permMembersHint' };
export const statusKeys: Record<EntryStatus, Key> = { pending: 'stPending', outside: 'stOutside', active: 'stActive', suspended: 'stSuspended' };
export const logKeys: Record<LogAction, Key> = {
  'member.activate': 'lgMemberActivate', 'member.suspend': 'lgMemberSuspend', 'member.remove': 'lgMemberRemove', 'staff.save': 'lgStaffSave', 'staff.remove': 'lgStaffRemove',
  'access.on': 'lgAccessOn', 'access.off': 'lgAccessOff', 'subject.save': 'lgSubjectSave', 'subject.delete': 'lgSubjectDelete', 'item.save': 'lgItemSave', 'item.delete': 'lgItemDelete',
  'task.save': 'lgTaskSave', 'task.delete': 'lgTaskDelete', 'task.review': 'lgTaskReview', 'quiz.save': 'lgQuizSave', 'quiz.publish': 'lgQuizPublish', 'quiz.unpublish': 'lgQuizUnpublish',
  'quiz.delete': 'lgQuizDelete', 'quiz.grade': 'lgQuizGrade', 'announce.save': 'lgAnnounceSave', 'announce.delete': 'lgAnnounceDelete', 'chat.lock': 'lgChatLock',
  'chat.unlock': 'lgChatUnlock', 'chat.mute': 'lgChatMute', 'chat.unmute': 'lgChatUnmute', 'chat.delete': 'lgChatDelete', 'report.resolve': 'lgReportResolve',
};
