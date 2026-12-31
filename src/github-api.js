/**
 * Fetches repository summary metadata from the public GitHub REST API.
 * Handles missing licenses, HTTP errors, rate limiting, invalid JSON, and network failures.
 */
export async function fetchRepoSummary(owner, repo) {
  const cleanOwner = typeof owner === 'string' ? owner.trim() : '';
  const cleanRepo = typeof repo === 'string' ? repo.trim() : '';

  if (!cleanOwner || !cleanRepo) {
    throw new Error('Repository owner and name are required.');
  }

  const url = `https://api.github.com/repos/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}`;

  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
  } catch {
    throw new Error('Unable to connect to GitHub API.');
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Repository not found or inaccessible.');
    }

    if (response.status === 403 || response.status === 429) {
      throw new Error('GitHub API access denied or rate limit reached.');
    }

    throw new Error(`GitHub API request failed: ${response.status}`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('GitHub returned an invalid JSON response.');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('GitHub returned invalid repository data.');
  }

  return {
    fullName: data.full_name ?? `${cleanOwner}/${cleanRepo}`,
    branch: data.default_branch ?? null,
    license: data.license?.name ?? 'No license',
    openIssues: data.open_issues_count ?? 0,
  };
}
