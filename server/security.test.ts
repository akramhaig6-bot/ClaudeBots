import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apiErrorHandler,
  createBasicAuthMiddleware,
  enableAsyncErrorHandling,
  isUploadAllowed,
  parseBasicAuth,
  safeEqual,
  setUploadHeaders,
  wrapAsync,
} from './security';

function fakeRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    headersSent: false,
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

const basic = (user: string, pass: string) =>
  `Basic ${Buffer.from(`${user}:${pass}`, 'utf8').toString('base64')}`;

test('isUploadAllowed يمنع الملفات القابلة للتنفيذ في المتصفح ويسمح بالوسائط', () => {
  for (const name of ['a.html', 'a.HTM', 'x.svg', 'x.js', 'x.mjs', 'x.php', 'x.xml', 'a.xhtml']) {
    assert.equal(isUploadAllowed(name), false, name);
  }
  for (const name of ['photo.jpg', 'clip.MP4', 'voice.ogg', 'doc.pdf', 'a.zip', 'noext', '']) {
    assert.equal(isUploadAllowed(name), true, name);
  }
  // الامتداد المزدوج: العبرة بالأخير لأن multer يحفظ الامتداد الأخير فقط
  assert.equal(isUploadAllowed('evil.html.jpg'), true);
  assert.equal(isUploadAllowed('evil.jpg.html'), false);
});

test('setUploadHeaders يضيف nosniff وسياسة sandbox', () => {
  const res = fakeRes();
  setUploadHeaders(res);
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
  assert.match(res.headers['Content-Security-Policy'], /sandbox/);
  assert.match(res.headers['Content-Security-Policy'], /default-src 'none'/);
});

test('safeEqual يقارن النصوص بغض النظر عن اختلاف الأطوال', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual('', ''), true);
});

test('parseBasicAuth يحلل الترويسة ويتعامل مع المدخلات الفاسدة', () => {
  assert.deepEqual(parseBasicAuth(basic('admin', 'p:ass')), { user: 'admin', password: 'p:ass' });
  assert.deepEqual(parseBasicAuth(basic('أكرم', 'كلمة')), { user: 'أكرم', password: 'كلمة' });
  assert.equal(parseBasicAuth(undefined), null);
  assert.equal(parseBasicAuth('Bearer abc'), null);
  assert.equal(parseBasicAuth('Basic !!!'), null);
  assert.equal(parseBasicAuth(`Basic ${Buffer.from('nocolon').toString('base64')}`), null);
});

test('createBasicAuthMiddleware يعيد null دون كلمة مرور (لا تغيير في السلوك)', () => {
  assert.equal(createBasicAuthMiddleware(undefined), null);
  assert.equal(createBasicAuthMiddleware(''), null);
});

test('createBasicAuthMiddleware يرفض الطلبات غير المصرح بها ويسمح بالصحيحة', () => {
  const mw = createBasicAuthMiddleware('s3cret', 'admin')!;

  let nextCalled = 0;
  const next = () => {
    nextCalled++;
  };

  const denied = fakeRes();
  mw({ headers: {} } as any, denied, next);
  assert.equal(denied.statusCode, 401);
  assert.match(denied.headers['WWW-Authenticate'], /^Basic realm=/);
  assert.equal(nextCalled, 0);

  const wrong = fakeRes();
  mw({ headers: { authorization: basic('admin', 'bad') } } as any, wrong, next);
  assert.equal(wrong.statusCode, 401);

  const wrongUser = fakeRes();
  mw({ headers: { authorization: basic('root', 's3cret') } } as any, wrongUser, next);
  assert.equal(wrongUser.statusCode, 401);
  assert.equal(nextCalled, 0);

  const ok = fakeRes();
  mw({ headers: { authorization: basic('admin', 's3cret') } } as any, ok, next);
  assert.equal(nextCalled, 1);
  assert.equal(ok.statusCode, 200);
});

test('wrapAsync يمرر الـ Promise المرفوض والاستثناء المتزامن إلى next', async () => {
  const errors: unknown[] = [];
  const next = (e?: unknown) => {
    if (e) errors.push(e);
  };

  wrapAsync(async () => {
    throw new Error('async boom');
  })({} as any, {} as any, next);
  wrapAsync(() => {
    throw new Error('sync boom');
  })({} as any, {} as any, next);

  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(
    errors.map((e) => (e as Error).message),
    ['sync boom', 'async boom']
  );
});

test('wrapAsync لا يتدخل عندما ينجح المعالج', async () => {
  let handled = false;
  const errors: unknown[] = [];
  wrapAsync(async (_req, res) => {
    handled = true;
    (res as any).done = true;
  })({} as any, {} as any, (e?: unknown) => e && errors.push(e));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(handled, true);
  assert.equal(errors.length, 0);
});

test('enableAsyncErrorHandling يلفّ المعالجات ولا يلمس وسائط الأخطاء', async () => {
  const registered: Record<string, unknown[]> = {};
  const app: any = {};
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
    app[m] = (...args: unknown[]) => {
      registered[m] = args;
      return app;
    };
  }

  enableAsyncErrorHandling(app);

  const errorMw = (_e: unknown, _req: unknown, _res: unknown, _next: unknown) => {};
  const plain = async () => {
    throw new Error('x');
  };
  app.post('/p', plain);
  app.get('/g', errorMw);

  assert.equal(registered.post[0], '/p');
  assert.notEqual(registered.post[1], plain, 'المعالج العادي يجب أن يُلفّ');
  assert.equal(registered.get[1], errorMw, 'وسيط الأخطاء (4 معاملات) لا يُلفّ');

  // المعالج الملفوف يمرر الرفض إلى next
  const errors: unknown[] = [];
  (registered.post[1] as any)({}, {}, (e?: unknown) => e && errors.push(e));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(errors.length, 1);
});

test('apiErrorHandler يحوّل الأخطاء إلى JSON برموز مناسبة', () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const generic = fakeRes();
    apiErrorHandler(new Error('db password leaked'), {} as any, generic, () => {});
    assert.equal(generic.statusCode, 500);
    assert.doesNotMatch(JSON.stringify(generic.body), /db password/, 'لا تُسرَّب تفاصيل الخطأ الداخلية');

    const tooBig = fakeRes();
    apiErrorHandler(Object.assign(new Error('File too large'), { code: 'LIMIT_FILE_SIZE' }), {} as any, tooBig, () => {});
    assert.equal(tooBig.statusCode, 413);

    const client = fakeRes();
    apiErrorHandler(Object.assign(new Error('JSON غير صالح'), { status: 400 }), {} as any, client, () => {});
    assert.equal(client.statusCode, 400);
    assert.deepEqual(client.body, { error: 'JSON غير صالح' });

    let passed: unknown;
    const sent = fakeRes();
    sent.headersSent = true;
    const err = new Error('late');
    apiErrorHandler(err, {} as any, sent, (e?: unknown) => {
      passed = e;
    });
    assert.equal(passed, err);
  } finally {
    console.error = originalError;
  }
});
