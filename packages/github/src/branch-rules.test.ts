import { describe, expect, it } from 'vitest';
import { requiresCodeOwnerReview, type RawBranchRule } from './branch-rules.ts';
import { GitHubClient } from './client.ts';
import { FakeFetch, fakeTokens, loadFixture } from './fake-fetch.ts';

const RULES = loadFixture('branch-rules-main.json') as RawBranchRule[];

describe('requiresCodeOwnerReview', () => {
  it('reads require_code_owner_review on a pull_request rule', () => {
    expect(requiresCodeOwnerReview(RULES)).toBe(true);
  });

  it('is false for a pull_request rule without it, and for a branch without rules', () => {
    const soft = RULES.map((rule) => (rule.type === 'pull_request' ? { ...rule, parameters: { require_code_owner_review: false } } : rule));
    expect(requiresCodeOwnerReview(soft)).toBe(false);
    expect(requiresCodeOwnerReview(RULES.filter((rule) => rule.type !== 'pull_request'))).toBe(false);
    expect(requiresCodeOwnerReview([])).toBe(false);
  });
});

describe('branchRules', () => {
  it('asks the branch rules and keeps the ETag', async () => {
    const fake = new FakeFetch([{ body: RULES, headers: { etag: 'W/"r1"' } }]);
    const result = await new GitHubClient(fakeTokens, fake.fn).branchRules('acme/app', 'main', null);
    expect(result).toEqual({ notModified: false, requiresCodeOwnerReview: true, etag: 'W/"r1"' });
    expect(fake.requests[0]?.url).toBe('https://api.github.com/repos/acme/app/rules/branches/main?per_page=100');
    expect(fake.requests[0]?.headers['if-none-match']).toBeUndefined();
  });

  it('keeps the slashes of a branch name and sends the previous ETag', async () => {
    const fake = new FakeFetch([{ status: 304 }]);
    const result = await new GitHubClient(fakeTokens, fake.fn).branchRules('acme/app', 'release/1.2', 'W/"r1"');
    expect(result).toEqual({ notModified: true });
    expect(fake.requests[0]?.url).toBe('https://api.github.com/repos/acme/app/rules/branches/release/1.2?per_page=100');
    expect(fake.requests[0]?.headers['if-none-match']).toBe('W/"r1"');
  });

  it('answers not known for a repo the token cannot see', async () => {
    const fake = new FakeFetch([{ status: 404, body: { message: 'Not Found' } }]);
    expect(await new GitHubClient(fakeTokens, fake.fn).branchRules('acme/secret', 'main', null)).toEqual({ notModified: false, requiresCodeOwnerReview: null, etag: null });
  });

  it('throws on a server error', async () => {
    const fake = new FakeFetch([{ status: 502, body: { message: 'Bad Gateway' } }]);
    await expect(new GitHubClient(fakeTokens, fake.fn).branchRules('acme/app', 'main', null)).rejects.toThrow();
  });
});
