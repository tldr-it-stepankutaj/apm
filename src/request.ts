// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS104: Avoid inline assignments
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
const npm = require('./npm-config');
const { fetch, Agent, ProxyAgent } = require('undici');
const { Readable, PassThrough } = require('stream');

const config = require('./apm');

const loadNpm = function(callback) {
  const npmOptions = {
    userconfig: config.getUserConfigPath(),
    globalconfig: config.getGlobalConfigPath()
  };
  return npm.load(npmOptions, callback);
};

const configureRequest = (requestOptions, callback) => loadNpm(function() {
  let left;
  if (requestOptions.proxy == null) { requestOptions.proxy = npm.config.get('https-proxy') || npm.config.get('proxy') || process.env.HTTPS_PROXY || process.env.HTTP_PROXY; }
  if (requestOptions.strictSSL == null) { requestOptions.strictSSL = npm.config.get('strict-ssl'); }

  const userAgent = (left = npm.config.get('user-agent')) != null ? left : `AtomiumApm/${require('../package.json').version}`;
  if (requestOptions.headers == null) { requestOptions.headers = {}; }
  if (requestOptions.headers['User-Agent'] == null) { requestOptions.headers['User-Agent'] = userAgent; }
  return callback();
});

let debugEnabled = false;
const dispatchers = new Map();

// One connection pool per (proxy, strictSSL) combination.
const getDispatcher = ({proxy, strictSSL}) => {
  const key = `${proxy || ''}|${strictSSL === false ? 'insecure' : 'strict'}`;
  let dispatcher = dispatchers.get(key);
  if (dispatcher == null) {
    const tls = {rejectUnauthorized: strictSSL !== false};
    dispatcher = proxy
      ? new ProxyAgent({uri: proxy, requestTls: tls, proxyTls: tls})
      : new Agent({connect: tls});
    dispatchers.set(key, dispatcher);
  }
  return dispatcher;
};

const buildUrl = ({url, uri, qs}) => {
  const target = new URL(url != null ? url : uri);
  for (const [key, value] of Object.entries(qs != null ? qs : {})) {
    if (value != null) { target.searchParams.set(key, String(value)); }
  }
  return target;
};

// Performs the request and resolves to {response, body, stream}. Mirrors the
// shape the old `request` module handed to callbacks: response.statusCode,
// response.headers and a body that is parsed JSON when `json` is set.
const perform = async (method, requestOptions, {stream = false} = {}) => {
  const headers = Object.assign({}, requestOptions.headers);
  let body;
  if (requestOptions.body != null) {
    if (requestOptions.json || (typeof requestOptions.body === 'object' && !Buffer.isBuffer(requestOptions.body))) {
      body = JSON.stringify(requestOptions.body);
      if (!Object.keys(headers).some(name => name.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
    } else {
      body = requestOptions.body;
    }
  }
  if (requestOptions.json && !Object.keys(headers).some(name => name.toLowerCase() === 'accept')) {
    headers.Accept = 'application/json';
  }

  const target = buildUrl(requestOptions);
  if (debugEnabled) { console.error(`${method} ${target}`); }

  let result;
  try {
    result = await fetch(target, {
      method,
      headers,
      body,
      redirect: 'follow',
      dispatcher: getDispatcher(requestOptions)
    });
  } catch (fetchError) {
    // undici reports the real failure (ENOTFOUND, ECONNRESET, ...) as `cause`.
    const cause = fetchError.cause != null ? fetchError.cause : fetchError;
    const error = new Error(cause.message != null ? cause.message : String(cause));
    error.code = cause.code;
    throw error;
  }

  const response = {
    statusCode: result.status,
    statusMessage: result.statusText,
    headers: Object.fromEntries(result.headers.entries())
  };
  if (stream) {
    return {response, stream: Readable.fromWeb(result.body)};
  }

  const text = await result.text();
  let parsed = text;
  if (requestOptions.json) {
    try {
      parsed = text.length > 0 ? JSON.parse(text) : undefined;
    } catch (parseError) {
      parsed = text;
    }
  }
  return {response, body: parsed};
};

const RETRYABLE = ['ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET'];

// Runs `work` and hands the outcome to a node-style callback outside of the
// promise chain, so an exception in the callback is never mistaken for a
// failed request.
const withCallback = (work, callback) => {
  work().then(
    ({response, body}) => process.nextTick(() => callback(null, response, body)),
    error => process.nextTick(() => callback(error))
  );
};

const send = (method, requestOptions, callback) => configureRequest(requestOptions, () => {
  let retryCount = requestOptions.retries != null ? requestOptions.retries : 0;
  let requestsMade = 0;
  const attempt = async () => {
    requestsMade++;
    try {
      return await perform(method, requestOptions);
    } catch (error) {
      if (retryCount > 0 && RETRYABLE.includes(error.code)) {
        retryCount--;
        return attempt();
      }
      if (error.message && requestsMade > 1) {
        error.message += ` (${requestsMade} attempts)`;
      }
      throw error;
    }
  };
  withCallback(attempt, callback);
});

module.exports = {
  get(requestOptions, callback) {
    return send('GET', requestOptions, callback);
  },

  del(requestOptions, callback) {
    return send('DELETE', requestOptions, callback);
  },

  post(requestOptions, callback) {
    return send('POST', requestOptions, callback);
  },

  // Streams the response body. The stream emits a `response` event with
  // {statusCode, headers} (like the old `request` stream) and an `error`
  // event when the request itself fails.
  createReadStream(requestOptions, callback) {
    return configureRequest(requestOptions, () => {
      perform('GET', requestOptions, {stream: true}).then(
        ({response, stream}) => process.nextTick(() => {
          callback(stream);
          process.nextTick(() => stream.emit('response', response));
        }),
        error => process.nextTick(() => {
          const stream = new PassThrough();
          callback(stream);
          process.nextTick(() => stream.destroy(error));
        })
      );
    });
  },

  getErrorMessage(response, body) {
    if ((response != null ? response.statusCode : undefined) === 503) {
      return 'atomium.app is temporarily unavailable, please try again later.';
    } else {
      let left;
      return (left = (body != null ? body.message : undefined) != null ? (body != null ? body.message : undefined) : (body != null ? body.error : undefined)) != null ? left : body;
    }
  },

  debug(debug) {
    return debugEnabled = Boolean(debug);
  }
};
