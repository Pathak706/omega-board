import 'dotenv/config';
import { createServer } from 'http';
import { app } from './app.js';
import { config } from './config/index.js';
import { prisma } from './config/database.js';
import { initializeWebSocket } from './websocket/socket.js';

async function bootstrap() {
  try {
    await prisma.$connect();
    console.warn(`✓ Database connected`);

    // Create HTTP server
    const httpServer = createServer(app);

    // Initialize WebSocket server
    initializeWebSocket(httpServer);
    console.warn(`✓ WebSocket server initialized`);

    // Heroku requires binding to 0.0.0.0, not localhost
    const host = config.nodeEnv === 'production' ? '0.0.0.0' : config.host;
    const server = httpServer.listen(config.port, host, () => {
      console.warn(`✓ Server running at http://${host}:${config.port}`);
      console.warn(`✓ Environment: ${config.nodeEnv}`);
    });

    const gracefulShutdown = async (signal: string) => {
      console.warn(`\n${signal} received. Shutting down gracefully...`);
      
      server.close(async () => {
        console.warn('✓ HTTP server closed');
        await prisma.$disconnect();
        console.warn('✓ Database connection closed');
        process.exit(0);
      });

      setTimeout(() => {
        console.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    process.on('uncaughtException', (error) => {
      console.error('Uncaught Exception:', error);
      if (error.message?.includes('EADDRINUSE')) {
        process.exit(1);
      }
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });

  } catch (error) {
    console.error('Failed to start server:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
