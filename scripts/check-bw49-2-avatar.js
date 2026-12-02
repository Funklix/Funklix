'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { createHandler } = require('../api/generate-brand-avatar');
const { runtime, B } = require('./fixtures/bw36-13r5-local-runtime');
const { avatarErrorMessage, avatarErrorReference, validGeneratedAvatarUrl } = require('../brand-profile-setup');

const fixture = { brandBrainData: { brandName: 'Sample Workshop' }, brandDNA: { primaryArchetype: 'Creator', userApproved: true }, optionalUserDirection: 'Soft evening light' };
const png = readFileSync(join(__dirname, 'fixtures/brand-avatar-original.png'));
const imageResponse = (value = png.toString('base64')) => Response.json({ data: [{ b64_json: value }] });
const imageUrl = 'https://storage.example.test/avatar.png';

async function invoke(overrides = {}, { live = false } = {}) {
  const traces = [];
  const calls = [];
  const req = Object.assign(new EventEmitter(), { method: 'POST' });
  const res = Object.assign(new EventEmitter(), {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; }
  });
  const handler = createHandler({
    resolveBrand: async () => fixture,
    logDiagnostic: event => traces.push(event),
    ...(live ? {} : {
      env: { OPENAI_API_KEY: 'test-key', BLOB_READ_WRITE_TOKEN: 'test-storage-token' },
      requestImage: async (url, options) => {
        calls.push('provider');
        assert.equal(url, 'https://api.openai.com/v1/images/generations');
        assert.ok(options.signal instanceof AbortSignal);
        const request = JSON.parse(options.body);
        assert.equal(request.model, 'gpt-image-2.5-sunburst');
        assert.equal(request.size, '1024x1024');
        assert.equal(request.quality, 'high');
        assert.equal(request.n, 1);
        assert.equal(request.output_format, 'png');
        assert.equal(request.background, 'transparent');
        assert.match(request.prompt, /Isolate the figure against full transparency/);
        assert.match(request.prompt, /Creator[\s\S]*Soft evening light/);
        return imageResponse();
      },
      uploadImage: async ({ buffer, mimeType, prefix, signal }) => {
        calls.push('storage');
        assert.deepEqual(buffer, png);
        assert.equal(mimeType, 'image/png');
        assert.equal(prefix, 'brand-avatar');
        assert.ok(signal instanceof AbortSignal);
        return { imageUrl };
      }
    }),
    ...overrides
  });
  await handler(req, res);
  assert.match(res.headers['X-Request-ID'], /^[a-f0-9-]{36}$/);
  assert.equal(req.listenerCount('aborted'), 0);
  assert.equal(res.listenerCount('close'), 0);
  return { res, traces, calls };
}

function checkError(result, status, code, retryable) {
  const { res, traces } = result;
  assert.equal(res.statusCode, status);
  assert.deepEqual(res.body, { code, requestId: res.headers['X-Request-ID'], retryable });
  assert.equal(traces.at(-1).code, code);
  assert.equal(traces.at(-1).requestId, res.body.requestId);
}

