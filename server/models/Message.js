import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// Homework 3 dual rooms: Community Appeal Hub + "Hẹn Hò Nhưng Không Yêu"
export const CHAT_ROOMS = Object.freeze(['appeal', 'henho']);
export const CHAT_ROLES = Object.freeze(['supporter', 'moderator', 'agent']);

// Defense in depth: strip control + invisible/bidi characters before validation & storage
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
function cleanText(value) {
  return [...String(value ?? '')]
    .filter((ch) => {
      const c = ch.charCodeAt(0);
      return c === 9 || c === 10 || (c >= 32 && c !== 127);
    })
    .join('')
    .replace(INVISIBLE, '');
}

// Schema normalization (Exercise 2.2): structured roomId, senderUid, senderName, role + timestamps
const messageSchema = new Schema(
  {
    roomId: { type: String, required: true, enum: CHAT_ROOMS, index: true },
    senderUid: { type: String, required: true, trim: true, maxlength: 128 },
    senderName: { type: String, required: true, set: cleanText, trim: true, maxlength: 60 },
    role: { type: String, enum: CHAT_ROLES, default: 'supporter' },
    text: { type: String, required: [true, 'text is required'], set: cleanText, trim: true, minlength: 1, maxlength: 1000 },
  },
  { timestamps: true },
);

// Room history query: newest N messages of one room
messageSchema.index({ roomId: 1, createdAt: -1 });

export const Message = model('Message', messageSchema);