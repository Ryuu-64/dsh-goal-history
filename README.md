# dsh-goal-history · Goal History for DeepSeek Harness

English | [简体中文](https://github.com/Ryuu-64/dsh-goal-history/blob/main/docs/README.zh-CN.md)

npm: [@ryuu-64/dsh-goal-history](https://www.npmjs.com/package/@ryuu-64/dsh-goal-history) · Maintained by [Ryuu-64](https://github.com/Ryuu-64). · [Plugin page](https://www.ryuu64.top/dsh/en/dsh-goal-history/)

Keep a conversation's goals reviewable after they finish. DSH hides the goal bar when a goal completes, so the objective, its result, and its token usage scroll out of sight. This plugin leaves a record in the chat and adds a read-only history page beside it.

## What it adds

- **A completed-goal card under the closing reply.** It shows the completion status and recorded token total. Select **View goal** to open that goal in the history page.
- **A Goals page in the right sidebar.** It lists the current goal and every past goal of the conversation, including cleared ones. Expand a goal row to see its timeline. An edit shows what changed in the objective or round cap, and a blocked entry keeps its original reason after the goal resumes. The page totals the recorded usage across all goal periods.
- **A goal button in the session header.** It appears only when the conversation records at least one goal and opens the Goals page.
- **The full list comes from the Host, not from the loaded chat window.** The page can show goals from earlier in a long conversation without scrolling the transcript first.

The current goal's bar, and every edit, pause, resume, or clear action, stay with DSH itself. This plugin only reads and presents.

## Execution rounds

A goal records **rounds started** and a **round cap** (`maxGoalRounds`). A **Goal Round** is one automatic continuation: when the agent is idle, the goal is active and armed, and the cap has room, the goal round driver admits one goal-sourced message so the model gets another turn toward the objective. Only an admitted goal message advances the count; reaching the cap records a `round-limit` blocker.

The plugin shows this as **Rounds** (`执行轮次` in Chinese) `started / cap`. The count updates as each round is admitted and remains in history if the goal is cleared. A goal can complete in the original turn with zero automatic rounds.

## Token usage

**Usage during goal** adds the usage recorded on assistant replies between the goal's creation and its completion or clear. On the Goals page, open the usage label to see which replies count and, for an individual goal, the breakdown into uncached input, output, cache reads, and cache writes.

This is a review number, not a billing statement:

- Messages before the goal was created and messages after it completed or was cleared are not counted.
- Assistant replies during a pause or blocker count, including replies about unrelated work.
- Separately recorded failed attempts and replies without recorded usage are excluded.
- Several goals in one conversation are reported separately; the page total is their sum.

## Install

**Desktop**

```sh
dsh plugin --profile desktop add @ryuu-64/dsh-goal-history
```

**Web**

```sh
dsh plugin --profile web add @ryuu-64/dsh-goal-history
```

Plugin `0.1.10` supports DSH `0.2.0-rc.2`, `0.2.1-rc.2`, `0.2.2-rc.1`, `0.2.2-rc.3`, `0.2.2-rc.5`, `0.3.0-rc.1`, and `0.3.0-rc.2`. The commands above install the npm version. To test this checkout before publication, run `npm pack` and replace the package name with the absolute path to the resulting `.tgz` file.

## Try it

1. In a DSH conversation, set a goal and let the assistant work on it until it completes, or ask it to create and complete a test goal.
2. Open the goal button in the session header. The Goals page lists the goal with its objective, rounds started versus the round cap, timestamps, and token usage.
3. Scroll to the completing turn. Select **View goal** on the card to jump to that goal in the history.
4. Refresh or reopen the conversation; both surfaces rebuild from the saved session.

## What stays visible

| Record | Chat card | Goals page |
| --- | --- | --- |
| Active, paused, or blocked goal | No; the goal bar shows it | Yes, under Current goal |
| Completed goal | Yes, under the completing turn | Yes, under Past goals |
| Cleared goal | No | Yes, under Past goals, with the last objective |
| Goal replaced by a new goal | Yes, for each completed goal | Yes, one row per goal |
| Goal changes and blocker reasons | No | Yes, expand the row and the relevant change |
| Objective, rounds, and timestamps | No | Yes, on each row |
| Token usage | Recorded total | Per-goal totals and breakdowns, plus a page total |

## Limits

- **One conversation at a time.** Goals are session-scoped in DSH; the page and the header button only describe the open conversation.
- **Completion records need a closing turn.** A goal completed by a tool call inside a turn gets a card. A goal completed outside a turn (for example by a command that starts no turn) is still listed in the Goals page, but has no chat card.
- **The chat card is a completion record.** It is not added at creation, and it is not added when a goal is cleared.
- **Token usage follows the goal's current span.** A closing reply recorded after completion falls outside that span.
- **The page is read-only.** Editing, pausing, resuming, and clearing remain on DSH's goal bar and `/goal` command.
- **Old records are shown as recorded.** Text is rendered as plain text, not Markdown, and missing fields are not invented.

## Compatibility

The same `0.1.10` package was verified on Windows with DSH Web `0.2.1-rc.2` and `0.2.2-rc.1` in separate profiles without version exemptions. Completion cards, timeline edits and token totals were checked again after restarting each host. Desktop itself was not tested for this version. The plugin uses public session events, one Host session projection, and three client surfaces. DSH `0.2.0-rc.2` and `0.2.1-rc.2` can include cached goal history in session list responses. The plugin makes no model calls and sends no conversation data outside DSH. See [compatibility notes](https://github.com/Ryuu-64/dsh-goal-history/blob/main/docs/compatibility.md) for other hosts, attachment points, execution rounds, and token accounting.

When updating an installed copy, restart DSH so the Host half reloads and a conversation refolds its goal history. A browser refresh reloads only the client half; a long-running Host can otherwise keep the goal state produced before the update.

## Feedback

Report problems in [GitHub Issues](https://github.com/Ryuu-64/dsh-goal-history/issues), including your DSH version, plugin version, and steps to reproduce. Leave out secrets and private conversations.

QQ group: **1129212995**.

## Development

```sh
npm test          # compatibility, goal state, admitted rounds, and assistant usage
npm run check     # syntax checks plus tests
```

The Host half registers one session projection (`goalHistory`) that folds durable `goal/change` events, admitted goal-sourced `user/message` events, and `assistant/message` usage. The browser half registers a `conversation.chat.turnTail` entry, a `conversation.session.header.utilities` entry, and a right-Sidebar page type. Both halves ship in this package.
