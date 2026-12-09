export type MockEnvironment = { MOCK_STRIPE?: string; MOCK_DOCUSIGN?: string; MOCK_NOTIFICATIONS?: string };
export function requireMock(env: MockEnvironment, flag: keyof MockEnvironment) {
  if (env[flag] !== 'true') throw Object.assign(new Error(`${flag} disabled on this server`), {status:503});
}
