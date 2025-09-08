import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";

const app = express();

// CORS 설정 (프로덕션 배포용)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowedOrigins = [
    // 개발 환경에서만 localhost 허용
    ...(process.env.NODE_ENV === 'development' ? [
      'http://localhost:3000',
      'http://localhost:5173', 
      'http://localhost:5000'
    ] : []),
    // 서버 환경 URL들
    process.env.CLIENT_URL,
    process.env.REPLIT_URL || `https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co`,
    process.env.REPLIT_APP_URL || `https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.replit.app`
  ].filter(Boolean);

  // 프로덕션 환경에서는 동일 도메인 요청 허용
  if (process.env.NODE_ENV === 'production' || !origin || (origin && allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  }
  
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cookie');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  
  next();
});

// Body parser 설정 - 음성 데이터 처리를 위해 크기 제한 증가
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: false, limit: '50mb' }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }
      log(logLine);
    }
  });

  next();
});

// Simplified startup to isolate issues
async function startServer() {
  try {
    log('Starting server initialization...');
    
    app.get('/health', (req, res) => {
      res.json({ status: 'OK', message: 'Server is running' });
    });

    // Try to register routes with better error handling
    let server;
    try {
      log('Registering routes...');
      server = await registerRoutes(app);
      log('Routes registered successfully');
    } catch (error) {
      console.error('Error registering routes:', error);
      // Create a basic HTTP server if route registration fails
      const { createServer } = await import('http');
      server = createServer(app);
      log('Created basic HTTP server due to route registration failure');
    }

    // Error handling middleware
    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";
      console.error('Server error:', err);
      res.status(status).json({ message });
    });

    // Setup Vite in development for full frontend functionality
    try {
      if (app.get("env") === "development") {
        log('Setting up Vite for development...');
        await setupVite(app, server);
        log('Vite setup completed successfully');
      } else {
        serveStatic(app);
      }
    } catch (error) {
      console.error('Warning: Failed to setup Vite/static serving:', error);
      // Fallback to basic response
      app.get('*', (req, res) => {
        res.json({ 
          message: 'SR-MaaS 시스템이 실행 중입니다 (Frontend setup failed)',
          timestamp: new Date().toISOString(),
          path: req.path
        });
      });
    }

    // Start the server
    const port = parseInt(process.env.PORT || '5000', 10);
    log(`Attempting to listen on port ${port}...`);
    
    server.listen(port, '0.0.0.0', () => {
      log(`Server successfully started on port ${port}`);
    });

    server.on('error', (error: any) => {
      console.error('Server listen error:', error);
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${port} is already in use`);
      }
    });

    // Handle graceful shutdown
    process.on('SIGTERM', () => {
      log('SIGTERM received, shutting down gracefully');
      server.close(() => {
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('Fatal server startup error:', error);
    process.exit(1);
  }
}

startServer().catch((error) => {
  console.error('Unhandled server startup error:', error);
  process.exit(1);
});
