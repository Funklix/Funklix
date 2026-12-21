'use strict';

const { discover } = require('../api/_brand-kit-discovery');
const { retrieveWebsiteText } = require('../api/_website-retrieval');

const sites = ['https://www.tl-dr.tv/', 'https://www.wikipedia.org/'];

async function probe(url) {
  const resources = [];
  function record(href, options, response, failure) {
    const source = new URL(response?.source.url || href);
    source.search = '';
    source.hash = '';
    resources.push({
      type: options.documentType || 'html', url: source.href, ...response?.internalResponse,
      ...(failure ? { failure } : {})
    });
  }
  try {
    const result = await discover(url, {
      async retrieve(href, options) {
        try {
          const response = await retrieveWebsiteText(href, { ...options, includeResponseMetadata: true });
          record(href, options, response);
          return response;
        } catch (error) {
          record(href, options, null, error?.httpStatus ?? error?.code ?? 'service');
          throw error;
        }
      }
    });
    const usable = result.colors.length > 0 && result.fonts.some(font => font.status !== 'system');
    return { url, liveVerification: usable ? 'colors_and_typography' : 'incomplete', resources, ...result };
  } catch (error) {
    return { url, liveVerification: 'failed', resources, issue: error.discoveryIssue || { category: 'service' } };
  }
}

(async () => {
  for (const site of sites) {
    const result = await probe(site);
    console.log(JSON.stringify(result, null, 2));
    if (result.liveVerification !== 'colors_and_typography') process.exitCode = 1;
  }
})();
