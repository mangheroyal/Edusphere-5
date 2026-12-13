import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const portalAccounts = pgTable('portal_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  loginId: text('login_id').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull(),
  schoolId: text('school_id'),
  managerLoginId: text('manager_login_id'),
  createdByLogin: text('created_by_login'),
  passwordHash: text('password_hash').notNull(),
  active: boolean('active').notNull(),
  mustChangePassword: boolean('must_change_password').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const portalAuthSessions = pgTable('portal_auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  schoolId: text('school_id').notNull(),
  accountId: text('account_id').notNull(),
  role: text('role').notNull(),
  profileId: text('profile_id').notNull(),
  displayName: text('display_name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

export const portalSchools = pgTable('portal_schools', {
  schoolId: text('school_id').primaryKey(),
  schoolName: text('school_name').notNull(),
  address: text('address').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  principalName: text('principal_name'),
  principalLoginId: text('principal_login_id'),
  status: text('status').notNull(),
  requestedByLogin: text('requested_by_login').notNull(),
  requestedByRole: text('requested_by_role').notNull(),
  approvedByLogin: text('approved_by_login'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const portalSchoolData = pgTable('portal_school_data', {
  schoolId: text('school_id').primaryKey(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const portalAuthAttempts = pgTable('portal_auth_attempts', {
  attemptKey: text('attempt_key').primaryKey(),
  attempts: integer('attempts').notNull(),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
})

export const portalAssignments = pgTable('portal_assignments', {
  id: uuid('id').defaultRandom().primaryKey(),
  schoolId: text('school_id').notNull(),
  classId: text('class_id').notNull(),
  subjectCode: text('subject_code').notNull(),
  subjectName: text('subject_name').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  dueDate: text('due_date').notNull(),
  maxMarks: integer('max_marks'),
  attachmentUrl: text('attachment_url'),
  teacherLoginId: text('teacher_login_id').notNull(),
  teacherName: text('teacher_name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const portalFiles = pgTable('portal_files', {
  id: uuid('id').defaultRandom().primaryKey(),
  schoolId: text('school_id').notNull(),
  name: text('name').notNull(),
  contentType: text('content_type').notNull(),
  size: integer('size').notNull(),
  uploadedBy: text('uploaded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})
