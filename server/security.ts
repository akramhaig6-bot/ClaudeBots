import crypto from 'node:crypto';
import path from 'node:path';
import type { ErrorRequestHandler, Express, NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * أدوات حماية وتثبيت للخادم، معزولة في ملف مستقل لتسهيل اختبارها:
 *  1. التقاط أخطاء المعالجات غير المتزامنة (Express 4 لا يلتقطها تلقائياً، فكانت
 *     الطلبات تتعلق أو تسقط العملية).
 *  2. حماية اختيارية بكلمة مرور عبر المتغير STUDIO_PASSWORD (HTTP Basic).
 *  3. منع رفع الملفات التي يمكن أن تُنفَّذ في المتصفح (HTML/SVG/JS...) وتقديم
 *     الملفات المرفوعة بترويسات تمنع تنفيذها، لأنها تُخدَّم من نفس أصل لوحة التحكم
 *     التي تعرض توكنات البوتات.
 */

// ---------- رفع الملفات ----------

export const BLOCKED_UPLOAD_EXTENSIONS: ReadonlySet<string> = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.shtml',
  '.svg',
  '.svgz',
  '.xml',
  '.xsl',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.jsp',
  '.asp',
  '.aspx',
]);

export function isUploadAllowed(originalName: string): boolean {
  const ext = path.extname(originalName || '').toLowerCase();
  return !BLOCKED_UPLOAD_EXTENSIONS.has(ext);
}

/** ترويسات تُضاف لكل ملف مرفوع عند تقديمه (نفس نهج raw.githubusercontent.com). */
export function setUploadHeaders(res: Pick<Response, 'setHeader'>): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
}

// ---------- كلمة المرور ----------

/** مقارنة بزمن ثابت، حتى مع اختلاف الأطوال (تُقارن بصمات SHA-256). */
export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function parseBasicAuth(
  header: string | undefined
): { user: string; password: string } | null {
  if (!header) return null;
  const match = /^Basic\s+([A-Za-z0-9+/=_-]+)\s*$/i.exec(header);
  if (!match) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(match[1], 'base64').toString('utf8');
  } catch {
    return null;
  }
  const idx = decoded.indexOf(':');
  if (idx < 0) return null;
  return { user: decoded.slice(0, idx), password: decoded.slice(idx + 1) };
}

/**
 * يعيد وسيطاً يطلب اسم مستخدم وكلمة مرور لكل الطلبات، أو null إذا لم تُضبط كلمة مرور
 * (فيبقى السلوك الحالي دون تغيير للمشاريع القائمة).
 */
export function createBasicAuthMiddleware(
  password: string | undefined,
  user: string = 'admin'
): RequestHandler | null {
  if (!password) return null;
  return (req: Request, res: Response, next: NextFunction) => {
    const creds = parseBasicAuth(req.headers.authorization);
    if (creds && safeEqual(creds.user, user) && safeEqual(creds.password, password)) {
      return next();
    }
    res.setHeader('WWW-Authenticate', 'Basic realm="TeleCraft Studio", charset="UTF-8"');
    res.status(401).json({ error: 'يلزم تسجيل الدخول للوصول إلى لوحة التحكم' });
  };
}

// ---------- أخطاء المعالجات غير المتزامنة ----------

type AnyHandler = (req: Request, res: Response, next: NextFunction) => unknown;

export function wrapAsync(handler: AnyHandler): RequestHandler {
  return (req, res, next) => {
    try {
      const result = handler(req, res, next);
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch(next);
      }
    } catch (err) {
      next(err);
    }
  };
}

/**
 * يلفّ دوال app.get/post/put/patch/delete بحيث يُمرَّر أي خطأ (متزامن أو Promise مرفوض)
 * إلى وسيط الأخطاء بدل أن يتسرب. المعالجات ذات 4 معاملات (وسائط أخطاء) لا تُلفّ.
 */
export function enableAsyncErrorHandling(app: Express): void {
  for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
    const original = (app[method] as (...args: unknown[]) => unknown).bind(app);
    (app as unknown as Record<string, unknown>)[method] = (...args: unknown[]) =>
      original(
        ...args.map((arg) =>
          typeof arg === 'function' && (arg as Function).length < 4 ? wrapAsync(arg as AnyHandler) : arg
        )
      );
  }
}

export const apiErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);

  const code = (err as { code?: string })?.code;
  if (code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'حجم الملف أكبر من الحد المسموح (25 ميغابايت)' });
  }
  const status =
    typeof (err as { status?: number })?.status === 'number' &&
    (err as { status: number }).status >= 400 &&
    (err as { status: number }).status < 600
      ? (err as { status: number }).status
      : 500;

  if (status >= 500) {
    console.error('Unhandled request error:', err);
  }
  res.status(status).json({
    error: status >= 500 ? 'حدث خطأ غير متوقع في الخادم' : (err as Error)?.message || 'طلب غير صالح',
  });
};
