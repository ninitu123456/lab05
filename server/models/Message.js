import mongoose from 'mongoose';

const { Schema, model } = mongoose;

export const CHAT_ROOMS = Object.freeze(['appeal', 'telemetry']);
export const CHAT_ROLES = Object.freeze(['supporter', 'moderator', 'agent']);

// Schema normalization (Exercise 2.2): structured roomId, senderUid, senderName, role + timestamps
const messageSchema = new Schema(
  {
    roomId: { type: String, required: true, enum: CHAT_ROOMS, index: true },
    senderUid: { type: String, required: true, trim: true, maxlength: 128 },
    senderName: { type: String, required: true, trim: true, maxlength: 60 },
    role: { type: String, enum: CHAT_ROLES, default: 'supporter' },
    text: { type: String, required: [true, 'text is required'], trim: true, minlength: 1, maxlength: 1000 },
  },
  { timestamps: true },
);

// Room history query: newest N messages of one room
messageSchema.index({ roomId: 1, createdAt: -1 });

export const Message = model('Message', messageSchema);