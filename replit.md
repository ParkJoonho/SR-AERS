# SR-MaaS 통합정보시스템 오류 관리 시스템

## Overview

이 시스템은 SR-MaaS 통합정보시스템의 오류 관리를 위한 AI 기반 웹 애플리케이션입니다. React 프론트엔드와 Express.js 백엔드로 구성되어 있으며, 지능형 제목 생성, 시스템 분류, 음성 인식 입력, 이미지 분석 등의 AI 기능을 제공합니다. 사용자는 음성 입력이나 텍스트 입력을 통해 오류를 신고할 수 있으며, 관리자는 실시간 차트와 통계를 통해 오류 해결 진행 상황을 관리할 수 있습니다.

**주요 특징:**
- AI 기반 오류 제목 자동 생성 및 시스템 분류
- 음성 인식을 통한 오류 접수
- 모바일 환경 완전 지원 (터치 기반 파일 업로드)
- 실시간 분석 대시보드 및 AI 예측 시스템
- 실제 데이터 기반 트렌드 분석 및 근본 원인 분석
- 이미지 첨부 및 화면 캡처 기능
- 완전 오프라인 운영 모드 지원
- CSV 내보내기 및 고급 필터링 (날짜 범위 검색 포함)
- PostgreSQL 데이터베이스 기반 안정적 데이터 관리
- 처리 내용 작성 시 자동 상태 완료 처리
- 원본 파일명 보존 및 한글 파일명 완전 지원

## Recent Changes (2025-09-08)

### Processing Notes Functionality
- 완전한 처리 내용(processingNote) 기능 구현
- 데이터베이스 스키마에 processingNote 필드 추가
- 처리 내용 저장 시 자동으로 오류 상태를 "완료"로 변경
- 실시간 UI 업데이트 및 사용자 피드백 개선

### File Attachment Improvements
- originalNames 필드 추가로 원본 파일명 보존 기능 구현
- 한글 파일명 인코딩 문제 완전 해결 (Buffer.from().toString('utf8') 적용)
- 파일 업로드 시 원본명과 저장명 분리 관리
- 첨부파일 표시 시 원본 파일명으로 사용자 친화적 표시

### Date Search & Filtering Enhancement
- 오류 목록 관리 페이지에 날짜 검색 기능 추가 (시작일/종료일 선택)
- 날짜 범위 기반 오류 필터링 기능 구현
- 한국 시간대(Asia/Seoul) 정확한 날짜 표시 및 처리
- CSV 내보내기에 날짜 필터 조건 적용
- Unix 타임스탬프 밀리초 변환 문제 해결로 정확한 날짜 표시
- 날짜 검색 조건 변경 시 자동 첫 페이지 이동 기능

### Code Quality & Optimization  
- TypeScript 타입 안전성 강화 (LSP 진단 오류 완전 해결)
- 불필요한 디버그 코드 및 임시 주석 정리
- 주석처리된 음성 입력 코드 완전 제거 (260+ 라인 정리)
- 개발용 console.log 환경별 조건부 처리로 최적화
- 코드 일관성 및 포맷팅 개선
- Git 저장소 등록을 위한 전체 코드베이스 최적화 완료

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
The client uses a modern React stack with Vite as the build tool and TypeScript for type safety. The UI is built with shadcn/ui components based on Radix UI primitives and styled with Tailwind CSS. State management is handled through TanStack React Query for server state and React Hook Form for form management. The routing system uses Wouter for client-side navigation.

**Key Design Decisions:**
- **Component Library**: shadcn/ui for consistent, accessible components.
- **Styling**: Tailwind CSS with CSS variables for theming support.
- **State Management**: TanStack React Query for efficient server state handling.
- **Form Handling**: React Hook Form with Zod validation for type-safe form management.

### Backend Architecture
The server implements a RESTful API using Express.js with TypeScript. Authentication is handled through Replit's OpenID Connect integration with session-based storage. The application follows a layered architecture with separate concerns for routing, data access, and business logic.

**Key Design Decisions:**
- **Database Layer**: Drizzle ORM provides type-safe database operations with PostgreSQL.
- **Authentication**: Replit OpenID Connect for secure user authentication within the Replit environment.
- **Session Management**: PostgreSQL-backed sessions provide persistent login state.
- **API Design**: RESTful endpoints with consistent error handling.

### Database Design
Uses PostgreSQL with Drizzle ORM for type-safe database operations. The schema includes user management tables, session storage, and core error tracking tables.

**Table Structure:**
- **users**: Stores user profile information.
- **sessions**: Session storage for authentication persistence.
- **errors**: Core error reporting data with status tracking, metadata, processing notes, and file attachments with original filename preservation.

### Authentication & Authorization
Implements Replit's OpenID Connect authentication system with session-based authorization. The system requires users to be authenticated to access functionality beyond the landing page. It also supports an offline authentication system with local username/password fallback and automatic admin account creation for isolated environments.

**Security Features:**
- OpenID Connect integration with Replit's identity provider.
- Session-based authentication with PostgreSQL storage.
- Middleware-based route protection.
- Secure cookie configuration.
- Offline authentication with local credentials.

### UI/UX Improvements
- Replaced all bug icons with SRT logo for consistent branding.
- Enhanced voice recording UI with animated microphone states.
- Improved user feedback with toast notifications.

### AI Model Evolution
- Upgraded to Qwen2.5-8B-Instruct + Whisper Large V3 for multimodal AI capabilities, replacing previous models.
- Implemented CPU-optimized inference with 8B parameter models.
- Enhanced offline capabilities with robust keyword-based fallbacks.
- Integrated comprehensive multimodal capabilities for text, speech, and vision.

## External Dependencies

### Core Infrastructure
- **Neon Database**: Serverless PostgreSQL database.
- **Replit Authentication**: OpenID Connect integration.

### AI Integration
- **Qwen2.5-8B-Instruct**: Unified 8B parameter multimodal LLM for intelligent error title generation, system classification, advanced speech recognition (Korean optimized), image analysis, pattern analysis, and trend prediction.
- **Whisper Fallback**: Backup speech recognition.

### UI Components & Styling
- **Radix UI**: Accessible, unstyled UI primitives.
- **Tailwind CSS**: Utility-first CSS framework.
- **Chart.js**: Data visualization library for dashboard analytics.

### Development Tools
- **Vite**: Frontend build tool.
- **Drizzle**: Type-safe ORM.
- **React Hook Form**: Form state management with Zod schema validation.
- **TanStack React Query**: Server state management and caching solution.