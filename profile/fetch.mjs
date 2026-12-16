import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub data fetch.');
  process.exit(0);
}

const config = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(root, 'profile/config.json'), 'utf8'));
const query = `query Profile($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){login name followers{totalCount} repositories(ownerAffiliations:OWNER,privacy:PUBLIC,first:100,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{name stargazerCount primaryLanguage{name color} languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}} pullRequests{totalCount} issues{totalCount} contributionsCollection(from:$from,to:$to){totalCommitContributions totalPullRequestContributions totalIssueContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
const now = new Date();
const from = new Date(now); from.setUTCFullYear(from.getUTCFullYear() - 1); from.setUTCHours(0, 0, 0, 0);
const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-cards-builder' },
  body: JSON.stringify({ query, variables: { login: config.username, from: from.toISOString(), to: now.toISOString() } })
});
if (!response.ok) throw new Error(`GitHub GraphQL request failed: ${response.status} ${response.statusText}`);
const payload = await response.json();
if (payload.errors?.length) throw new Error(payload.errors.map((error) => error.message).join('; '));
const user = payload.data?.user;
if (!user) throw new Error(`GitHub user not found: ${config.username}`);
const repos = user.repositories.nodes;
const languageSizes = {};
for (const repo of repos) for (const edge of repo.languages.edges) languageSizes[edge.node.name] = (languageSizes[edge.node.name] ?? 0) + edge.size;
const days = user.contributionsCollection.contributionCalendar.weeks.flatMap((week) => week.contributionDays);
const streaks = [];
let streak = [];
for (const day of days) {
  if (day.contributionCount > 0) streak.push(day.date);
  else { if (streak.length) streaks.push(streak); streak = []; }
}
if (streak.length) streaks.push(streak);
const longest = streaks.sort((a, b) => b.length - a.length)[0] ?? [];
let current = 0;
for (const day of [...days].reverse()) { if (day.contributionCount > 0) current++; else break; }
const data = {
  fetchedAt: now.toISOString(),
  username: user.login,
  followers: user.followers.totalCount,
  repos: user.repositories.totalCount,
  stars: repos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
  commits: user.contributionsCollection.totalCommitContributions,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  contributions: user.contributionsCollection.contributionCalendar.totalContributions,
  currentStreak: current,
  longestStreak: longest.length,
  longestStreakStart: longest[0] ?? null,
  longestStreakEnd: longest.at(-1) ?? null,
  days,
  languages: Object.entries(languageSizes).map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
  publicRepositories: repos.map(({ name, stargazerCount, primaryLanguage }) => ({ name, stargazerCount, language: primaryLanguage?.name ?? null }))
};
const output = resolve(root, 'profile/data/github.json');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Saved GitHub data for ${user.login} to profile/data/github.json`);
