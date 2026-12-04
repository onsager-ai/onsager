const status = {
  name: 'HTTP status',
  verdict: 'pass',
  description: 'HTTP status equals 200.',
};

const health = {
  id: 'AC-1',
  verdict: 'pass',
  description: 'The service health endpoint reports ready.',
  checks: [{
    id: 'AC-1.1',
    name: 'Service health',
    operation: 'GET /ready',
    verdict: 'pass',
    assertions: [status, { name: 'Readiness', verdict: 'pass', description: 'Readiness equals ready.' }],
    layer: 'API',
    durationMs: 3,
    steps: [{
      id: 'readiness',
      verdict: 'pass',
      description: 'api/call · GET /ready · HTTP 200 · 2 ms',
      outputLabel: 'Response body',
      output: { status: 'ready' },
    }],
  }],
};

function homepage(verdict) {
  const failed = verdict === 'fail';
  return {
    id: 'AC-2',
    verdict,
    description: 'The homepage displays the workspace title.',
    checks: [{
      id: 'AC-2.1',
      name: 'Homepage',
      operation: 'GET /',
      verdict,
      headline: failed ? 'The homepage returned a setup page' : 'The homepage displayed the workspace title',
      summary: failed ? 'GET / returned HTTP 200. The response title assertion failed.' : 'Both homepage assertions passed.',
      assertions: [status, {
        name: 'Response title',
        verdict,
        description: 'Title equals Example Workspace.',
        expected: 'Example Workspace',
        observed: failed ? 'Welcome to setup' : 'Example Workspace',
        expression: '$steps.homepage.outputs.body.title == "Example Workspace"',
      }],
      layer: 'API',
      durationMs: 4,
      steps: [{
        id: 'homepage',
        verdict,
        description: 'api/call · GET / · HTTP 200 · 3 ms',
        outputLabel: 'Response body',
        output: { title: failed ? 'Welcome to setup' : 'Example Workspace' },
      }],
    }],
  };
}

const definition = `verification: Workspace homepage
criteria:
- id: AC-1
  description: The service health endpoint reports ready.
- id: AC-2
  description: The homepage displays the workspace title.`;

export const example = {
  verifications: [{
    id: 'workspace',
    name: 'workspace',
    runs: [{
      id: 'example-workspace-2',
      number: 2,
      state: 'Finished',
      verdict: 'pass',
      startedAt: '2026-01-15T10:22:48Z',
      finishedAt: '2026-01-15T10:22:48.017Z',
      durationMs: 17,
      definition,
      criteria: [health, homepage('pass')],
    }, {
      id: 'example-workspace-1',
      number: 1,
      state: 'Finished',
      verdict: 'fail',
      startedAt: '2026-01-15T10:18:48Z',
      finishedAt: '2026-01-15T10:18:48.011Z',
      durationMs: 11,
      definition,
      criteria: [health, homepage('fail')],
    }],
  }, {
    id: 'export',
    name: 'export',
    runs: [{
      id: 'example-export-1',
      number: 1,
      state: 'Finished',
      verdict: 'inconclusive',
      startedAt: '2026-01-14T14:17:16Z',
      finishedAt: '2026-01-14T14:17:16.017Z',
      durationMs: 17,
      definition: 'A generated report can be opened by the export worker.',
      criteria: [{
        id: 'AC-1',
        description: 'The export worker can open the generated report.',
        verdict: 'inconclusive',
        checks: [{
          id: 'AC-1.1',
          name: 'Read report',
          verdict: 'inconclusive',
          assertions: [],
          steps: [],
          observation: {
            headline: 'The check lacked a recorded observation',
            reason: 'missing_observation',
            title: 'Missing observation',
            step: 'open-report',
            description: 'could not open the generated report.',
            error: 'Unable to open report.json: file not found.',
            diagnostic: {
              step: 'check-output-directory',
              description: 'The diagnostic found the output directory empty. The recorded check outcome was Inconclusive.',
            },
          },
        }],
      }],
    }],
  }],
};
