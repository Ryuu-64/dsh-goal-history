import test from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../package.json' with { type: 'json' }

test('the Host projection and each Web injection declare the supported DSH releases', () => {
  // DSH checks every DSH peer at install and startup unless engines.dsh overrides them.
  assert.equal(manifest.engines.dsh, undefined)
  const peers = Object.entries(manifest.peerDependencies)
    .filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
  const services = ['@deepseek-ai/dsh-session-projection', ...manifest.dsh.client.inject]
  assert.deepEqual(peers.map(([name]) => name).sort(), services.sort())
  for (const [name, range] of peers) {
    const versions = range.split('||').map(version => version.trim())
    for (const version of ['0.2.2-rc.3', '0.2.2-rc.5', '0.3.0-rc.1', '0.3.0-rc.2']) {
      assert.ok(versions.includes(version), `${name} is missing ${version}`)
    }
  }
})
