import { randomUUID } from 'node:crypto';

export function createNotification(db, event) {
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO notifications (id, family_group_id, user_id, type, title, body, related_id, read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
  ).run(
    id,
    event.family_group_id || null,
    event.user_id,
    event.type || 'system',
    event.title,
    event.body || '',
    event.related_id || null,
    now,
  );
  return id;
}
