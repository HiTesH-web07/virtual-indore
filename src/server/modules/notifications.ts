import { randomUUID } from 'node:crypto';
import { db } from '../db/database.js';

export function notify(userId: string, type: string, title: string, body: string): void {
  db.prepare('INSERT INTO notifications (id,user_id,type,title,body,is_read,created_at) VALUES (?,?,?,?,?,0,?)')
    .run(randomUUID(), userId, type, title, body, new Date().toISOString());
}
