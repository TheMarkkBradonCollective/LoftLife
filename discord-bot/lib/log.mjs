/**
 * Small structured logger with secret redaction.
 *
 * Discord errors can embed request headers (including the bot token) in their
 * message. Anything that passes through here is scrubbed before it reaches
 * stdout, which is what the container platform captures.
 */

const SECRET_PATTERNS = [
  /\b[A-Za-z0-9_-]{23,28}\.[A-Za-z0-9_-]{6,7}\.[A-Za-z0-9_-]{27,40}\b/g, // bot token
  /(authorization|token|secret|password)["'\s:=]+[^\s"',}]+/gi,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
];

export function redact(value) {
  if (value === undefined || value === null) return '';
  let text = typeof value === 'string' ? value : String(value?.message ?? value);
  for (const pattern of SECRET_PATTERNS) text = text.replace(pattern, '[redacted]');
  return text;
}

export function createLogger({ sink = console } = {}) {
  const write = (level, message, meta) => {
    const line = {
      at: new Date().toISOString(),
      level,
      message: redact(message),
    };
    if (meta && typeof meta === 'object') {
      for (const [key, raw] of Object.entries(meta)) {
        if (raw === undefined) continue;
        line[key] = typeof raw === 'object' ? raw : redact(raw);
      }
    }
    const text = JSON.stringify(line);
    if (level === 'error') sink.error(text);
    else if (level === 'warn') sink.warn(text);
    else sink.log(text);
  };

  return {
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
    /** Log an unknown thrown value without losing the stack. */
    exception: (message, error, meta) => {
      write('error', message, {
        ...meta,
        error: redact(error),
        stack: typeof error?.stack === 'string' ? redact(error.stack) : undefined,
        code: error?.code,
      });
    },
  };
}
