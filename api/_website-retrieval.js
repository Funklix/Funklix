const http = require('http');
const https = require('https');
const zlib = require('zlib');
const { Writable, addAbortSignal } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { validateWebsiteUrl, resolvePublicAddresses, WebsitePolicyError } = require('./_website-url-policy');
const { extractHtmlText } = require('./_html-text-extractor');

const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_DECOMPRESSED_BYTES = 6 * 1024 * 1024;
const TIMEOUT_MS = 10000;
const USER_AGENT = 'Funklix-Website-Text/1.0';
const SAFE_NODE_ERROR_CODES = new Set([
  'EAI_AGAIN', 'ENOTFOUND', 'EINVAL', 'ERR_INVALID_ARG_TYPE', 'ECONNREFUSED', 'ECONNRESET',
  'ENETUNREACH', 'EHOSTUNREACH', 'ETIMEDOUT', 'ERR_INVALID_IP_ADDRESS',
  'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY'
]);

class WebsiteRetrievalError extends Error {
  constructor(code, message, options) { super(message, options); this.code = code; }
}

function underlyingError(error) {
  let current = error;
  while (current?.cause instanceof Error && current.cause !== current) current = current.cause;
  return current;
}

function normalizeNodeErrorCode(error) {
  const code = underlyingError(error)?.code;
  return typeof code === 'string' && SAFE_NODE_ERROR_CODES.has(code) ? code : 'UNKNOWN_TRANSPORT_ERROR';
}

function sanitizedErrorName(error) {
  const name = underlyingError(error)?.name;
  return typeof name === 'string' && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(name) ? name : 'Error';
}

function createDiagnostics() {
  return {
    stage: 'url_policy', normalizedErrorCode: null, errorName: null, addressFamily: null,
    dnsStarted: false, dnsCompleted: false, addressSelected: false, socketStarted: false,
    socketConnected: false, tlsStarted: false, tlsCompleted: false, headersReceived: false,
    redirectCount: 0, boundedBytesReceived: 0, finalStableErrorCode: null, elapsedMs: 0
  };
}

function diagnosticSnapshot(diagnostics) { return { ...diagnostics }; }

function safeError(error) {
  if (error instanceof WebsitePolicyError || error instanceof WebsiteRetrievalError || error?.code === 'empty_content') return error;
  if (error?.name === 'AbortError') return new WebsiteRetrievalError('request_cancelled', 'The webpage request was cancelled.', { cause: error });
  return new WebsiteRetrievalError('retrieval_failed', 'The webpage could not be retrieved.', { cause: error });
}

function requestOnce(url, addresses, { signal, requestImpl, diagnostics = createDiagnostics(), accept = 'text/html, application/xhtml+xml' } = {}) {
  const selected = addresses[0];
  const transport = requestImpl || (url.protocol === 'https:' ? https.request : http.request);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => { if (settled) return; settled = true; callback(value); };
    diagnostics.stage = 'request_creation';
    const req = transport({
      protocol: url.protocol,
      hostname: url.hostname.replace(/^\[|\]$/g, ''),
      servername: url.protocol === 'https:' ? url.hostname.replace(/^\[|\]$/g, '') : undefined,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      headers: { Accept: accept, 'Accept-Encoding': 'gzip, deflate, br, identity', 'User-Agent': USER_AGENT, Host: url.host },
      lookup: (_hostname, lookupOptions, callback) => {
        const result = { address: selected.address, family: Number(selected.family) };
        if (lookupOptions && typeof lookupOptions === 'object' && lookupOptions.all) callback(null, [result]);
        else callback(null, result.address, result.family);
      },
      signal
    }, (response) => {
      diagnostics.headersReceived = true;
      diagnostics.stage = 'response_validation';
      finish(resolve, response);
    });
    diagnostics.stage = 'socket_connection';
    req.once?.('socket', (socket) => {
      diagnostics.socketStarted = true;
      socket.once?.('error', (error) => finish(reject, error));
      socket.once?.('connect', () => {
        diagnostics.socketConnected = true;
        diagnostics.stage = url.protocol === 'https:' ? 'tls_handshake' : 'awaiting_headers';
        if (url.protocol === 'https:') diagnostics.tlsStarted = true;
      });
      if (url.protocol === 'https:') socket.once?.('secureConnect', () => {
        diagnostics.tlsStarted = true;
        diagnostics.tlsCompleted = true;
        diagnostics.stage = 'awaiting_headers';
      });
    });
    req.on('error', (error) => finish(reject, error));
    req.end();
  });
}

