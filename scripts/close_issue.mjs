import { execSync } from 'node:child_process';

function getGitHubToken() {
  const out = execSync('git credential fill', {
    input: 'protocol=https\nhost=github.com\n',
    encoding: 'utf-8',
  });
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('password=')) {
      return line.slice('password='.length).trim();
    }
  }
  throw new Error('GitHub token not found in git credentials');
}

const REPO = 'sciarramartin/PROYECTO-PPS-GESTION-DE-EQUIPAMIENTO';

async function main() {
  const [issueNum, comment] = process.argv.slice(2);
  if (!issueNum || !comment) {
    console.error('Usage: node scripts/close_issue.mjs <issueNumber> "<comment>"');
    process.exit(1);
  }
  const token = getGitHubToken();
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'Antigravity-Agent',
    'Content-Type': 'application/json',
  };

  const cRes = await fetch(`https://api.github.com/repos/${REPO}/issues/${issueNum}/comments`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ body: comment }),
  });
  if (!cRes.ok) throw new Error(`Comment failed: ${await cRes.text()}`);

  const pRes = await fetch(`https://api.github.com/repos/${REPO}/issues/${issueNum}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ state: 'closed', state_reason: 'completed' }),
  });
  if (!pRes.ok) throw new Error(`Close failed: ${await pRes.text()}`);

  console.log(`Issue #${issueNum} commented and closed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
