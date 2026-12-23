export type MessageRow = {
  id: string;
  /** A topic's heading in the forum; null elsewhere. */
  title?: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  threadParentId: string | null;
  authorId: string;
  author: { id: string; name: string | null; image: string | null };
  reactions: { emoji: string; userId: string }[];
  _count: { threadReplies: number };
  isAi?: boolean;
  attachments?: { id: string; key: string; name: string; mimeType: string; size: number }[];
};

type Dates = { createdAt: Date; updatedAt: Date; editedAt: Date | null; deletedAt: Date | null };
export function toRow<T extends Dates>(m: T) {
  return { ...m, createdAt: m.createdAt.toISOString(), updatedAt: m.updatedAt.toISOString(), editedAt: m.editedAt?.toISOString() ?? null, deletedAt: m.deletedAt?.toISOString() ?? null };
}
