import { sql } from 'drizzle-orm';
import {
  index,
  text,
  pgTable,
  serial,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table - mandatory for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: text("sid").primaryKey(),
    sess: text("sess").notNull(), // JSON 문자열로 저장
    expire: integer("expire").notNull(), // Unix timestamp
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table - supports both Replit Auth and offline auth
export const users = pgTable("users", {
  id: text("id").primaryKey(), // UUID 문자열로 저장
  email: text("email").unique(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  profileImageUrl: text("profile_image_url"),
  username: text("username").unique(), // 오프라인 인증용
  password: text("password"), // 오프라인 인증용 (해시된 비밀번호)
  createdAt: integer("created_at"), // Unix timestamp
  updatedAt: integer("updated_at"), // Unix timestamp
});

// Error reports table
export const errors = pgTable("errors", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  priority: text("priority").notNull().default("보통"),
  system: text("system").notNull(),
  status: text("status").notNull().default("접수됨"),
  browser: text("browser"),
  os: text("os"),
  platform: text("platform"),
  screenResolution: text("screen_resolution"),
  attachments: text("attachments"), // JSON 배열 문자열로 저장
  originalNames: text("original_names"), // 원본 파일명들 JSON 배열로 저장
  processingNote: text("processing_note"), // 처리 내용
  reporterId: text("reporter_id").notNull(),
  createdAt: integer("created_at"), // Unix timestamp
  updatedAt: integer("updated_at"), // Unix timestamp
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertErrorSchema = createInsertSchema(errors).omit({
  id: true,
});

export const updateErrorSchema = insertErrorSchema.partial();

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;
export type InsertError = z.infer<typeof insertErrorSchema>;
export type UpdateError = z.infer<typeof updateErrorSchema>;
export type Error = typeof errors.$inferSelect;

// 분석 결과 테이블
export const analysisResults = pgTable("analysis_results", {
  id: serial("id").primaryKey(),
  analysisType: text("analysis_type").notNull(), // trend, prediction, pattern
  period: text("period").notNull(), // daily, weekly, monthly
  data: text("data").notNull(), // JSON 문자열로 저장된 분석 결과 데이터
  metadata: text("metadata"), // JSON 문자열로 저장된 분석 메타데이터
  createdAt: integer("created_at"), // Unix timestamp
});

export const insertAnalysisResultSchema = createInsertSchema(analysisResults);
export type InsertAnalysisResult = z.infer<typeof insertAnalysisResultSchema>;
export type AnalysisResult = typeof analysisResults.$inferSelect;

// Type interfaces for API responses
export interface ErrorStatsResponse {
  newErrors: number;
  inProgress: number;
  completed: number;
  onHold: number;
}

export interface ErrorListResponse {
  errors: Error[];
  total: number;
}

export interface WeeklyStatsResponse {
  week: string;
  errors: number;
  resolved: number;
}

export interface CategoryStatsResponse {
  category: string;
  count: number;
}