if (process.argv.includes('--live')) {
  test('one explicitly requested real OpenAI generation and Blob readback', async () => {
    assert.ok(process.env.OPENAI_API_KEY?.trim(), 'Set OPENAI_API_KEY for one paid smoke request');
    assert.ok(process.env.BLOB_READ_WRITE_TOKEN?.trim() || (process.env.BLOB_STORE_ID?.trim() && process.env.VERCEL_OIDC_TOKEN?.trim()),
      'Configure the existing public Blob store before requesting the smoke image');
    const { res, traces } = await invoke({}, { live: true });
    assert.equal(res.statusCode, 200, JSON.stringify(traces));
    assert.ok(validGeneratedAvatarUrl(res.body.imageUrl));
    const readback = await fetch(res.body.imageUrl, { signal: AbortSignal.timeout(25_000) });
    assert.ok(readback.ok);
    assert.match(readback.headers.get('content-type'), /^image\/png/);
    const bytes = Buffer.from(await readback.arrayBuffer());
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    console.log('Persisted smoke image and verified PNG readback. Request ID', res.headers['X-Request-ID']);
  });
} else {
  test('generates one image, persists its PNG and returns a draft', async () => {
    const { res, traces, calls } = await invoke();
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.imageUrl, imageUrl);
    assert.equal(res.body.userApproved, undefined);
    assert.deepEqual(calls, ['provider', 'storage']);
    assert.equal(traces.at(-1).code, 'AVATAR_DRAFT_READY');
  });

  test('preserves a PNG containing a fully transparent pixel and supports the single-call compatibility fallback', async () => {
    // Two pixels, one entirely transparent, generated as 8-bit RGBA PNG.
    const transparentPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGPIM3b/z8DAwAAAC4MB6CO3t3cAAAAASUVORK5CYII=', 'base64');
    for (const fallback of [false, true]) {
      let generated = 0, uploaded = 0;
      const expected = fallback ? png : transparentPng;
      const { res } = await invoke({
        env: { OPENAI_API_KEY: 'test', BLOB_READ_WRITE_TOKEN: 'test', ...(fallback ? { BRAND_AVATAR_OPAQUE_FALLBACK: 'true' } : {}) },
        requestImage: async (_url, { body }) => {
          generated++;
          const request = JSON.parse(body);
          assert.equal(request.background, fallback ? undefined : 'transparent');
          assert.equal(request.output_format, 'png');
          assert.match(request.prompt, fallback ? /restrained studio background/ : /full transparency/);
          return imageResponse(expected.toString('base64'));
        },
        uploadImage: async ({ buffer, mimeType }) => {
          uploaded++;
          assert.deepEqual(buffer, expected);
          assert.equal(mimeType, 'image/png');
          return { imageUrl };
        }
      });
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.imageUrl, imageUrl);
      assert.equal(generated, 1);
      assert.equal(uploaded, 1);
    }
  });

  test('configuration and DNA checks run before provider or storage calls', async () => {
    for (const [overrides, status, code] of [
      [{ env: {} }, 503, 'PROVIDER_NOT_CONFIGURED'],
      [{ env: { OPENAI_API_KEY: 'test-key' } }, 503, 'AVATAR_STORAGE_NOT_CONFIGURED'],
      [{ env: {}, resolveBrand: async () => ({ ...fixture, brandDNA: { ...fixture.brandDNA, userApproved: false } }) }, 400, 'AVATAR_DNA_REQUIRED']
    ]) {
      const result = await invoke(overrides);
      checkError(result, status, code, false);
      assert.deepEqual(result.calls, []);
    }
    const oidc = await invoke({ env: { OPENAI_API_KEY: 'test', VERCEL_OIDC_TOKEN: 'test', BLOB_STORE_ID: 'test' } });
    assert.equal(oidc.res.statusCode, 200);
  });

  test('real access resolver rejects unauthenticated, read-only and stale Brand requests before generation', async () => {
    const app = runtime();
    const endpoint = '/api/generate-brand-avatar';
    delete app.env.OPENAI_API_KEY;
    const unauthorized = await app.request('POST', endpoint, { brandId: B, revision: 1 }, null);
    assert.equal(unauthorized.statusCode, 401);
    assert.deepEqual(unauthorized.body, { code: 'AUTHENTICATION_REQUIRED' });
    assert.match(unauthorized.headers['X-Request-ID'], /^[a-f0-9-]{36}$/);

    const stale = await app.request('POST', endpoint, { brandId: B, revision: 0 });
    assert.equal(stale.statusCode, 409);
    assert.deepEqual(stale.body, { code: 'STALE_UPDATE' });

    app.db.brands[0].owner_email = 'other@example.test';
    app.db.brandRole = 'viewer';
    const viewer = await app.request('POST', endpoint, { brandId: B, revision: 1 });
    assert.equal(viewer.statusCode, 403);
    assert.deepEqual(viewer.body, { code: 'PERMISSION_DENIED' });
  });

  test('maps upstream statuses and only records safe correlation data', async () => {
    for (const [upstream, status, code, retryable] of [
      [400, 502, 'AVATAR_REQUEST_REJECTED', false],
      [401, 502, 'PROVIDER_AUTH_FAILED', false], [403, 502, 'PROVIDER_AUTH_FAILED', false],
      [404, 502, 'AVATAR_MODEL_UNAVAILABLE', false], [429, 429, 'PROVIDER_RATE_LIMITED', true], [504, 504, 'PROVIDER_TIMEOUT', true],
      [503, 502, 'PROVIDER_UNAVAILABLE', true]
    ]) {
      const result = await invoke({ requestImage: async () => new Response('sensitive provider detail', {
        status: upstream, headers: { 'x-request-id': 'req_example' }
      }) });
      checkError(result, status, code, retryable);
      assert.equal(result.traces.at(-1).providerStatus, upstream);
      assert.equal(result.traces.at(-1).providerRequestId, 'req_example');
      assert.doesNotMatch(JSON.stringify(result), /sensitive provider detail/);
      assert.deepEqual(result.calls, []);
    }
    checkError(await invoke({ requestImage: async () => { throw Error('private transport info'); } }), 502, 'PROVIDER_UNAVAILABLE', true);
  });

  test('times out at both fetch and JSON body stages and cancels after disconnect', async () => {
    for (const phase of ['fetch', 'body']) {
      const clock = new AbortController();
      let interrupted = false;
      const timeout = async () => { interrupted = true; clock.abort(); throw new Error('aborted'); };
      const requestImage = phase === 'fetch' ? timeout : async () => ({ ok: true, json: timeout });
      const result = await invoke({ deadline: () => clock.signal, requestImage });
      assert.equal(interrupted, true);
      checkError(result, 504, 'PROVIDER_TIMEOUT', true);
      assert.deepEqual(result.calls, []);
    }
    let request;
    const cancelled = await invoke({
      resolveBrand: async req => { request = req; return fixture; },
      requestImage: async (_url, { signal }) => { request.emit('aborted'); assert.ok(signal.aborted); return imageResponse(); }
    });
    checkError(cancelled, 408, 'REQUEST_CANCELLED', true);
    assert.deepEqual(cancelled.calls, []);
  });

  test('rejects invalid envelopes, missing image, malformed base64 and non-PNG bytes', async () => {
    for (const [response, code] of [
      [new Response('<html>bad gateway'), 'INVALID_PROVIDER_RESPONSE'],
      [Response.json({ result: [] }), 'INVALID_PROVIDER_RESPONSE'],
      [Response.json({ data: [] }), 'AVATAR_IMAGE_INVALID'],
      [imageResponse('bad!base64'), 'AVATAR_IMAGE_INVALID'],
      [imageResponse(Buffer.from('not PNG').toString('base64')), 'AVATAR_IMAGE_INVALID'],
      [imageResponse(png.subarray(0, 32).toString('base64')), 'AVATAR_IMAGE_INVALID'],
      [imageResponse(Buffer.concat([png.subarray(0, 33), png.subarray(-12)]).toString('base64')), 'AVATAR_IMAGE_INVALID']
    ]) {
      const result = await invoke({ requestImage: async () => response });
      checkError(result, 502, code, true);
      assert.deepEqual(result.calls, []);
    }
  });

  test('distinguishes a failed upload from an invalid returned URL', async () => {
    const failure = await invoke({ uploadImage: async () => { throw new Error('private storage config'); } });
    checkError(failure, 502, 'AVATAR_PERSISTENCE_FAILED', true);
    assert.doesNotMatch(JSON.stringify(failure), /private storage config/);
    for (const unsupported of [undefined, '/avatar.png', 'http://example.test/x', 'https://', 'https:///example.test/x', 'https://user:pass@example.test/x']) {
      const result = await invoke({ uploadImage: async () => ({ imageUrl: unsupported }) });
      checkError(result, 502, 'AVATAR_STORAGE_URL_INVALID', true);
      assert.equal(validGeneratedAvatarUrl(unsupported), false);
    }
    const uploadTimeout = new AbortController();
    checkError(await invoke({
      deadline: ms => ms === 25_000 ? uploadTimeout.signal : new AbortController().signal,
      uploadImage: async ({ signal }) => { uploadTimeout.abort(); assert.ok(signal.aborted); return { imageUrl }; }
    }), 502, 'AVATAR_PERSISTENCE_FAILED', true);
  });

  test('maps a host timeout and uses safe references without rendering raw errors', () => {
    assert.match(avatarErrorMessage(undefined, 504), /^The Avatar request timed out/);
    assert.equal(avatarErrorMessage('toString'), avatarErrorMessage(undefined));
    assert.equal(avatarErrorReference(null, { requestId: '<escape>' }), '');
  });
}
