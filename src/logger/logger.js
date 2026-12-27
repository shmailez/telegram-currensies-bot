import fs from 'node:fs';
import path from 'node:path';

export class Logger {
  constructor({ logFile = 'logs/bot.log', silent = false } = {}) {
    this.silent = silent;
    this.logFile = logFile ? path.resolve(process.cwd(), logFile) : null;

    if (this.logFile) {
      const dir = path.dirname(this.logFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }

  #format(level, message, meta) {
    const timestamp = new Date().toISOString();
    const metaStr = meta !== undefined ? ` | ${this.#safeStringify(meta)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
  }

  #safeStringify(data) {
    if (data instanceof Error) {
      return JSON.stringify({
        name: data.name,
        message: data.message,
        stack: data.stack,
      });
    }
    try {
      return JSON.stringify(data);
    } catch {
      return String(data);
    }
  }

  #write(level, message, meta) {
    const line = this.#format(level, message, meta);

    if (!this.silent) {
      if (level === 'error') {
        console.error(line);
      } else {
        console.log(line);
      }
    }

    if (this.logFile) {
      try {
        fs.appendFileSync(this.logFile, `${line}\n`, 'utf-8');
      } catch (err) {
        if (!this.silent) {
          console.error(`Не удалось записать лог в файл ${this.logFile}:`, err.message);
        }
      }
    }
  }

  info(message, meta) {
    this.#write('info', message, meta);
  }

  warn(message, meta) {
    this.#write('warn', message, meta);
  }

  error(message, meta) {
    this.#write('error', message, meta);
  }
}
