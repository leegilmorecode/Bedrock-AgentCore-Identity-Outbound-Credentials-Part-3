import { readFileSync } from 'node:fs';

type Outputs = Record<string, Record<string, string>>;

const outputs: Outputs = JSON.parse(
  readFileSync(new URL('../infra/cdk-outputs.json', import.meta.url), 'utf8'),
);
const stack = Object.values(outputs).find(
  ({ DistributionUrl }) => DistributionUrl,
);
if (!stack?.DistributionUrl) {
  throw new Error('No DistributionUrl in infra/cdk-outputs.json, deploy first');
}
const baseUrl = stack.DistributionUrl;

async function check(name: string, run: () => Promise<string>) {
  const started = Date.now();
  try {
    const detail = await run();
    console.log(`✓ ${name} (${Date.now() - started}ms) ${detail}`);
  } catch (error) {
    console.error(`✗ ${name}: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}

async function expectOk(path: string, init?: RequestInit) {
  const response = await fetch(`${baseUrl}${path}`, init);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response;
}

await check('console is served', async () => {
  const html = await (await expectOk('/')).text();
  if (!html.includes('Disruption Desk')) throw new Error('unexpected page');
  return 'index.html';
});

await check('desk status', async () => {
  const status = await (await expectOk('/v1/status')).json();
  return JSON.stringify(status);
});

await check('report streams a recovery plan', async () => {
  const response = await expectOk('/v1/disruptions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      report:
        'Unit failure on the up line at Grantham at 11:00, 1A05 stopped in the platform',
    }),
  });
  const body = await response.text();
  const events = body
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => JSON.parse(line.slice(5)));
  const kinds = events.map(({ kind }) => kind).filter(Boolean);
  const tools = events.filter(({ kind }) => kind === 'tool');
  if (!kinds.includes('plan')) {
    throw new Error(`no plan event, saw: ${kinds.join(', ') || 'nothing'}`);
  }
  const failed = tools.filter(({ status }) => status === 'error');
  if (failed.length) {
    throw new Error(
      failed.map(({ tool, detail }) => `${tool}: ${detail}`).join('; '),
    );
  }
  // every tool is served by the gateway, which brings each team's own token
  if (!tools.length) throw new Error('the agent called no tools');
  return tools.map(({ tool }) => tool).join(' → ');
});

// only the gateway holds a team's credential, so a call without a token, or with a made-up one, is
// refused by api gateway before it reaches the team's function
const teamApis = [
  { name: 'Timetable', path: '/services/affected-by-blockage' },
  { name: 'Fleet', path: '/units/available-near' },
  { name: 'Incident', path: '/incidents/record' },
  { name: 'RouteKnowledge', path: '/route-knowledge/search' },
];

const callers: Record<string, Record<string, string>> = {
  'no token': {},
  'made-up token': { authorization: 'Bearer not-a-real-token' },
};

for (const { name, path } of teamApis) {
  await check(`${name} api refuses callers without its token`, async () => {
    const output = `${name}ApiUrl`;
    const apiUrl = Object.values(outputs).find((stack) => stack[output])?.[
      output
    ];
    if (!apiUrl) throw new Error(`No ${output} in infra/cdk-outputs.json`);

    for (const [caller, headers] of Object.entries(callers)) {
      const response = await fetch(`${apiUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: '{}',
      });
      if (response.status !== 401) {
        throw new Error(`${caller}: expected a 401, got ${response.status}`);
      }
    }
    return Object.keys(callers).join(' and ');
  });
}
