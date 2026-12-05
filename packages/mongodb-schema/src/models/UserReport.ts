import { Schema, model, InferSchemaType } from 'mongoose'
import { IUserReport } from '../interfaces/userReportInterface'

const userReportSchema = new Schema<IUserReport>(
  {
    kind: {
      type: String,
      enum: ['bug', 'suggestion'],
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
      index: true
    },
    user: {
      _id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      username: { type: String, required: true },
      email: { type: String, required: true }
    },
    body: { type: String, required: true },
    page_url: { type: String, required: true },
    user_agent: { type: String, required: false },
    diagnostics: { type: Schema.Types.Mixed, required: false },
    staff_note: { type: String, default: '' },
    closed_at: { type: Date, required: false },
    closed_by: { type: String, required: false }
  },
  { timestamps: true }
)

userReportSchema.index({ kind: 1, status: 1, createdAt: -1 })

export const UserReport = model<IUserReport>('UserReport', userReportSchema)
export type UserReportDoc = InferSchemaType<typeof userReportSchema>