function responseLimits(response, maxBytes, maxDecompressedBytes, diagnostics) {
  diagnostics.stage = 'response_stream';
  diagnostics.maxResponseBytes = maxBytes;
  diagnostics.maxDecompressedBytes = maxDecompressedBytes;
  const declared = Number(response.headers['content-length']);
  if (Number.isSafeInteger(declared) && declared >= 0) diagnostics.declaredBytes = declared;
  return declared;
}

async function readBounded(response, maxBytes, maxDecompressedBytes, diagnostics) {
  const declared = responseLimits(response, maxBytes, maxDecompressedBytes, diagnostics);
  if (Number.isFinite(declared) && declared > maxBytes) { response.destroy(); throw new WebsiteRetrievalError('response_too_large', 'The webpage is too large to import.'); }
  const chunks = [];
  let total = 0;
  for await (const chunk of response) {
    total += chunk.length;
    diagnostics.boundedBytesReceived = Math.min(total, maxBytes + 1);
    if (total > maxBytes) { response.destroy(); throw new WebsiteRetrievalError('response_too_large', 'The webpage is too large to import.'); }
    chunks.push(chunk);
  }
  const compressed = Buffer.concat(chunks, total);
  const encoding = String(response.headers['content-encoding'] || 'identity').toLowerCase();
  let decoded;
  diagnostics.stage = 'decompression';
  try {
    if (encoding === 'identity') decoded = compressed;
    else if (encoding === 'gzip') decoded = zlib.gunzipSync(compressed, { maxOutputLength: maxDecompressedBytes + 1 });
    else if (encoding === 'deflate') decoded = zlib.inflateSync(compressed, { maxOutputLength: maxDecompressedBytes + 1 });
    else if (encoding === 'br') decoded = zlib.brotliDecompressSync(compressed, { maxOutputLength: maxDecompressedBytes + 1 });
    else throw new WebsiteRetrievalError('unsupported_encoding', 'The webpage uses an unsupported response encoding.');
  } catch (error) {
    if (error instanceof WebsiteRetrievalError) throw error;
    if (error?.code === 'ERR_BUFFER_TOO_LARGE') diagnostics.decompressedBytes = maxDecompressedBytes + 1;
    throw new WebsiteRetrievalError(error?.code === 'ERR_BUFFER_TOO_LARGE' ? 'decompressed_too_large' : 'invalid_encoding', 'The webpage could not be decoded safely.');
  }
  diagnostics.decompressedBytes = decoded.length;
  if (decoded.length > maxDecompressedBytes) throw new WebsiteRetrievalError('decompressed_too_large', 'The webpage expands beyond the safe import boundary.');
  return decoded.toString('utf8');
}

