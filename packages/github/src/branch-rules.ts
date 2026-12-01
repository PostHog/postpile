// Branch rules (DESIGN.md "Picked, pulled in or routed"): does a base branch
// require a code owner's approval to merge? Read from the rulesets that
// apply to the branch, which any reader of the repo may see. Legacy branch
// protection is not read: REST needs admin for it, and GraphQL's
// `branchProtectionRule` answers null to readers (checked 2026-12-01).
import { errorFromResponse, type GitHubHttp } from './http.ts';
import type { BranchRulesResult } from './reader.ts';

/** One rule as `GET /repos/{owner}/{repo}/rules/branches/{branch}` lists it; only what is read here. */
export interface RawBranchRule {
  type: string;
  parameters?: { require_code_owner_review?: boolean };
}

/** "acme/app", "release/1.2" -> "repos/acme/app/rules/branches/release/1.2?per_page=100". */
function branchRulesPath(repo: string, branch: string): string {
  const [owner = '', name = ''] = repo.split('/');
  const encodedBranch = branch.split('/').map(encodeURIComponent).join('/');
  return `repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/rules/branches/${encodedBranch}?per_page=100`;
}

/** A pull_request rule asks for code owner review. No rule at all is no requirement. */
export function requiresCodeOwnerReview(rules: RawBranchRule[]): boolean {
  return rules.some((rule) => rule.type === 'pull_request' && rule.parameters?.require_code_owner_review === true);
}

/**
 * The rules that apply to one branch, first page only (100 rules, far past
 * a real branch). Sends the previous ETag, so an unchanged answer costs a
 * 304. A repo the token cannot see (403, 404) answers null: not known.
 */
export async function readBranchRules(http: GitHubHttp, repo: string, branch: string, etag: string | null): Promise<BranchRulesResult> {
  const response = await http.request('GET', branchRulesPath(repo, branch), { headers: etag ? { 'if-none-match': etag } : {} });
  if (response.status === 304) {
    return { notModified: true };
  }
  if (response.status === 403 || response.status === 404) {
    return { notModified: false, requiresCodeOwnerReview: null, etag: null };
  }
  if (!response.ok) {
    throw await errorFromResponse('GET branch rules', response);
  }
  const rules = (await response.json()) as RawBranchRule[];
  return { notModified: false, requiresCodeOwnerReview: requiresCodeOwnerReview(rules), etag: response.headers.get('etag') };
}
