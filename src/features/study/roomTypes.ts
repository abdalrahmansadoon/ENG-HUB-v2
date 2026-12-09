export interface Room { id: string; name: string; subjectId: string; createdBy: string; createdByName: string; focusMin: number; startedAt: number | null; endsAt: number | null; createdAt: number }
export interface RoomPerson { id: string; name: string; joinedAt: number }
export interface RoomMessage { id: string; uid: string; name: string; text: string; createdAt: number }
/** الغرفة تختفي من القائمة بعد 12 ساعة، حتى لا تتراكم */
export const ROOM_LIFE = 12 * 3600_000;