// Visual discovery opts in to a prefix. Other callers still require a complete body.
async function readVisualPrefix(response, maxBytes, maxDecompressedBytes, diagnostics, signal) {
  responseLimits(response, maxBytes, maxDecompressedBytes, diagnostics);
  const encoding = String(response.headers['content-encoding'] || 'identity').toLowerCase();
  const decoders = { gzip: zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };
  const decode = Object.hasOwn(decoders, encoding) ? decoders[encoding] : null;
  let transferClipped = false;
  async function* wire() {
    let received = 0;
    for await (const chunk of response) {
      const remaining = maxBytes - received;
      received += chunk.length;
      diagnostics.boundedBytesReceived = Math.min(received, maxBytes + 1);
      transferClipped = received > maxBytes;
      if (remaining > 0) yield chunk.subarray(0, remaining);
      if (transferClipped) return;
    }
  }

  const chunks = [];
  let size = 0;
  const cutoff = new Error('Visual prefix collected');
  let decodedClipped = false;
  const collect = new Writable({
    write(chunk, _encoding, done) {
      const remaining = maxDecompressedBytes - size;
      if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
      size += Math.min(chunk.length, remaining);
      decodedClipped = chunk.length > remaining;
      done(decodedClipped ? cutoff : undefined);
    }
  });
  try {
    if (!decode && encoding !== 'identity') {
      throw new WebsiteRetrievalError('unsupported_encoding', 'The webpage uses an unsupported response encoding.');
    }
    addAbortSignal(signal, response);
    await pipeline(wire(), ...(decode ? [decode()] : []), collect, { signal });
  } catch (error) {
    // Cutting a compressed transfer can leave a stream without its end marker.
    // Accept that specific decoder error only after our own transfer cutoff.
    if (error !== cutoff && !(transferClipped && error?.code === 'Z_BUF_ERROR')) {
      if (/^(?:Z_|ERR_PADDING_)/.test(error?.code || '')) {
        diagnostics.stage = 'decompression';
        throw new WebsiteRetrievalError('invalid_encoding', 'The webpage could not be decoded safely.');
      }
      throw error;
    }
  } finally {
    response.destroy();
  }
  signal.throwIfAborted();
  diagnostics.decompressedBytes = size + Number(decodedClipped);
  if (transferClipped || decodedClipped) {
    diagnostics.limitCode = decodedClipped && (decode || maxDecompressedBytes < maxBytes)
      ? 'decompressed_too_large' : 'response_too_large';
    diagnostics.stage = diagnostics.limitCode === 'response_too_large' ? 'response_stream' : 'decompression';
  }
  return Buffer.concat(chunks, size).toString('utf8');
}

