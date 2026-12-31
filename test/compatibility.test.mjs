import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import manifest from '../package.json' with { type: 'json' }
import { applyGoalHistory, createGoalHistoryState, viewGoalHistory } from '../lib/fold.js'

// Supply an isolated npm prefix to exercise the real installer and strict goal
// projection alongside the history fold, without adding a host to the plugin.
const hostPrefix = process.env.DSH_TEST_HOST
let nativeGoal
if (hostPrefix) {
  const fromHost = createRequire(resolve(hostPrefix, 'package.json'))
  const { getDshRuntimeVersion, evaluatePluginCompatibility } = fromHost('@deepseek-ai/dsh-app-boot')
  nativeGoal = fromHost('@deepseek-ai/dsh-goal').goalProjectionDefinition
  test(`DSH ${getDshRuntimeVersion()} accepts the plugin without exemptions`, () => {
    assert.equal(getDshRuntimeVersion(), fromHost('@deepseek-ai/dsh/package.json').version)
    assert.equal(evaluatePluginCompatibility(manifest), undefined)
    assert.equal(typeof nativeGoal.apply, 'function')
  })
}

function compareWithHost(events) {
  let host = nativeGoal.init()
  let history = createGoalHistoryState()
  for (const event of events) {
    host = nativeGoal.apply(host, event)
    history = applyGoalHistory(history, event)
    assert.equal(host.failure, null)
    const [goal] = viewGoalHistory(history).goals
    if (!host.current) {
      assert.equal(goal, undefined)
      continue
    }
    const { goal: snapshot, roundsStarted } = host.current
    assert.equal(goal.id, snapshot.id)
    assert.equal(goal.status, snapshot.phase)
    assert.equal(goal.objective, snapshot.objective)
    assert.equal(goal.revision, snapshot.revision)
    assert.equal(goal.maxGoalRounds, snapshot.maxGoalRounds)
    assert.equal(goal.roundsStarted, roundsStarted)
  }
}

test('the Host projection and each Web injection declare the supported DSH releases', () => {
  // 0.2.0-rc.2 checks the DSH peers directly. Later hosts can override them with engines.dsh.
  assert.equal(manifest.engines.dsh, undefined)
  const peers = Object.entries(manifest.peerDependencies)
    .filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
  const services = ['@deepseek-ai/dsh-session-projection', ...manifest.dsh.client.inject]
  assert.deepEqual(peers.map(([name]) => name).sort(), services.sort())
  for (const [name, range] of peers) {
    const versions = range.split('||').map(version => version.trim())
    for (const version of [
      '0.2.0-rc.2', '0.2.1-rc.2', '0.2.2-rc.1', '0.2.2-rc.3', '0.2.2-rc.5', '0.3.0-rc.1', '0.3.0-rc.2',
      '0.3.0-rc.3', '0.3.0-rc.4', '0.3.0-rc.5', '0.4.0-rc.1', '0.4.0-rc.2',
    ]) {
      assert.ok(versions.includes(version), `${name} is missing ${version}`)
    }
  }
})

// Event positions from the Web runs in docs/development.md. Keep only the
// fields the projection reads, with a local goal id and relative timestamps.
for (const [version, positions] of [
  ['0.2.0-rc.2', [18, 20, 25, 27, 32, 39, 42, 44, 52]],
  ['0.2.1-rc.2 / 0.2.2-rc.1 / 0.2.2-rc.5', [17, 21, 26, 28, 33, 40, 43, 45, 53]],
]) {
  test(`DSH ${version} restores an edited goal and counts only its three settlements`, () => {
    const [before, create, first, edit, second, round, third, complete, after] = positions
    const change = (seq, operation, revision) => ({
      type: 'goal/change', seq, time: seq,
      data: {
        kind: 'goal/change', version: 1, operation,
        goal: {
          id: 'g', revision, phase: operation === 'complete' ? 'complete' : 'active',
          objective: revision === 1 ? 'DGH original' : 'DGH revised',
          maxGoalRounds: revision === 1 ? 3 : 5,
        },
        roundsStarted: operation === 'complete' ? 1 : 0,
        createdAt: create, updatedAt: seq,
      },
    })
    const reply = (seq, inputTokens, outputTokens, cacheReadTokens = 0, cacheWriteTokens = 0) => ({
      type: 'assistant/message', seq, time: seq,
      data: { usage: {
        inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens,
        totalTokens: inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens,
      } },
    })
    const initial = [
      reply(before, 800, 80), change(create, 'create', 1), reply(first, 100, 10, 20, 2),
      change(edit, 'edit', 2), reply(second, 200, 20, 40, 4),
    ]
    const continuation = {
      type: 'user/message', seq: round, time: round,
      data: { source: { kind: 'goal', goalId: 'g', revision: 2, round: 1 } },
    }
    const closing = [reply(third, 300, 30, 60, 6), change(complete, 'complete', 3), reply(after, 900, 90)]
    const saved = JSON.parse(JSON.stringify(initial.reduce(applyGoalHistory, createGoalHistoryState())))
    const admitted = applyGoalHistory(saved, continuation)
    assert.equal(admitted.goals[0].roundsStarted, 1)
    const restored = closing.reduce(applyGoalHistory, admitted)
    const events = [...initial, continuation, ...closing]
    if (nativeGoal) compareWithHost(events)
    const replay = events.reduce(applyGoalHistory, createGoalHistoryState())
    assert.deepEqual(restored, replay)
    const [goal] = viewGoalHistory(restored).goals
    assert.deepEqual(goal.changes.map(c => [c.seq, c.objective, c.maxGoalRounds]), [
      [create, 'DGH original', 3], [edit, 'DGH revised', 5], [complete, 'DGH revised', 5],
    ])
    assert.equal(goal.status, 'complete')
    assert.deepEqual(goal.usage, {
      inputTokens: 600, outputTokens: 60, cacheReadTokens: 120, cacheWriteTokens: 12,
      totalTokens: 792, samples: 3,
    })
  })
}
