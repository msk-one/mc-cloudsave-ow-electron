import { randomUUID } from 'node:crypto';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  correlationId: string;
  component: string;
}

export interface StructuredLogRecord {
  timestamp: string;
  level: LogLevel;
  message: string;
  correlationId: string;
  component: string;
  details?: Record<string, unknown>;
}

export class StructuredLogger {
  public static createContext(component: string, correlationId?: string): LogContext {
    return {
      component,
      correlationId: correlationId ?? randomUUID()
    };
  }

  public static log(level: LogLevel, context: LogContext, message: string, details?: Record<string, unknown>): void {
    const recordBase: StructuredLogRecord = {
      timestamp: new Date().toISOString(),
      level,
      message,
      correlationId: context.correlationId,
      component: context.component
    };
    const record: StructuredLogRecord = details ? { ...recordBase, details } : recordBase;

    const serialized = JSON.stringify(record);

    if (level === 'error') {
      console.error(serialized);
      return;
    }

    if (level === 'warn') {
      console.warn(serialized);
      return;
    }

    console.log(serialized);
  }
}
