import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

import { fetchRepoSummary } from '../src/github-api.js';

function mockResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

test('returns repository metadata', async () => {
  mock.method(globalThis, 'fetch', async () =>
    mockResponse(200, {
      full_name: 'reposutra/demo',
      default_branch: 'main',
      license: { name: 'MIT License' },
      open_issues_count: 5,
    })
  );

  try {
    const result = await fetchRepoSummary('reposutra', 'demo');
    assert.deepEqual(result, {
      fullName: 'reposutra/demo',
      branch: 'main',
      license: 'MIT License',
      openIssues: 5,
    });
  } finally {
    mock.restoreAll();
  }
});

test('handles null license safely', async () => {
  mock.method(globalThis, 'fetch', async () =>
    mockResponse(200, {
      full_name: 'reposutra/demo',
      default_branch: 'main',
      license: null,
      open_issues_count: 0,
    })
  );

  try {
    const result = await fetchRepoSummary('reposutra', 'demo');
    assert.equal(result.license, 'No license');
  } finally {
    mock.restoreAll();
  }
});

test('handles repository not found', async () => {
  mock.method(globalThis, 'fetch', async () => mockResponse(404, {}));

  try {
    await assert.rejects(
      fetchRepoSummary('unknown', 'missing'),
      /Repository not found or inaccessible/
    );
  } finally {
    mock.restoreAll();
  }
});

test('handles API rate limiting', async () => {
  mock.method(globalThis, 'fetch', async () => mockResponse(429, {}));

  try {
    await assert.rejects(
      fetchRepoSummary('reposutra', 'demo'),
      /rate limit reached/
    );
  } finally {
    mock.restoreAll();
  }
});

test('handles network failures', async () => {
  mock.method(globalThis, 'fetch', async () => {
    throw new Error('Network unavailable');
  });

  try {
    await assert.rejects(
      fetchRepoSummary('reposutra', 'demo'),
      /Unable to connect to GitHub API/
    );
  } finally {
    mock.restoreAll();
  }
});

test('handles invalid JSON', async () => {
  mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError('Invalid JSON');
    },
  }));

  try {
    await assert.rejects(
      fetchRepoSummary('reposutra', 'demo'),
      /invalid JSON response/
    );
  } finally {
    mock.restoreAll();
  }
});

test('rejects missing repository identifiers', async () => {
  await assert.rejects(
    fetchRepoSummary('', ''),
    /Repository owner and name are required/
  );
});

test('handles missing metadata fields', async () => {
  mock.method(globalThis, 'fetch', async () => mockResponse(200, {}));

  try {
    const result = await fetchRepoSummary('reposutra', 'demo');
    assert.deepEqual(result, {
      fullName: 'reposutra/demo',
      branch: null,
      license: 'No license',
      openIssues: 0,
    });
  } finally {
    mock.restoreAll();
  }
});