async function retrieveWebsiteText(input, options = {}) {
  const startedAt = Date.now();
  const diagnostics = createDiagnostics();
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  const cancel = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener('abort', cancel, { once: true });
  try {
    let url = validateWebsiteUrl(input);
    let allowedOrigin = options.allowedOrigin;
    if (options.signal?.aborted) controller.abort(options.signal.reason);
    const visited = new Set();
    for (let redirects = 0; ; redirects += 1) {
      controller.signal.throwIfAborted();
      Object.assign(diagnostics, {
        addressFamily: null, dnsStarted: false, dnsCompleted: false, addressSelected: false,
        socketStarted: false, socketConnected: false, tlsStarted: false, tlsCompleted: false,
        headersReceived: false, boundedBytesReceived: 0
      });
      if (allowedOrigin && url.origin !== allowedOrigin) throw new WebsiteRetrievalError('out_of_scope', 'The source redirects outside the research site.');
      if (options.isAllowed && !options.isAllowed(url)) throw new WebsiteRetrievalError('source_restricted', 'The source is excluded by the retrieval policy.');
      if (visited.has(url.href)) throw new WebsiteRetrievalError('redirect_loop', 'The webpage redirect loop could not be followed.');
      visited.add(url.href);
      diagnostics.stage = 'dns_lookup';
      diagnostics.dnsStarted = true;
      const addresses = await resolvePublicAddresses(url.hostname.replace(/^\[|\]$/g, ''), options.lookup, diagnostics);
      controller.signal.throwIfAborted();
      diagnostics.stage = 'address_selection';
      diagnostics.addressSelected = true;
      diagnostics.addressFamily = addresses[0].family;
      const accept = options.documentType === 'stylesheet' ? 'text/css' : options.documentType === 'robots' ? 'text/plain' : options.documentType === 'sitemap' ? 'application/xml, text/xml, application/xhtml+xml' : 'text/html, application/xhtml+xml';
      const response = await requestOnce(url, addresses, { signal: controller.signal, requestImpl: options.requestImpl, diagnostics, accept });
      const status = Number(response.statusCode || 0);
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        diagnostics.stage = 'redirect';
        if (redirects >= (options.maxRedirects ?? MAX_REDIRECTS)) throw new WebsiteRetrievalError('too_many_redirects', 'The webpage has too many redirects.');
        const location = Array.isArray(response.headers.location) ? response.headers.location[0] : response.headers.location;
        if (!location) throw new WebsiteRetrievalError('invalid_redirect', 'The webpage returned an invalid redirect.');
        try { url = validateWebsiteUrl(new URL(location, url).href); } catch (error) { throw safeError(error); }
        diagnostics.redirectCount = redirects + 1;
        if (options.beforeRedirect && await options.beforeRedirect(url) === true) allowedOrigin = url.origin;
        continue;
      }
      if (status < 200 || status >= 300) { response.destroy(); const error = new WebsiteRetrievalError('http_error', 'The webpage did not return a successful response.'); error.httpStatus = status; throw error; }
      const type = String(response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      diagnostics.stage = 'content_type';
      const types = options.documentType === 'stylesheet' ? ['text/css'] : options.documentType === 'robots' ? ['text/plain'] : options.documentType === 'sitemap' ? ['application/xml', 'text/xml', 'application/xhtml+xml'] : ['text/html', 'application/xhtml+xml'];
      if (!types.includes(type)) { response.destroy(); throw new WebsiteRetrievalError('unsupported_content_type', 'Only HTML webpages are supported.'); }
      const read = options.visualPrefix ? readVisualPrefix : readBounded;
      const html = await read(response, options.maxResponseBytes ?? MAX_RESPONSE_BYTES,
        options.maxDecompressedBytes ?? MAX_DECOMPRESSED_BYTES, diagnostics, controller.signal);
      const metadata = options.includeResponseMetadata ? { internalResponse: {
        status, contentType: type, redirects: diagnostics.redirectCount,
        ...(options.visualPrefix ? responseSize(diagnostics) : {}),
        ...(diagnostics.limitCode ? { limitCode: diagnostics.limitCode, stage: diagnostics.stage } : {})
      } } : {};
      if (options.documentType) return { source: { url: url.href }, internalDocument: html, ...metadata };
      // Analysis needs navigation even on a script-only/empty page. The public
      // specific-page extractor retains its original empty-content behavior.
      if (options.includeHtml && options.allowEmpty) return { source: { url: url.href }, internalHtml: html, ...metadata, internalPolicy: { nofollow: /(?:nofollow|none)/i.test(String(response.headers['x-robots-tag'] || '')), ...(options.includeImagePolicy ? { noimageindex: /(?:noimageindex|none)/i.test(String(response.headers['x-robots-tag'] || '')) } : {}) } };
      diagnostics.stage = 'extraction';
      const extracted = extractHtmlText(html, options.extractionOptions);
      const result = { status: 'success', source: { url: url.href, title: extracted.title }, content: { text: extracted.text, truncated: extracted.truncated } };
      // HTML is exposed only to trusted server-side callers (domain analysis), never by the public extraction route.
      if (options.includeHtml === true) result.internalHtml = html;
      return result;
    }
  } catch (error) {
    let safe;
    if (controller.signal.aborted) {
      safe = options.signal?.aborted
        ? new WebsiteRetrievalError('request_cancelled', 'The webpage request was cancelled.', { cause: error })
        : new WebsiteRetrievalError('timeout', 'The webpage took too long to respond.', { cause: error });
    } else {
      safe = safeError(error);
    }
    diagnostics.normalizedErrorCode = safe.code === 'timeout' ? 'ETIMEDOUT' : normalizeNodeErrorCode(error);
    diagnostics.errorName = sanitizedErrorName(error);
    diagnostics.finalStableErrorCode = safe.code;
    diagnostics.elapsedMs = Math.max(0, Date.now() - startedAt);
    Object.defineProperty(safe, 'diagnostics', { value: diagnosticSnapshot(diagnostics), enumerable: false });
    throw safe;
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', cancel);
  }
}

function responseSize(metrics = {}) {
  const { declaredBytes, boundedBytesReceived, decompressedBytes, maxResponseBytes, maxDecompressedBytes } = metrics;
  return { declaredBytes, boundedBytesReceived, decompressedBytes, maxResponseBytes, maxDecompressedBytes };
}

module.exports = { responseSize, retrieveWebsiteText, requestOnce, readBounded, WebsiteRetrievalError, MAX_REDIRECTS, MAX_RESPONSE_BYTES, MAX_DECOMPRESSED_BYTES, TIMEOUT_MS };
