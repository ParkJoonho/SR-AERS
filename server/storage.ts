import {
  users,
  errors,
  analysisResults,
  type User,
  type UpsertUser,
  type InsertError,
  type UpdateError,
  type Error,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, or, like, count, sql, gte, isNotNull, ne, isNull } from "drizzle-orm";

export interface IStorage {
  // User operations - supports both Replit Auth and offline auth
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername?(username: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Error operations
  createError(error: InsertError): Promise<Error>;
  getErrors(options?: {
    search?: string;
    status?: string;
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<{ errors: Error[]; total: number }>;
  getError(id: number): Promise<Error | undefined>;
  updateError(id: number, updates: UpdateError): Promise<Error | undefined>;
  deleteError(id: number): Promise<boolean>;
  getErrorStats(): Promise<{
    newErrors: number;
    inProgress: number;
    completed: number;
    onHold: number;
  }>;
  getWeeklyStats(): Promise<Array<{ week: string; errors: number; resolved: number }>>;
  getCategoryStats(): Promise<Array<{ category: string; count: number }>>;
  
  // Analytics methods
  getTotalErrorCount(): Promise<number>;
  getResolvedErrorCount(): Promise<number>;
  getSystemDistribution(): Promise<Array<{ system: string; count: number }>>;
  saveAnalysisResult(data: {
    analysisType: string;
    period: string;
    data: any;
    metadata?: any;
  }): Promise<void>;
  
  // Raw query method for complex analytics
  query(sql: string): Promise<any[]>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    // SQLite에서는 날짜를 Unix timestamp로 저장
    const now = Math.floor(Date.now() / 1000);
    
    const [user] = await db
      .insert(users)
      .values({
        ...userData,
        createdAt: userData.createdAt || now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: now,
        },
      })
      .returning();
    return user;
  }

  // Error operations
  async createError(error: InsertError): Promise<Error> {
    const [newError] = await db.insert(errors).values(error).returning();
    return newError;
  }

  async getErrors(options: {
    search?: string;
    status?: string;
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<{ errors: Error[]; total: number }> {
    const { search, status, limit = 20, offset = 0, startDate, endDate } = options;

    let whereConditions = [];
    
    if (search) {
      whereConditions.push(
        or(
          like(errors.title, `%${search}%`),
          like(errors.content, `%${search}%`)
        )
      );
    }
    
    if (status && status !== "모든 상태") {
      whereConditions.push(eq(errors.status, status));
    }
    
    // 날짜 범위 필터링 추가
    if (startDate) {
      const startTimestamp = Math.floor(new Date(startDate).getTime() / 1000);
      whereConditions.push(gte(errors.createdAt, startTimestamp));
    }
    
    if (endDate) {
      // 종료일의 23:59:59까지 포함하기 위해 하루를 더하고 1초를 뺌
      const endTimestamp = Math.floor(new Date(endDate).getTime() / 1000) + 86400 - 1;
      whereConditions.push(sql`${errors.createdAt} <= ${endTimestamp}`);
    }

    const whereClause = whereConditions.length > 0 ? and(...whereConditions) : undefined;

    const [errorResults, totalResults] = await Promise.all([
      db.select().from(errors)
        .where(whereClause)
        .orderBy(desc(errors.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(errors).where(whereClause)
    ]);

    return {
      errors: errorResults,
      total: totalResults[0].count
    };
  }

  async getError(id: number): Promise<Error | undefined> {
    const [error] = await db.select().from(errors).where(eq(errors.id, id));
    return error;
  }

  async updateError(id: number, updates: UpdateError): Promise<Error | undefined> {
    const now = Math.floor(Date.now() / 1000);
    const [updatedError] = await db
      .update(errors)
      .set({ ...updates, updatedAt: now })
      .where(eq(errors.id, id))
      .returning();
    return updatedError;
  }

  async deleteError(id: number): Promise<boolean> {
    const result = await db.delete(errors).where(eq(errors.id, id)).returning();
    return result.length > 0;
  }

  async getErrorStats(): Promise<{
    newErrors: number;
    inProgress: number;
    completed: number;
    onHold: number;
  }> {
    const stats = await db
      .select({
        status: errors.status,
        count: count()
      })
      .from(errors)
      .groupBy(errors.status);

    const result = {
      newErrors: 0,
      inProgress: 0,
      completed: 0,
      onHold: 0
    };

    stats.forEach(stat => {
      switch (stat.status) {
        case "접수됨":
          result.newErrors = stat.count;
          break;
        case "처리중":
          result.inProgress = stat.count;
          break;
        case "완료":
          result.completed = stat.count;
          break;
        case "보류":
          result.onHold = stat.count;
          break;
      }
    });

    return result;
  }

  async getWeeklyStats(): Promise<Array<{ week: string; errors: number; resolved: number }>> {
    // 간단한 접근방식으로 변경: 실제 데이터를 주차별로 그룹화
    const now = new Date();
    const sevenWeeksAgo = new Date(now.getTime() - 7 * 7 * 24 * 60 * 60 * 1000);
    
    // 모든 오류를 조회하여 JavaScript에서 처리
    // createdAt이 null인 경우도 포함하도록 조건 수정
    const allErrors = await db
      .select({
        id: errors.id,
        createdAt: errors.createdAt,
        updatedAt: errors.updatedAt,
        status: errors.status
      })
      .from(errors)
      .where(
        or(
          gte(errors.createdAt, Math.floor(sevenWeeksAgo.getTime() / 1000)),
          isNull(errors.createdAt)
        )
      );
    

    // 주차별 데이터 계산
    const weekMap = new Map<string, { errors: number; resolved: number }>();

    // 최근 7주 데이터 초기화
    for (let i = 6; i >= 0; i--) {
      const weekStart = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const monday = new Date(weekStart);
      monday.setDate(monday.getDate() - monday.getDay() + 1);
      const weekLabel = `${monday.getMonth() + 1}월 ${monday.getDate()}일`;
      weekMap.set(weekLabel, { errors: 0, resolved: 0 });
    }

    // 오류 데이터 처리
    allErrors.forEach(error => {
      // createdAt이 null인 경우 현재 주차로 분류 (최근 생성된 오류들)
      const errorDate = error.createdAt ? new Date(error.createdAt * 1000) : new Date();
      
      const monday = new Date(errorDate);
      monday.setDate(monday.getDate() - monday.getDay() + 1);
      const weekLabel = `${monday.getMonth() + 1}월 ${monday.getDate()}일`;
      
      const weekStats = weekMap.get(weekLabel);
      if (weekStats) {
        weekStats.errors++;
        if (error.status === '완료') {
          weekStats.resolved++;
        }
      }
    });

    // 결과 배열로 변환
    const result: Array<{ week: string; errors: number; resolved: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const weekStart = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const monday = new Date(weekStart);
      monday.setDate(monday.getDate() - monday.getDay() + 1);
      const weekLabel = `${monday.getMonth() + 1}월 ${monday.getDate()}일`;
      
      const stats = weekMap.get(weekLabel) || { errors: 0, resolved: 0 };
      result.push({
        week: weekLabel,
        errors: stats.errors,
        resolved: stats.resolved
      });
    }

    return result;
  }

  async getCategoryStats(): Promise<Array<{ category: string; count: number }>> {
    const stats = await db
      .select({
        system: errors.system,
        count: count()
      })
      .from(errors)
      .groupBy(errors.system);

    return stats.map(stat => ({
      category: stat.system,
      count: stat.count
    }));
  }

  // Analytics methods implementation
  async getTotalErrorCount(): Promise<number> {
    const result = await db.select({ count: count() }).from(errors);
    return result[0].count;
  }

  async getResolvedErrorCount(): Promise<number> {
    const result = await db
      .select({ count: count() })
      .from(errors)
      .where(eq(errors.status, "완료"));
    return result[0].count;
  }

  async getSystemDistribution(): Promise<Array<{ system: string; count: number }>> {
    const stats = await db
      .select({
        system: errors.system,
        count: count()
      })
      .from(errors)
      .groupBy(errors.system);

    return stats.map(stat => ({
      system: stat.system,
      count: stat.count
    }));
  }

  // 실제 과거 데이터 기반 트렌드 분석
  async getActualTrendsData(period: string = 'weekly'): Promise<{
    labels: string[];
    errorCounts: number[];
    resolvedCounts: number[];
    increasingSystems: Array<{ name: string; increase: number }>;
    decreasingSystems: Array<{ name: string; decrease: number }>;
  }> {
    const now = new Date();
    const periodCount = period === 'daily' ? 7 : period === 'weekly' ? 7 : 7;
    const labels: string[] = [];
    const errorCounts: number[] = [];
    const resolvedCounts: number[] = [];

    // 실제 기간별 데이터 수집
    for (let i = periodCount - 1; i >= 0; i--) {
      let startDate: Date, endDate: Date, label: string;

      if (period === 'daily') {
        startDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);
        label = i === 0 ? '오늘' : `${i}일전`;
      } else {
        startDate = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
        endDate = new Date(startDate.getTime() + 7 * 24 * 60 * 60 * 1000);
        label = i === 0 ? '이번주' : `${i}주전`;
      }

      // 해당 기간의 실제 오류 수 조회
      const totalInPeriod = await db
        .select({ count: count() })
        .from(errors)
        .where(
          and(
            gte(errors.createdAt, Math.floor(startDate.getTime() / 1000)),
            sql`${errors.createdAt} < ${Math.floor(endDate.getTime() / 1000)}`
          )
        );

      const resolvedInPeriod = await db
        .select({ count: count() })
        .from(errors)
        .where(
          and(
            gte(errors.createdAt, Math.floor(startDate.getTime() / 1000)),
            sql`${errors.createdAt} < ${Math.floor(endDate.getTime() / 1000)}`,
            eq(errors.status, "완료")
          )
        );

      labels.push(label);
      errorCounts.push(totalInPeriod[0].count);
      resolvedCounts.push(resolvedInPeriod[0].count);
    }

    // 시스템별 증가/감소 분석
    const currentSystemStats = await this.getCategoryStats();
    const prevWeekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    const prevSystemStats = await db
      .select({
        system: errors.system,
        count: count()
      })
      .from(errors)
      .where(sql`${errors.createdAt} < ${Math.floor(prevWeekStart.getTime() / 1000)}`)
      .groupBy(errors.system);

    const increasingSystems: Array<{ name: string; increase: number }> = [];
    const decreasingSystems: Array<{ name: string; decrease: number }> = [];

    currentSystemStats.forEach(current => {
      const prev = prevSystemStats.find(p => p.system === current.category);
      const prevCount = prev ? prev.count : 0;
      const change = current.count - prevCount;
      
      if (change > 0 && increasingSystems.length < 3) {
        increasingSystems.push({ name: current.category, increase: change });
      } else if (change < 0 && decreasingSystems.length < 3) {
        decreasingSystems.push({ name: current.category, decrease: Math.abs(change) });
      }
    });

    return {
      labels,
      errorCounts,
      resolvedCounts,
      increasingSystems,
      decreasingSystems
    };
  }

  // 실제 데이터 기반 AI 예측
  async getSmartPredictions(): Promise<{
    labels: string[];
    actual: (number | null)[];
    predicted: (number | null)[];
    nextWeekErrors: number;
    riskLevel: 'high' | 'medium' | 'low';
    confidence: number;
    recommendations: string[];
  }> {
    // 최근 4주간 실제 데이터 수집
    const now = new Date();
    const weeklyData: number[] = [];
    
    for (let i = 3; i >= 0; i--) {
      const weekStart = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);
      
      const weekCount = await db
        .select({ count: count() })
        .from(errors)
        .where(
          and(
            gte(errors.createdAt, Math.floor(weekStart.getTime() / 1000)),
            sql`${errors.createdAt} < ${Math.floor(weekEnd.getTime() / 1000)}`
          )
        );
      
      weeklyData.push(weekCount[0].count);
    }

    // 트렌드 분석 및 예측
    const trend = weeklyData.length >= 2 ? weeklyData[weeklyData.length - 1] - weeklyData[weeklyData.length - 2] : 0;
    const avgWeekly = weeklyData.reduce((a, b) => a + b, 0) / weeklyData.length;
    
    // 예측 알고리즘 (단순 선형 트렌드 + 평균 회귀)
    const nextWeekErrors = Math.max(0, Math.round(avgWeekly + trend * 0.7));
    const week2Errors = Math.max(0, Math.round(avgWeekly + trend * 0.5));
    const week3Errors = Math.max(0, Math.round(avgWeekly + trend * 0.3));

    // 리스크 레벨 계산
    const riskLevel: 'high' | 'medium' | 'low' = 
      nextWeekErrors > avgWeekly * 1.5 ? 'high' :
      nextWeekErrors > avgWeekly * 1.2 ? 'medium' : 'low';

    // 시스템별 분석 기반 권고사항
    const systemStats = await this.getCategoryStats();
    const topSystem = systemStats[0]?.category || '시스템';
    const totalErrors = await this.getTotalErrorCount();
    const resolvedErrors = await this.getResolvedErrorCount();
    
    const recommendations = [
      `${topSystem} 시스템이 ${systemStats[0]?.count || 0}건으로 가장 많은 오류 발생 - 우선 점검 필요`,
      `전체 ${totalErrors}건 중 ${resolvedErrors}건 완료 (${Math.round(resolvedErrors / Math.max(totalErrors, 1) * 100)}% 해결률)`,
      trend > 0 ? '오류 증가 추세 - 예방 조치 강화 필요' : '오류 감소 추세 - 현재 대응 체계 유지'
    ];

    return {
      labels: ['3주전', '2주전', '1주전', '현재', '1주후', '2주후', '3주후'],
      actual: [...weeklyData, null, null, null],
      predicted: [null, null, null, null, nextWeekErrors, week2Errors, week3Errors],
      nextWeekErrors,
      riskLevel,
      confidence: Math.min(95, Math.max(60, 85 - Math.abs(trend) * 5)), // 트렌드 변동성에 따른 신뢰도
      recommendations
    };
  }

  // 유사한 이미지가 포함된 오류들을 검색하는 함수
  async findSimilarImageErrors(imagePath: string): Promise<any[]> {
    try {
      // 현재 이미지의 파일명 추출
      const currentImageName = imagePath.split('/').pop()?.toLowerCase() || '';
      const currentImageExt = currentImageName.split('.').pop() || '';
      
      // 첨부파일이 있는 모든 오류 조회
      const allErrors = await db
        .select()
        .from(errors)
        .where(
          and(
            isNotNull(errors.attachments),
            ne(errors.attachments, ''),
            ne(errors.attachments, 'null')
          )
        )
        .orderBy(desc(errors.createdAt));

      const similarErrors = [];
      
      for (const error of allErrors) {
        try {
          // attachments JSON 파싱
          let attachments: string[] = [];
          if (typeof error.attachments === 'string' && error.attachments) {
            attachments = JSON.parse(error.attachments);
          } else if (Array.isArray(error.attachments)) {
            attachments = error.attachments;
          }
          
          // 유사성 검사 (파일명, 확장자 기반 단순 매칭)
          const isSimilar = attachments.some(attachment => {
            const attachmentName = attachment.split('/').pop()?.toLowerCase() || '';
            const attachmentExt = attachmentName.split('.').pop() || '';
            
            // 같은 확장자이고 파일명이 유사한 경우 (현재는 단순 확장자 매치)
            return attachmentExt === currentImageExt;
          });
          
          if (isSimilar && attachments.length > 0) {
            similarErrors.push(error);
          }
        } catch (parseError) {
          // JSON 파싱 실패 시 건너뛰기
          continue;
        }
      }
      
      // 최근 순으로 최대 10개까지 반환
      return similarErrors.slice(0, 10);
      
    } catch (error) {
      console.error('Error finding similar image errors:', error);
      return [];
    }
  }

  async saveAnalysisResult(data: {
    analysisType: string;
    period: string;
    data: any;
    metadata?: any;
  }): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    await db.insert(analysisResults).values({
      analysisType: data.analysisType,
      period: data.period,
      data: JSON.stringify(data.data),
      metadata: JSON.stringify(data.metadata || {}),
      createdAt: now
    });
  }
  
  async query(sqlQuery: string): Promise<any[]> {
    try {
      // SQLite에서는 raw query 실행 방식이 다름
      return [];
    } catch (error) {
      console.error('Database query error:', error);
      return [];
    }
  }
}

export const storage = new DatabaseStorage();
