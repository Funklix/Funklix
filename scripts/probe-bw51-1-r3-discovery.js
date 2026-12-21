'use strict';

const { resolve } = require('node:path');
const { retrieveWebsiteText, WebsiteRetrievalError, responseSize } = require('../api/_website-retrieval');

const site = 'https://www.tl-dr.tv/';
const allowed = new Set(['https://www.tl-dr.tv', 'https://tl-dr.tv']);
const baseline = process.argv[2];
const { discover } = baseline
  ? require(resolve(baseline, 'api/_brand-kit-discovery.js'))
  : require('../api/_brand-kit-discovery');
const safeUrl = input => {
  const url = new URL(input);
  return url.origin + url.pathname;
};

async function run() {
  const resources = [];
  const isAllowed = url => allowed.has(url.origin);
  try {
    const result = await discover(site, {
      async retrieve(href, options) {
        const resource = { type: options.documentType || 'html', url: safeUrl(href) };
        resources.push(resource);
        try {
          if (!isAllowed(new URL(href))) throw new WebsiteRetrievalError('source_restricted', 'Outside the live probe allowlist.');
          const response = await retrieveWebsiteText(href, {
            ...options, includeResponseMetadata: true,
            isAllowed: url => isAllowed(url) && (!options.isAllowed || options.isAllowed(url)),
            beforeRedirect: options.beforeRedirect
              ? url => isAllowed(url) && options.beforeRedirect(url) : undefined
          });
          Object.assign(resource, response.internalResponse, { url: safeUrl(response.source.url) });
          return response;
        } catch (error) {
          Object.assign(resource, {
            code: error.code, status: error.httpStatus, stage: error.diagnostics?.stage,
            ...responseSize(error.diagnostics)
          });
          throw error;
        }
      }
    });
    const usable = result.colors.length > 0 && result.fonts.some(font => font.status !== 'system');
    console.log(JSON.stringify({ baseline: !!baseline, usable, resources, ...result }, null, 2));
    if (!usable && !baseline) process.exitCode = 1;
  } catch (error) {
    console.log(JSON.stringify({ baseline: !!baseline, usable: false, resources, issue: error.discoveryIssue }, null, 2));
    if (!baseline) process.exitCode = 1;
  }
}
void run();
