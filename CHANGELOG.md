# Changelog

Notable changes per release. Versions follow semver. PostPile is alpha software: each release counts the minor version up (0.2.0, 0.3.0), quick fixes bump the patch (0.2.1). The first build was 0.1.0-alpha.0; later versions drop the `-alpha` suffix.

## 0.36.0 (2026-12-02)

### Changed

- Unread no longer flickers. When a bot comments or someone pushes, PostPile keeps showing the thread as read while it checks the new activity, instead of showing it unread for a minute until it is cleared. Anything that needs you (a question, a mention, a review request, your move, loud news) still shows unread right away, and so does everything while GitHub writes are locked. A teammate's quiet comment stays out of your list until the agent has had a look (usually within 15 minutes). The notifications view marks these threads "held" and says why.
- Someone else's push no longer keeps a pull request unread on its own. A push after you requested changes still shows up as "addressed your changes: re-review".

## 0.35.0 (2026-12-02)

### Changed

- Fewer merged and closed pull requests wait for you. A merged PR whose glance after the merge found nothing to follow up (Looks safe or Not yours) is now marked read on GitHub by PostPile and listed under "Handled quietly", also when it merged without your review. Look closer ones stay in your list, and so does a PR where someone asked you something after the merge. A PR closed without merging is marked read the same way, except your own PR closed by someone else, or a question to you after the close.
- Glances on merged PRs now ask what is worth following up, not what to check before approving. Look closer after a merge means a wrong assumption, a design or architecture issue, or a loosened rule, and the glance says what to do about it (ask the author, a follow-up PR). A merge without your review, checks like timeouts or permissions, and missing tests read as Looks safe after the fact. Glances on merged PRs still waiting for you are written once more with these criteria; glances on open PRs stay as they are.

### Fixed

- A merged PR no longer shows advice from before the merge, such as "Approve if…" or "re-approve after…". A merged PR still waiting for your review gets a new glance after the merge instead.

## 0.34.0 (2026-12-01)

### Added

- Team reviews GitHub requires before a merge now stand out. When CODEOWNERS asks one of your teams on a branch that requires code owner review, the tile's chip reads "CODEOWNERS" and the tile sorts ahead of other team requests in To review, after reviews asked of you. On your own PR, the footer names the required code owner first: "Waiting on team-security (CODEOWNERS)".

## 0.33.0 (2026-11-30)

### Fixed

- Fewer of your own pull requests stay unread because of bots. PostPile now marks your own PR read on GitHub when only bots acted on it: a new PR that only review bots, CI and deploy comments touched, a bot adding your team as reviewer, or a bot requesting changes. A comment or review by a person still keeps it unread.

## 0.32.1 (2026-11-20)

### Fixed

- The Claude account fallback from 0.32.0 now kicks in. A usage limit was missed because claude prints a long usage report before the error, so every agent call failed instead of moving to the next account. Weekly limits ("resets Nov 22 at 3pm") are recognized too, and the account is tried again at that time.

## 0.32.0 (2026-11-20)

### Added

- Use another Claude account when the current one hits its usage limit. With several Claude logins on the Mac (the default one and folders like `~/.claude-work`), agent calls run on the preferred account and move on to the next one at its limit, so the agent keeps going. Pick the preferred account, or turn the fallback off, from the "Claude" item in the footer; it only shows with two or more accounts. The order lives in `claudeAccounts` in `~/.config/postpile/config.json`.

## 0.31.0 (2026-11-04)

### Changed

- Mac pings are calmer. The agent that decides whether a new comment or review request is worth a ping now defaults to no ping unless a person asked you something in person, sees which pings already went out today, and knows the time. Team review requests only ping when the change needs you in particular.

### Fixed

- An author's run of pushes after you asked for changes notifies once, not on every push. The first push or reply after your last word is still news; later ones in the same round show as quiet until you comment or review again. Replies and questions aimed at you still notify.
- A review request for your team on your own pull request, such as the one an assigner bot adds when you mark it ready, no longer counts as a review request for you and never notifies.

## 0.30.0 (2026-11-02)

### Added

- The MCP answers know stamphog's verdict. `pr_context` says whether stamphog approved or declined, which gates failed, its reasons, whether it judged an older commit, and what the author can do next: re-add the label after a push, or ask a person to review. `whats_on_me` and `search_prs` take `agent_verdict: "declined"` (or `"approved"`) and name the verdict on each pull request's line. Before, a decline looked like no review at all.
- `search_prs` takes `unread: true` (or `false`) and marks each unread pull request. With a filter set, it works without a query, so an agent can list every unread pull request in one call.
- `whats_on_me` takes `unread_only: true` to leave out your-move tiles you already read.

### Changed

- `whats_on_me` lists every unread pull request the app counts. Before, it only read the topics the sidebar lights up and skipped snoozed tiles with an unread thread, so an agent clearing your inbox could mark dozens of pull requests read and barely move the numbers. Unread tiles whose pull requests are all merged or closed, with nothing asked of you, come last as "Unread, nothing to do", one line per topic. The header gives the app's own counts (unread tiles, unread pull requests, your-move tiles) and says how many tiles the filters left out. It lists every state by default now, not only open pull requests.
- `whats_on_me` says what clears each row. A review request clears when you review or the request is removed on GitHub, a question when you reply; marking read clears neither. Each pull request line says whether it is unread, which one the move is about, and which merged or closed stack layers are only there for context.
- `pr_context` with `detail: "full"` on several pull requests stays under 40,000 characters, so it fits an agent's tool output instead of spilling to a file. It shortens the activity first, then the topics' dossier and tile list, and says what it cut. One pull request alone still gets everything.
- A series of Look closer reviews from one author in one topic sends one Mac ping per hour instead of one per pull request. The others still show as unread with their Look closer reason in the list.

## 0.29.0 (2026-10-29)

### Added

- Scouts pull in pull requests from outside your GitHub inbox that you asked to see, so a change you care about gets your eyes before it merges. Write a scout in `~/.config/postpile/scouts.md`: a name, the repos to watch, optional paths (`+` for added files only, `+*/` for a new top-level folder), and what to look for in your own words. Each sync lists the repos' recently updated pull requests, leaves out drafts, dependency bots, your own and your team's, and asks Claude which match. They show under Scouted at the bottom of the sidebar, one row per scout with a grey count of what you haven't opened, each with the scout's reason and an agent glance. They never count as unread, as your move or in the Dock badge.
- Follow on a scouted pull request subscribes you to it on GitHub, after the usual undo window and through the GitHub writes lock, so it reaches your inbox from then on; PostPile tracks it right away. Dismiss takes it off the list, with an optional reason. Opening one marks it seen in PostPile only.
- A card introduces scouts on the first start of 0.29.0 while you have none. It drafts a first scout from your instructions, checks it ("Fits PostPile", and any part a scout can't see), tries it on the last 2 days of your repo without saving anything, and turns it on into `scouts.md`. "Not now" keeps it closed; "Set up a scout" in the Scouted section opens it again.
- The scout card's dry run shows up to 8 example finds and 3 near misses, each with Want and Noise buttons and an optional "why". With 3 or more marked, Tighten asks Claude to add skip rules and narrow the path hints from your marks, then runs the dry run again on the same pull requests (agent calls only, no new GitHub reads). The card shows the new count, what changed in the prompt and paths, and warns when a pull request you wanted is no longer found, with Undo to go back a step.
- The MCP answers know about scouted pull requests: `pr_context` says which scout pulled it in and why, `whats_on_me` lists them in their own group after what waits on you, `search_prs` finds and marks them, and `mark_read` marks them seen in PostPile only.
- Usage analytics cover scouts, so the team can tell how much they pull in and what happens to each find: one event per sync with scout counts, one when a find leaves the Scouted section (followed, dismissed, expired or reached your inbox), Follow failures, the intro card's steps, and whether a tile opened was a scout's. Counts, yes/no values and fixed words only: never a scout's name or prompt, a repo, a path or a pull request. The full list is in DESIGN.md under "Usage analytics".

### Changed

- Scouts read a new folder in a stacked pull request against the repo's default branch, not the layer below it. Before, `+products/*/` and `+*/` never matched layers 2 and up of a stack, since their base branch already held the folder the first layer added, and Claude read them as work inside an existing product. Claude now also sees which branch a stacked pull request sits on.
- `mark_read`'s `seen_through` comes with every `pr_context` answer, brief ones included; full answers fold bot and CI noise in the unread list. Before, only full answers had it, and a full read of a few busy PRs got too big for an agent to take in. The token now means "nothing new since your read": `mark_read` still refuses a PR with new activity, or one whose unread events changed since (an Undo), and a question or mention for you still waits under Needs reply until you reply.
- An approval from a single agent names it in the status pill, "Approved by reviewbot", the same way a decline says "stamphog declined". It used to read "Approved by agent". Several agents still read "Approved by agents", named in the tooltip.

## 0.28.6 (2026-10-29)

### Added

- A move that has waited on you for 3 working days or more shows how long, in grey: " · 6d" after the move on the tile footer, and "6d" on the topic's sidebar row for its oldest wait. Merge moves, drafts and snoozed tiles never show it, and it changes no order and sends no pings.
- Agents can mark PRs read for you with the new `mark_read` MCP tool. When you go through a PR with Claude, it reads the PR in full with `pr_context` and marks it read once it passed it on, so you no longer go back to the app or GitHub to clear it. It only marks what it saw: a PR with new activity since its read is refused. It goes through the same undo window and GitHub writes lock as the Mark read button, the app shows a toast with Undo (or a plain note when you come back to the app later), its Mac notification closes, and a personal ask still waits under Needs reply until you reply.

### Changed

- A review request a person chose you for says so: "alice picked you to review" when the author added you, "ben pulled you in to review" when someone else did. Requests from CODEOWNERS, a team, a bot or a coding agent read as before. Inside a topic's To review tiles, the ones a person chose you for come first. Older PRs show the old wording until their next sync.

## 0.28.5 (2026-10-27)

### Fixed

- When a sync stops at the agent-call limit and auto sync is on, the title bar and the sync message say "stopped at call cap: 91 left, next sync in 2 min" instead of "left for the hourly sync", and the dot no longer turns amber while PostPile catches up by itself. Before, it read as if the rest waited an hour and invited a manual "Sync now". With auto sync off, or a limit that skips everything, the old wording stays.
- A sync makes up to 300 agent calls before it stops (was 150), so the first sync after a week away gets through topic summaries and glances in one go. `POSTPILE_MAX_AGENT_CALLS` still overrides it.

## 0.28.4 (2026-10-27)

### Fixed

- Agent-grouped sets stop growing once their work is done. Two days after every PR in a set merged or closed, the set takes no new PRs; its tile stays as it was. A follow-up that comes later gets its own tile or a new set. Sets also hold 12 PRs at most, so one set never turns into a whole topic.

## 0.28.3 (2026-10-27)

### Changed

- When stamphog declines a PR, the tile says "stamphog declined" and the PR pane's "To merge" says why: it needs a person to review, it escalated to a person, or the change is outside what it may auto-approve. Inside a topic's To review tiles, a declined PR ranks first at its level, since its author asked for a fast approval and now waits on a person. The agent's glance weighs stamphog's reasons and says when they ask for you or your team.
- The sidebar and tile order stay put. Inside a section, topics with an unread tile, your move or your open PR come first, then the rest, each sorted by name. How many tiles are unread no longer reorders topics, so reading one tile of several moves nothing. Inside a topic, tiles in the same group and queue sort newest PR first, so comments never reshuffle them.

## 0.28.2 (2026-10-26)

### Changed

- Coming back after a few days away, the catch-up dialog shows sooner: PostPile reads only what the dialog counts before asking, and reads the rest after your answer.
- While the catch-up dialog waits for an answer, PostPile no longer runs a background sync every few minutes. Your answer starts the sync.
- When a sync hits its agent-call limit, the next background sync runs a few minutes later instead of an hour later, so skipped glances and summaries catch up soon.
- A question or mention aimed at you after a PR merged is your move again: the tile says "Answer bob's question", the topic sits under Needs reply with a coral unread bubble, and the PR stays out of Dealt with until you answer.
- Event lines show the author's own words when a comment opens with a quote, not the quoted text.
- A merged PR that reached you through a mention, a team mention or an assignment gets an agent glance while its notification is unread.
- The inbox catch-up dialog no longer counts or clears a merged PR where someone asked you something after the merge, also not with "everything older than".

### Fixed

- Notifications the inbox cleanup marked read are no longer logged as read on github.com or another client.
- A topic you open stays on screen after its last unread PR is marked read. A small topic, such as one with a single merged PR, used to leave the list a few seconds after you opened it, and another topic showed in its place. It now stays in its place in the list until you pick something else.

## 0.28.1 (2026-10-12)

### Changed

- Clicking a topic counts as picking the tile it opens on again: when that tile stays open for 1.5 s, its PR is marked read like a tile you clicked. Search, Back and Forward and the next tile PostPile picks after one leaves still mark nothing.
- A PR you requested changes on stays under Open until you approve it, your review is dismissed, or it is merged or closed. It no longer folds under Dealt with while the author has not addressed your changes. Opening it or Mark read still marks it read on GitHub; the button says "Mark read", not "Done for now".

## 0.28.0 (2026-10-11)

### Added

- "Your instructions" lists the standing rules you accepted for every topic, each with Remove. What you told the agent in a topic shows one line each, also with Remove. Both offer Undo.
- Decline under Suggestions offers Undo for a few seconds. A declined suggestion is never made again, so a misclick used to lose it for good.
- `propose_topic_change` takes an optional `by` (the agent's session name). The suggestion card reads "suggested by Claude Code · ph3 session · 2h ago", and `topic` lists it with the outcome.
- `pr_context` says when you cleared an agent's note in the PR pane, so another agent does not set it again.

### Changed

- The sidebar's "Inbox" is now "Suggestions": it lists the topic changes and rules the agent suggests. "Inbox" only means your GitHub inbox now.
- Someone else's stack reads "Blocked: acme/team-security to review #2122" while a layer above waits, like your own stack, instead of "sol to merge".
- With a search filter on, the topic's Approve and Mark read count and act on the tiles you see only ("Approve 2 PRs").
- The topic's bulk buttons start with a verb: "Mark all read · ✨ Needs you", "Approve all · ✨ Checking…".
- The topic header says "omar drives · usually team-platform" when the driver, not the owner team, decides where the topic sits.
- The topic header names the PR that keeps a topic in its section when that PR is folded under Dealt with: "In Changes you requested: #1963 waits on tove".
- Clicking a topic in the sidebar no longer pulls the row you left out from under the pointer. Rows move once the pointer leaves the sidebar.
- The your-move chip leads with the move that put the topic in its section ("Review" under To review, not a team mention's "Reply").
- A merge without your review that the agent calls Not yours stays unread without the coral NEW.
- A stack layer PostPile only pulled in says so in plain words instead of "Stack layers get no glance".
- Opening a topic or searching no longer marks anything read on GitHub. Only a tile or PR you click yourself is marked after it stays open for 1.5 s; the tile PostPile picks for you stays unread until you click it or press Mark read.
- An agent-drafted review note says "✨ Agent draft, edit before sending" until you edit it.
- Cmd+Enter (or Ctrl+Enter) sends a comment review, a reply or an Ask. Approve with a note still needs a click.
- A colleague's open PR keeps Approve, + note and Comment review after it counts as done, for example once opening it marked it read. The row stays outlined there.
- The ✨ Approve on a tile or topic is greyed while GitHub writes are locked, with the reason on hover, like Approve in the PR pane.
- Enter no longer clears on the "Welcome back" dialog either: only a click on "Mark 28 read on GitHub" marks anything read.
- The topic header's "You told the agent:" is now "Kept for this topic", since it also lists kept lessons, rules and lines from merged topics.
- "Keep it" on a fact clears every out-of-date reason (a reviewer gone, a deleted comment), not only a new push, until something new happens on its PRs.

### Fixed

- The breadcrumb names the same section as the sidebar while a tile stays selected. It showed the topic's new section while the sidebar still held the row in the old one.
- A topic no longer shows two "Dealt with" headings after a read in place: the heading over the tile you just read says "Just read".
- Your own stack waiting on a reviewer above an approved layer leads with Snooze instead of a "Mark read" that had nothing to mark.
- An open PR you approved keeps its review row after it counts as done, with "You approved …, commits since" and an outlined "Approve again", so a push after your approval has a next step.
- A PR moved out of a set with "Wrong topic" leaves the set right away. It showed in both topics until the next sync.
- "To merge" names reviewers still asked on an approved PR ("approved · team-platform still asked"). "approved" next to a waiting team read as a contradiction.
- A search with no match says archived topics are not searched.
- An agent can no longer bring back a topic move you rejected by naming another PR of the same stack.
- Topic move and split previews count only open PRs and list the merged and closed stack layers that go along.
- `whats_on_me` marks merged and closed PRs inside open tiles, and `pr_context` finds PRs whatever the case of the owner and repo.
- A topic name an agent suggests is refused above 80 characters instead of being cut without a word.
- Later on the update pill hides it for a day once the bar is due. It used to snooze again with no visible change.
- The title bar says "gh and claude need a fix" when both are broken, not only gh.
- A topic move or split with only merged or closed PRs says "Move 3 merged or closed PRs …" instead of "Move 0 open PRs".
- A note "covered by" a PR nobody has reviewed yet now says "(no review yet)" in the PR pane and in `pr_context`.
- An agent clearing a note you already cleared is told you cleared it, and no "Replaced:" line is left under a cleared note.
- The connect popover no longer calls the MCP server read-only: agents can leave notes and suggest topic changes.
- The dev CLI exits non-zero when a PR or topic isn't found, and says what was wrong with a bad command.
- The tile "…" menu no longer opens under the next tile after a tile settled.
- Footer popovers (the writes lock, "outside agents") wrap inside their box; the quota message is shorter and names the day, and the install command in the missing-tool card wraps instead of being cut.
- The footer counts "unread tiles", says "notified" instead of "pinged", and no longer says the mark-read queue is empty while the lock holds pending writes. The lock badge reads "N pending", and its buttons read "Unlock and discard" and "Discard, stay locked".
- The sidebar cleanup line has "Clean up…" and "Clear these N" on separate lines instead of two buttons both named "Clear".
- "You approved now ago" and similar labels read "just now"; the "New since you looked" fold reads "Show a deploy"; a mixed fold says "quiet events"; counts say "1 tile" and "1 open PR in Dealt with".
- The tile menu names what a move acts on ("Move #1907" or "Move the 5-PR stack"), the remove-team confirm says it also marks the thread read, and the Snooze toast says the thread is still unread on GitHub when it is (a tile you already read says nothing about GitHub).
- The Instructions page shows one "Run setup" after a skip, and the Handled quietly page has a shorter intro and clearer reasons.
- The browser console no longer logs a Content-Security-Policy violation on every load.
- Unlocking GitHub writes, or "Discard" in the lock popover, no longer marks the PR open in the pane read right away. Neither does a merge that lands while the PR is open.
- The Snooze and "…" menus no longer close under the cursor when the open PR gets marked read: the 1.5 s wait holds while a menu is open.
- "✓ Marked read" in the PR pane goes away once the PR has new activity, so Mark read is back.
- A half-typed reply, note or comment review stays when you switch to another PR, layer or topic and come back. It was lost without a word.
- With GitHub writes locked, Approve in the PR pane is greyed like the other review buttons, and "Reply ↓" only scrolls to the comment instead of opening a reply that can't be sent.
- The "Approved" toast waits for GitHub's answer. A refused write says what happened in plain words ("GitHub didn't take the approval (server error 502)"), with GitHub's message on hover and "Try again" for an approve that failed on a GitHub server error or the network.
- The composer gives focus back to the button that opened it on Escape or Cancel, keeps focus while the agent drafts, and puts the caret after a kept draft.
- A reply to a PR comment says it mentions the author, as the posted comment does.
- The first-run "Before the first sync" dialog no longer clears on Enter, and its button now says what it does ("Mark 28 read on GitHub").
- New installs that skipped setup get a neutral interruptions question instead of "New in this version … Until now".
- The interruptions question waits for a running cleanup and for gh to work, instead of opening on top of them.
- The title bar says "waiting for your answer" while the first sync waits for the inbox question, and "GitHub unreachable" when the poll is off and GitHub cannot be reached.
- With both gh and claude broken, the note says to fix gh first and shows the `toolPath` hint once.
- A PR without a current verdict no longer shows "Rechecking…" on its Approve and Mark read when nothing is checking it. "Checking…" now only shows while a new glance is on its way; with the agent off or paused, a used-up agent limit or a failed glance the pill says "No verdict" and the tooltip says why.
- Chat Send, "Draft with agent", "Rewrite with agent" and Recheck are disabled while the agent is off or paused, with the reason as the tooltip. Before, they failed only after the click. The agent pane says so above the input; you can still type.
- A glance that waits for the agent limit says "Not looked at yet" and when the next sync reads it, in place of "Waiting (agent limit)" and "agent-call cap".
- A failed glance no longer shows the parser's reason ("left out of the answer") in the card; it moved to the tooltip.
- The glance card keeps its height while a new glance is written, so Approve no longer moves under the cursor when it lands.
- Long words without spaces (cache keys, branch names) in a glance wrap instead of running out of the pane.
- A topic's Status and Goal lines now show "out of date" when the PR moved since they were written. Before, only their "Why?" said so.
- "Keep it" on a recheck that found a line still right now marks it "checked by you". Before, the line kept saying "Out of date".
- Facts the app shows as out of date now have Recheck, whatever they are about.
- People in the dossier have "Why?", like every other line.
- The Recheck dialog names what it checks, such as "Recheck topic status" or "Recheck #1902's assessment". When a recheck finds the agent's assessment of a PR no longer holds, "Mark out of date" has the agent write it again on your next look.
- A line you marked wrong, forgot or fixed offers Restore until the next update, and a forgotten "What you're working on" thread until the next refresh. Before, only the toast's Undo for a few seconds could take it back.
- A topic without a dossier says "No dossier yet". An empty facts list on a PR now reads "No lasting facts about this PR yet." instead of "Nothing learned".
- A care the agent noticed reads "noticed, not kept as a rule", or "from your chat", instead of "observed, unconfirmed".
- Merging a topic keeps what you told the agent there: it moves to the target topic as "From Frontend build: …". It used to stop applying without a word.
- A change proposed in "Your instructions" › "Change something" stays on screen when you leave the page and come back.
- Version history names the line you saved when you edited a proposal before accepting, not the line the agent proposed.
- Split and move suggestions list the PRs they move, and how many stack layers come along.
- A lasting point in the topic's agent chat has three buttons, including "Just this once", and a short line confirms your pick.
- A lesson kept in a topic says where it came from ("From your review on #4521: …") instead of reading as your own words, and Teach shows your note above the line the agent wrote from it.
- An agent answer that arrives while you look at another topic shows a toast with Open.

## 0.27.2 (2026-10-09)

### Added

- Agents can suggest moving PRs into an existing topic: `propose_topic_change` takes kind `move` with `prs` and `into_topic`. Before, agents could only split PRs into a new topic or merge whole topics, so they fell back to renames and merges. The Inbox shows it as "Move PRs from … into …"; accepting it does what "Move to topic…" does.

### Fixed

- `propose_topic_change` now reports how many PRs a merge moves in `prs_moved`. It said 0, which read as "the merge moves nothing".

## 0.27.1 (2026-10-08)

### Fixed

- Agents asked to review one PR now check PostPile for other agents' notes first, before reading the PR on GitHub. The rule sat at the end of the MCP instructions and most sessions skipped it.
- "Stacked on #12" now also works when #12 was opened from a fork. The next full sync fetches #12 and shows the two PRs as one stack; before, a parent from a fork was never fetched.
- `pr_context` shows a bot's real finding when its change request only says "findings inline": the line now comes from the bot's first inline comment, with "(+N more)" when there are several.
- After a PostPile update, the MCP tools' "reconnect" message now also says that a Claude Code session keeps the old parameter lists of tools it already knew until a new session starts. The new parameters (`author_scope`, `format`, several PRs in `pr_context`) work anyway.
- The MCP tools no longer tell agents a refresh is rarely needed for a PR PostPile last read hours ago: old snapshots are marked "may be stale" with a hint to refresh. PRs that wait on you are also read again every few hours even when nothing new arrived on them.
- `note_pr` with kind "covered" now accepts a covering PR that PostPile does not track yet, such as the parent of a stack you were never pinged on. PostPile reads that PR from GitHub, keeps it up to date without showing it as a tile, and the note goes out of date when the covering PR changes.

## 0.27.0 (2026-10-08)

### Added

- Agents can leave a note on a PR with the new `note_pr` MCP tool: covered by another PR's review, nothing to do, or "on it right now". Other agents see it in `pr_context` and `whats_on_me`, so the same PR is not reviewed twice, and you see it in the PR pane with a Clear button. Notes never change whose move it is or what is unread, and they go out of date by themselves when the PR changes.
- The MCP tools now show reviewers. `pr_context` names who approved, who asked for changes, who is still asked (people and teams) and which agents reviewed. `whats_on_me` gives each PR a short count, like "2 human approvals, waiting on 1 team, reviewbot approved", so an agent no longer has to ask GitHub PR by PR.
- The MCP tools tag each PR author as you, your team or outside your team, and `whats_on_me` takes `author_scope` (me, my_team, others, any) to list, for example, only PRs from outside your team.
- `whats_on_me` gives each PR waiting on you a rough effort: the PR's size and the open threads you are in. Where the repo's CODEOWNERS gives your teams files, it also says how much is in your team's area, and `pr_context` names those files ("team-devex: 1 of 7 files (.github/workflows/ci.yml)"). Repos that route reviews another way show no team files. PostPile reads each repo's CODEOWNERS at most once a day.
- The MCP tools warn when two open PRs edit the same lines of a file, or lines close to each other. Merging both gives no conflict, yet it can drop changes. `pr_context` names the other PR and the lines ("Also edits the same lines" or "Also edits nearby lines", within 10 lines), and `whats_on_me` marks the row with "overlaps #1977" or "near #1977". Lockfiles, changelogs, snapshots and generated files only count for the same-lines warning. PostPile reads the changed lines of open PRs in the background, a few per sync, and keeps only line numbers.
- A PR whose description says "Stacked on #12" (or "based on #12") now shows as a stack with #12 even when it targets the main branch. #12 is brought in and shown with it in the same topic, and the agent's summary knows that GitHub's diff includes #12's changes and that merging the PR also lands #12, instead of calling the extra files a mismatch with the description.
- "Depends on #12" in a description only counts as a stack when the two PRs share commits. Otherwise it is a merge order: `pr_context` shows "Depends on acme/app#12 (merge after)" and the agent's summary says #12 should merge first, without claiming #12's changes are in the diff.
- `whats_on_me` and `pr_context` show a short preview of the newest unanswered review thread on your own PR, so "Answer 1 thread from bob" tells an agent whether it is a question or a thumbs up.
- `pr_context` takes a list of up to 10 PRs: each topic prints once, and a PR it cannot read is listed with the reason instead of failing the call.
- The four MCP reads take `format: "json"` for agents that filter by author, team, move or reviews. GitHub text in it sits under `untrusted` keys.

### Changed

- Agents asking PostPile (the MCP tools) now see when a full sync is running and how far it got, and `whats_on_me` says how long ago each PR was fetched, so a list read mid-sync no longer looks final.
- `whats_on_me` and `pr_context` name bot activity ("coderabbitai updated its comment") instead of quoting bot comments full of links and badges, and prefer what a person did when there is both.
- After a sync, PRs that wait on you get their agent glance before the others.
- Agent glances now say which claims the agent checked against the PR's files, reviews and comments and which it only inferred, for example from the description. The MCP tools show it after the risk and for-you lines; the app marks the unchecked ones. Every glance is written again once after the update.

### Fixed

- A stack no longer says "Merge, it is approved" while one of its layers still waits. The tile and the MCP tools name what holds it instead, like "Blocked: team-security to review #12". A lower layer that can merge on its own still says so on its own row, and the MCP tools add a line like "acme/app#1 can land alone (approved)".
- `pr_context` shows what a bot's change request found in one line, so "Address reviewbot's changes" says what the bot wants, even when the fix is not a code change.
- `pr_context` no longer lists the same unrelated PRs as "Other PRs in this topic" for every PR that has no topic yet.

## 0.26.0 (2026-10-07)

### Changed

- Reading the last news in a topic now settles step by step instead of everything changing at once: the unread marks leave together, the news strip folds away, the "Unread" label turns into "Dealt with", and the "Everything here is dealt with" box grows in with "Archive now" as the one dark button. "Archive now" shows the topic moving into the Archive in the sidebar instead of the row just disappearing.

### Fixed

- A topic whose unread tile is a closed PR, or a merged one that is not waiting on a glance, no longer shows a greyed "Mark read" with "Rechecking…" that never clears. They get no agent glance, so there is nothing to wait for.

## 0.25.0 (2026-10-06)

### Added

- Every line in a PR's Activity links to GitHub: click its age ("5h") to open that comment, review or commit there. Hovering shows the full date and time. Events GitHub gives no link to, like review requests and merges, keep a plain age.

### Changed

- "Approve with a note" and "Comment review" start with an agent draft as soon as they open, ready to edit or send. A note you already started is kept as is.
- Approve notes read like a person wrote them: "Looks good." (worded a bit differently each time) plus at most one plain point worth watching, often nothing more. No more lists of what was checked or code names you never looked at. Comment reviews keep to one plain point too.

### Fixed

- When you approve or review a PR with text, the Activity list shows your review once. It used to add a second "commented" line with the same text.

## 0.24.0 (2026-10-06)

### Changed

- While a PR you opened waits to be marked read, its unread dot on the tile empties like a small timer, so you see the mark coming where you are looking. When a dot goes, for any reason, it now ends with a short ripple. With reduced motion both stay off.

### Fixed

- `brew uninstall --zap` now also removes the update caches (several hundred MB), and `brew upgrade` is no longer undone by an older self-update that was waiting to install on the next quit.

## 0.23.0 (2026-10-06)

### Changed

- PostPile now stores every part of a PR in its own small tables and no longer keeps the big per-PR copy it read before. On a heavy test inbox the stored PR data takes about 20 MB less space and the old 110 MB table is gone. The move runs once in the background a little after the update; nothing you see changes.

### Fixed

- Typing a bot command like `@codex review` or answering a review bot no longer counts as replying to a person: their question stays on your list.

## 0.22.0 (2026-10-06)

### Changed

- Replies to bots, bot commands like `@codex review` and GitHub's empty reply reviews no longer make PostPile re-read a PR or ask the agent about it. They also stay out of what the agent reads about a PR, so its notes are about what people said.
- Replies to bots in review threads no longer show up as new comments in a PR's activity; they collapse into one quiet line per thread that opens to the replies. A reply there that mentions or asks you still shows as its own line, and these replies no longer make a tile loud or lead it.
- A review bot's review with its inline comments now shows as one quiet line in a PR's activity ("greptile-apps[bot] reviewed · 6 inline comments") that opens to each comment's file and first line, and a reply in any review thread no longer adds an extra "reviewed" line or a "commented" entry under Reviews.
- Big inboxes take less memory and disk: PostPile now keeps each comment once instead of up to three times. On a heavy test inbox the PRs it works on take about a third less memory, and the stored PR data about a tenth less space. The move runs once in the background a little after the update; the database file keeps the space it frees for new data instead of shrinking.
- Big inboxes take less memory again: the PRs PostPile works on no longer hold bot comment text it never reads (it still has it for reply drafts and "Why?" sources). On a heavy test inbox they take less than half the memory they did, about 58 MB instead of 137 MB.

## 0.21.0 (2026-10-06)

### Added

- Mute a PR for good: "Mute until I'm mentioned" at the end of the Snooze menu. The tile leaves your inbox and stays out whatever others or bots do, and comes back only when someone mentions you, asks you, replies to you or requests your review. Muting marks it read and unsubscribes you from the PR's GitHub notifications, so GitHub stays quiet too. Unmute, where Unsnooze is, subscribes you again. If you watch the repo, GitHub still notifies you about it.

### Changed

- PostPile now marks handled notifications read on GitHub by default, so a busy inbox goes down instead of piling up. Installs that never touched the GitHub writes lock get writes on with this update; installs that locked writes on purpose stay locked. Mark-reads that waited while writes were locked go to GitHub only where nothing happened on the thread since you clicked; the rest stay unread, and anything that fails stays in the footer to send or discard.
- The GitHub writes lock now lives only in the footer: a small lock icon while writes are on, a quiet "read-only" while they are locked. The busy inbox card no longer asks you to unlock writes.

### Removed

- PostPile no longer shows CI status: the PR pane's Checks fact, the CI lines in a PR's activity and the "Until CI is green" snooze are gone. A snooze set that way ends after the update, like one whose time is up. CI results go stale fast and bringing a PR to green is its author's job, so they never drove anything in PostPile; now it doesn't fetch them either. That makes each PR fetch from GitHub smaller and faster (on PRs with many checks about a quarter less data), and the checks already stored are removed once in the background a little after the update.

### Fixed

- A tile that already says "Not yours" no longer offers "Not mine" in its ⋯ menu. Mark read clears it. A stack or set only counts when its verdict says Not yours, so one PR the agent calls Not yours next to one that needs a look keeps the option.
- "Wrong topic" no longer puts a PR back into the topic you took it out of. The next sort keeps it out of there, also when the rest of its stack sits in that topic or the topic was merged into another one. It goes back only when you pick that topic yourself.
- A topic you pick for a PR while a sync is sorting PRs is no longer replaced by the sync's own pick.
- PostPile now looks for updates every hour and soon after your Mac wakes, so a new release reaches you the same day instead of waiting behind a long sleep.

## 0.20.0 (2026-10-05)

### Changed

- Opening a PR loads less: the PR pane gets only what it shows (title, description, files, reviews, a checks summary, and its activity cut to what each row draws) instead of every stored comment, check and event. A busy PR's pane loads about an eighth of what it did, and PRs opened in the last minutes take less memory. The pane looks the same.

### Fixed

- An older PostPile no longer opens a database that a newer one has written. It says so, asks you to update, and leaves the data as it is. This only comes up when you go back to an earlier version by hand; versions before 0.20.0 don't check yet.

## 0.19.0 (2026-10-05)

### Changed

- PostPile stores about a quarter less, and needs less memory with it: long comments from bots (review summaries, CI reports, preview tables) are stored cut to their first 3,000 or so characters, and the ones already stored are cut once in the background a little after the update. People's comments, PR descriptions and merge queue comments stay whole, and the full bot text is still on GitHub. The database file keeps its size and fills the freed space first.

## 0.18.0 (2026-10-05)

### Added

- Pick when PostPile may interrupt you: never, in batches, or as soon as it matters. Setup asks in a new step, "Your day", and the "Interruptions" row at the bottom of the sidebar changes it any time. In batches, one short roundup arrives at 9:30, 13:30 and 16:30 on weekdays, only when something still needs you. As soon as it matters works like the notifications so far.
- On a very busy inbox, a "Busy inbox" card at the top of the sidebar says that PostPile is focusing on what is aimed at you: how many PRs it keeps for you, for your team and for others, and how many quiet PRs wait for news. "Why?" explains what PostPile does meanwhile, "Clean up" opens the inbox cleanup, and "Unlock writes" shows up while GitHub writes are locked. The card folds to one line until you quit.

### Changed

- Mac notifications are off by default. After this update PostPile asks once which mode you want, with Never preselected; "As soon as it matters" keeps the notifications you had. Closing the question keeps Never, and Interruptions in the sidebar changes it any time.
- The Dock badge counts only what PostPile notified you about and you haven't opened yet. It no longer counts unread topics, so unread merged PRs and FYIs leave it alone. With notifications off there is no badge.
- macOS asks for permission to show notifications only once you turn them on, not on the first launch.
- "Send a test notification" moved from the status bar into the Interruptions menu.

### Fixed

- PostPile could crash out of memory on a very busy inbox (thousands of tracked PRs), often a few minutes after the Mac woke from sleep. Views now share one loaded copy of your PRs instead of each reading its own, the big database reads stream instead of loading at once, and at most two topics catch up at the same time.
- PostPile now only loads and works on what is recent or still open: unread PRs, open PRs it tracks, and anything with activity in the last week. That keeps it fast on huge inboxes, a first sync no longer works through weeks of old notifications, and older PRs come back as soon as there is news on them. Opening a topic, a PR or a topic in the Archive still shows everything in it. On an inbox too big even for that, PostPile keeps your own PRs and your team's first and leaves the rest quiet.
- PostPile no longer does all its catching up at once when your Mac wakes from sleep. The window no longer reloads everything when the network comes back, and the hourly full sync waits a few minutes after a wake.

## 0.17.0 (2026-10-05)

### Added

- Reply to a person's comment right in PostPile. Every comment in the PR's activity has Reply (in its review thread for a comment on code, else a new PR comment that quotes it) and Thumbs up, which adds a 👍 reaction on GitHub. In "New since you looked", "Reply ↓" jumps to the comment and opens the reply there.
- "Ask the agent" on the topic header: the agent chat now covers the whole topic and takes over the right pane. "Tell the agent" on a PR's assessment opens it with the PR named. "Back to #1907" returns to the PR.

### Changed

- The PR pane is reorganized. Approve, Comment review and Ask sit in their own row right after the assessment, under a label that says where your review stands ("Review requested from you", "You approved 2h ago"). The buttons keep the same order on every PR.
- Mark read, Snooze and "Remove <team>" sit in a quieter line right under the review row. "Open on GitHub" sits once, next to the PR number, with a menu for Files changed, Commits and Checks.
- One way to write: approving with a note, a comment review, asking the author and replying all open the same box in place, which says where the text goes. The agent drafts only when you click "✨ Draft with agent" at the start of the box, or "✨ Rewrite with agent" once you typed something.
- Recheck moved onto the assessment's title line.
- The agent chat shows your message right away with a "Thinking…" bubble, scrolls to the newest message, and takes several lines (Enter sends, Shift+Enter for a new line). A failed message goes back into the input instead of staying in the chat unanswered.
- PostPile catches up on all activity that changes a PR, not only on what is aimed at you: a teammate's push, comment, approval or merge, or a bot pushing or approving updates the PR's assessment, and its dossier where the topic's story moved. What is aimed at you still updates within a minute or so; other activity updates a topic at most every 15 minutes, so a busy PR doesn't start a run per push. Before, those waited for the hourly sync, so assessments read "out of date" while you browsed, and "Sync now" found a backlog even when nothing was new. Bot comments, CI and deploy notes still wait. The daily catch-up limit (`POSTPILE_CATCHUP_CAP`) is now 600 agent calls, up from 300.
- News on one PR no longer marks every assessment in its topic out of date. A dossier rewrite used to make all of the topic's assessments look stale; now an assessment goes out of date only when its own PR changes, and picks up the newer dossier then or when you open it. Updating regenerates nothing.
- Pushes no longer rewrite the topic's dossier or count as "newer events" on it. A push refreshes that PR's assessment; the dossier reads it at its next real update (a comment, review, merge or the like). A push that answers your changes request still counts right away.
- The title bar says "up to date" while PostPile keeps checking GitHub every minute, instead of "synced 40m ago", which counted from the last hourly full sync. It says "updates paused" while the checks back off or wait, and shows an age only when they fell behind ("checked 5m ago", amber) or the live poll is off. The full sync's details are in the tooltip; the footer says "last full sync".
- While a sync runs, the title bar says what GitHub brought first, like "syncing · nothing new on GitHub · agent calls 12/19 · 1m", and the tooltip lists what the agent calls went to.

## 0.16.0 (2026-10-03)

### Added

- PostPile updates itself. A new release downloads in the background, and the title bar says "Update ready" with a "Restart to update" button. Without a restart it installs the next time you quit. PostPile › Check for Updates… checks right away. `brew upgrade --cask postpile` still works, and stays the fallback when the download fails. Turn the download off with `POSTPILE_AUTO_UPDATE=0`. Builds before this one can't update themselves: update to it once with brew.
- Catch up on your inbox: when you come back after a few days, or on the first run, and 20 or more merged PRs sit unread on GitHub, PostPile asks before the agent starts on them. You can clear merged PRs (all of them, or only the ones quiet for 7 or 14 days) together with everything else that had no activity for 14 or 30 days. Clearing marks them read on GitHub in the background, so your GitHub inbox shrinks too, finished topics move to the Archive, and the agent spends its first sync on what is still open. "Start as usual" keeps everything and asks again only once 20 more merged PRs pile up.
- The sidebar footer shows "12 merged PRs · Clear" any day, with the same dialog; while it clears, the footer shows the progress, and a toast says when it is done.
- Next to it, "✨ 8 of them look safe · Clear" marks read only the merged PRs the agent already looked at after the merge and found fine (Looks safe or Not yours). One click, no dialog; the rest stay unread. It uses the assessments that exist and never starts new ones.

### Changed

- The old cleanup ("mark everything older than 14 / 30 days read", its banner and "Not now") is part of the new dialog.
- PostPile leaves notifications that are not PRs (releases, issues, discussions, security alerts) unread on GitHub. It used to mark them read on every sync. Only the catch-up dialog clears them now, when you ask.

## 0.15.2 (2026-10-02)

### Changed

- In a stack, the layers below one that sits in the merge queue say "Merge queue: with 3/3" instead of "Approved", because queueing a layer merges the ones under it too. If the queue takes the top layer out, they show their review again.
- The download is about 19 MB smaller (about 15%), and the app takes about 65 MB less disk space. PostPile no longer ships Chromium's translations for languages other than English (the app is English only), or a software graphics library it never uses. Side effect: the few dates and times that followed your system's language now use the US format, like the rest of the app.

### Fixed

- Clicking between the PRs of a stack or set could leave an extra action bar under the assessment for every PR visited, each with that PR's buttons. The detail pane now shows one action bar, for the PR that is open.

## 0.15.1 (2026-10-02)

### Added

- The topic header shows the topic's repo on the "Owned by" line, with "+2" when its PRs touch other repos. With one repo picked in the title bar, a topic that is listed for a PR or two but mostly lives in another repo says "mostly in infra" in yellow, and the hover says why it is listed.
- The repo button has an × that goes back to All repos in one click.

### Changed

- With one repo picked, the repo button reads "Only app" in blue, the same look as a narrowing "Topics with" filter, so a narrowed list is hard to miss.
- "All repos" in the repo menu is marked Recommended, with a short note: dealt-with topics hide on their own, so the full list stays short.
- The notes the agent drafts for Approve with comment and Comment review are one or two sentences. They no longer retell what the PR does or list what was checked; they say what the author does not know yet, like a risk to watch or a follow-up, or just one short line when there is nothing to add.
- When someone mentions you, replies or asks you something within two hours of your own comment or review on a PR, you always get a Mac notification. The agent still writes the text but can no longer drop it because the reply "asks nothing".

### Fixed

- A reply that came in right after you commented on a PR often gave no Mac notification: GitHub still showed the thread as read when PostPile picked up the reply, and later it was no longer new. PostPile now keeps such replies and notifies once GitHub marks the thread unread.

## 0.15.0 (2026-10-02)

### Added

- When you request changes on a PR whose assessment said Looks safe (or rated it low risk), PostPile turns your review into a line it could check next time, such as "When core imports from ee/, say Look closer". The topic shows it under "Remember for future assessments?": keep it for the topic, add it to your instructions (you see the diff first), or dismiss it. Nothing changes until you pick. Reviews with nothing reusable in them, like nits, give no line.
- "Teach future assessments" under a PR's assessment: say what it should check next time, and PostPile offers the same three choices.
- "<login> drives" on the topic header is now a menu: pick You, a teammate, Your team or Someone outside your team, and the topic moves to that section at once. Each item shows where the topic would go. The pick sticks until you change it or choose Reset to automatic; new activity never lifts it, and the agent's topic memory follows it. Local only, nothing goes to GitHub.
- The agent can name your team as the driver of a standing topic that your team keeps up with nobody leading the current wave, so such topics sit under Your team owns instead of under whoever led one wave.
- Approve on the PR pane is split: the main part approves right away as before, the speech-bubble segment opens "Approve with comment" with a short review note the agent drafts for you to edit.
- "Comment review" next to Approve posts a review with a comment only. It answers a review request (yours or your team's) without approving, so branch protection does not count it as the approval that clears the PR. The agent drafts the note; an empty note cannot be posted.

### Changed

- Topic and rule suggestions in the Inbox are fewer and need a real reason. A merge has to say what the topics share and what you gain; "both are small" or "both are finished" no longer count. Rules only come from corrections where you said something in words, not from bare "Wrong topic" clicks. A suggestion you rejected is not asked again, and suggestions about topics that were since retired or archived are withdrawn instead of waiting in the Inbox.
- Sidebar sections now say whose topic it is, not whose PRs it holds. Below the asks (Needs reply, Changes you requested, To review, Team mentioned) topics sit under You drive, Your team owns or Other work, by who drives them; the owner team only decides when nobody is known to drive a topic. My PRs and Team's PRs are gone, so your own project no longer lands under Team's PRs because a teammate has a PR in it. The "Topics with any PR | my PRs | team PRs" switch still finds your PRs in any section.
- Inside each section, topics with your open PR or your move come first, then unread ones.
- Other work folds by area, single-topic areas under "More". It starts open when it holds your PR, your move or something unread, else folded; folded, urgent unread topics stay visible and the header counts what is unread.
- Topics without a dossier and without a known driver sit in Other topics with a "not sorted yet" mark. The Needs you, Your team and Routed to you groups inside Other topics are gone; FYI stays.
- Topics you have dealt with (nothing unread, no move of yours) leave You drive, Your team owns and Other work until something new comes in, like archiving in Gmail. Each of these sections ends with "+ N dealt with", which shows them dimmed; a section with nothing left says "all N dealt with". The selected topic stays put until you move on, and the search and the my PRs / team PRs filters still show everything. Archive stays for topics that are over.
- "Ask <owner>" opens in the same small popover as the review notes instead of a strip under the action bar. It works as before: pick the person, say what to ask, draft, edit, post.
- A review request you never opened no longer stays unread forever once it stops asking anything: when the request for you and your teams was removed or a teammate reviewed, and since then only bots and replies that don't need you came in, PostPile marks the thread read on GitHub and lists it under Handled quietly ("request gone"). A request that still stands stays unread as before.

### Fixed

- PRs with lots of bot reviews no longer stay unread for days. When a PR has more reviews, comments or review threads than PostPile reads in one go and its notification is unread, PostPile now fetches the older ones back to your last read (a few pages per list, a handful of PRs per sync) and then checks it like any other PR. If the older pages still don't reach your last read, the PR stays unread as before.
- A stack layer in the Trunk merge queue showed as not queued while Trunk tested the stack ("Running tests on this stack"). Trunk status lines in a wording PostPile does not know yet are now read by their emoji, so a PR keeps its queue state when Trunk rewords a message.

## 0.14.1 (2026-10-02)

### Added

- A topic whose tiles are all Dealt with but that still holds an open PR now says so after the Tiles count ("· 1 PR open"), with the PR named in the tooltip. Before, the Archive box stayed away without a reason.
- PRs in the Trunk merge queue show it like Trunk's browser extension: the merge queue icon replaces the PR icon, amber while it waits or tests and red when the queue takes it out, with "Merge queue: Testing" (or Submitted, Waiting, Failed) in place of the review status. The sidebar row and the topic header follow. A queued PR says "Waiting on the merge queue" instead of asking anyone to merge it; a failed one asks its author to re-submit it and says why, and on your own PR it counts as new activity.

### Changed

- Threads that came back unread only because of bots are marked read on the next live poll, usually within a minute. Before, PostPile waited 10 minutes after the last bot activity and then for the next sync, often up to an hour. Still only while GitHub writes are unlocked. The same goes for PRs you already dealt with, activity judged as not needing you, and releases and issues.
- Bot noise no longer rewrites topic memory. Merge queue status comments (Trunk's "Submitted", "Testing", "Merged successfully"), bot comment edits, deploy statuses and CI never start a dossier update. Review bot findings (CodeRabbit, Codex, Greptile, Copilot, stamphog) wait and are read with the next real update. A bot merging or closing a PR still counts.
- "Out of date: N newer events" counts only what would update the dossier, so a bot refreshing its comment no longer makes memory look out of date. "Since you last looked" no longer counts CI results and bot status refreshes either.

## 0.14.0 (2026-10-02)

### Added

- "Archive now": once everything in a topic is dealt with (every PR merged or closed, every thread read), a box under the Tiles count says when the topic moves to the Archive by itself, with a button to do it right away. In the Archive the box says what brings the topic back.

### Changed

- ✨ Approve on a stack goes from the base up: a layer is only offered when no layer below it needs a closer look. The confirm list says what the others wait on ("waits on #2104"). When the button approves one PR out of several it names it ("Approve #2107"), and "Approve stack" shows only when it approves the whole stack. If a lower layer fails to approve, the layers above it are skipped.
- Bot reviews and bot comments in review threads on your own open PR no longer keep it unread. They clear quietly like other bot activity; failing checks and unresolved threads still show up on the PR.
- Opening a PR marks it read as soon as the 1.5s fill completes, instead of later when you move on. The button then says "✓ Marked read" with an Undo link for a few seconds, and the unread dot fades out. The tile and its topic row stay put until you pick something else, then slide to their new place. Tiles a sync moves slide too. "Marks read when you leave" and the "Keep unread" X are gone, and these marks no longer show under Handled quietly.
- Topics come in two kinds: projects, which have a finish line, and standing topics, which keep a standard up for months ("Migration safety"). A standing topic stays ready for its next PR for half a year after the last one joined; a finished project takes follow-ups for 30 days.
- After this update, PostPile tidies your topics once more: it sorts them into projects and standing topics, folds the pieces of one standard into one topic, and renames a topic named after one step of its goal. PRs you moved by hand stay where you put them. It runs as the first step of the first full sync, behind the sync overlay, and takes about a minute on a large database.
- A topic with nothing left moves to the Archive 2 days after the last human activity (was 3 days of any activity). Deploy, CI and bot comments after a merge no longer keep it in the sidebar.
- The sidebar's "Finished" drawer is now "Archive".
- An out-of-date assessment is rewritten when you look at the PR: keep it open in the detail pane for a moment and it says "Updating now" instead of waiting up to an hour for the next sync. Only the PR you look at is rewritten, and it counts against the daily catch-up limit (`POSTPILE_CATCHUP_CAP`). The note says "next sync" only when that limit is spent or catch-up is off.

## 0.13.3 (2026-10-01)

### Changed

- Each topic in the sidebar shows one PR state icon at the end of its summary line: open if any PR is open, else draft, else merged, else closed. Hover it for the counts ("5 open · 1 merged").
- A tile's verdict pill shows the worst glance among its open PRs, not only the lead PR's. A stack whose top PR looks safe but whose third layer needs a closer look now says "Look closer"; a missing or out-of-date glance beats "Looks safe".
- One colour per meaning: amber is only the agent's "Look closer". "Needs review" is now neutral, a queued PR is merged purple, closed PRs, changes requested, risk and errors share one red, and approved, "Looks safe" and Approve share one green.
- The topic header's PR pill counts every PR in the topic, also the ones the sync found on its own (your open PRs, review requests, recent merges), so a topic of only found PRs no longer says "0 PRs". It shows the same state icon as the sidebar; hover it for the mix ("3 open · 1 draft · 1 merged; 2 need review, 1 approved").
- The topic header's breadcrumb names the sidebar section the topic sits in (To review, My PRs, …) with its coloured dot, instead of "Needs you" or "Quiet".
- A tile's Draft chip and the topic's draft icon follow one rule, so they can't disagree.
- The topic header shows the same honey "your move" chip as the sidebar row, and the group headings say how many of their tiles are your move: "Open 4 · 2 your move". Tiles waiting on others and snoozed tiles don't count.
- The detail pane's PR list now shows the same row as the tile, with open threads, the author and "assigned to" (the last two step aside when the pane is narrow). PR numbers and titles line up on read and unread rows, tile text and right edges line up, and the sidebar's FYI and Finished headers and filter lines start where topic names do.

## 0.13.2 (2026-10-01)

### Changed

- After an update, the PostPile MCP server in a running Claude Code session says "PostPile was updated. Run /mcp and reconnect postpile to load the new version." instead of answering from old code against the new database.
- A tile's ✨ Approve now approves the PRs the agent finds safe, like the topic's Approve, instead of greying out when any PR in the tile needs a closer look. It says "Approve 2 of 3 PRs" and the confirm list names the ones left out.
- Opening a tile in the app takes its notifications out of Notification Center; notifications about other tiles stay.

### Fixed

- Clicking a Mac notification opens the right tile again, even after topics were tidied or merged since the ping, and even while a filter, the search or the repo menu hides that topic. The filters stay as they were.
- Approving a PR no longer flips it back to unread a moment later, and the sidebar's unread count and dot clear once the mark-read reaches GitHub.
- Opening a PR that shows "Marks read when you leave" now really marks it read. It failed for about half of unread PRs, whose stored copy looked incomplete even when nothing was missing; the button now only shows when the mark will happen.
- The MCP tools no longer answer "PostPile isn't running" while the app is open. After a slow app launch, the app's own lock looked like it belonged to another process.

## 0.13.1 (2026-10-01)

### Changed

- While the one-time topic tidy after an update runs, the window shows "Tidying up your topics and tiles" with a spinner instead of topics moving under you. It takes a minute or two and goes away on its own.

## 0.13.0 (2026-10-01)

### Added

- "Move to topic…" in a tile's ⋯ menu opens a searchable picker instead of listing every topic. It suggests topics with the same people and the most recently active ones; finished topics only show when you search.
- Agent-assisted Approve and Mark read on topics and tiles, marked ✨; Approve updates at once and no longer shows Undo.

### Changed

- The sidebar's four filter buttons are now one switch: "Topics with any PR | my PRs | team PRs". The sections stay while it narrows, and a line says how many topics it hides, with "Show all". Reply and Review are gone: the Needs reply and To review sections show those.
- A topic that holds your own PR next to other people's work sits where that work puts it (a review waiting on you puts it under To review), not under My PRs.
- Inside a topic, your own tiles come first in each group.
- Topics are sized like projects: one goal over days or weeks, not one PR each. After this upgrade, PostPile tidies your existing topics once: it merges ones that are too small and splits ones that are too broad. PRs you moved by hand stay where you put them, and the tidy doesn't ask you through proposals.
- The MCP server refuses to answer while the PostPile app is closed, with a one-line error asking you to open it. It answers again as soon as the app is back, no reconnect.
- Update reminder: after 24 hours behind, the small title bar pill becomes a bar under the title bar with how many releases you missed, the brew command and release notes. "Later" brings back the pill for a day, then the bar returns.
- Sets (tiles that hold several PRs) now group PRs you can judge in one go: the same change in several places, or one small step of the goal, with similar risk. A set keeps its PRs until the agent changes it for a stated reason; a PR never moves because of its status, a review or a merge, and merged PRs stay in their set.
- Each change to a set is recorded with its reason. The CLI `topic` command and the MCP `topic` tool (detail "full") list them.

## 0.12.4 (2026-09-30)

### Changed

- Usage analytics: once a day, after a sync, PostPile sends how many tiles and topics there are and how many PRs sit in each, stacked or not. Counts only, no names or numbers.

## 0.12.3 (2026-09-30)

### Changed

- A topic shows its tiles in three groups, always in this order: Unread, Open and Dealt with. The All / Unread toggle is gone. Dealt with starts folded and stays open or closed as you last left it for the session; empty groups don't show.
- Tiles that used to be labelled "Done" say "Dealt with", in the app and in MCP answers. Topics that are over stay "Finished".
- Snoozed tiles sit in Open, or in Unread while a thread is unread on GitHub, instead of their own folded row.
- The detail pane's activity list puts the unread dot on every event you have not seen yet, not only loud ones. When a PR is unread because GitHub changed the notification and no event explains it, the list starts with one dotted line saying so.
- The "Mark done" button is now "Done for now".
- The automatic mark when you open a PR and move on is visible: the button fills over the 1.5s dwell, then says "Marks read when you leave" (or "done"), and a small X ("Keep unread") cancels it for that PR.

## 0.12.2 (2026-09-30)

### Changed

- Bots editing their sticky comments (CI reports, review summaries, test analytics) no longer keep PRs unread with nothing to do: each comment's latest edit is an event, and bot-only edits clear quietly. A person editing a comment to mention you is loud and stays unread.
- On your own open PR only a bot's review or inline comment keeps the thread unread; plain bot comments, CI and deploys clear like elsewhere.
- A move that was already yours before you last read the PR no longer blocks clearing new bot or judged-quiet activity, and "Merge, it is approved" never does.
- A comment edited to mention you shows as your move to reply and puts the PR under Needs reply.
- Acting on a PR (a comment, a review, marking it ready) counts as having seen earlier news only when you read the PR in between. When you did, the PR is done without a Mark read if nothing else is your move.

## 0.12.1 (2026-09-30)

### Changed

- The Dock badge counts topics with an unread dot, like unread channels in Slack, instead of tiles that are your move. Looking at them clears it; your move stays visible in the app.

### Fixed

- The sidebar topic bubble and the footer unread number count unread tiles again (0.12.0 counted PRs). The per-PR dots stay.
- Queue filters (Mine, Team, Reply, Review) only pick topics; they no longer fade tiles inside a topic.
- The grid's Unread filter lists unread tiles without fading them, and switching to it clears the tile selection.
- Mark read no longer pops a tile back to unread a few seconds later just because the PR moved after the last sync (your own pushes, a bot's review). PostPile fetches the PR again and marks it read after all when only your own activity and automation came since. When a person commented or reviewed since, the tile stays unread and a toast says what is new, e.g. "New since you looked: a review from alice".
- A tile unread on quiet events leads with the most important one (asks, merges without your review, human reviews) instead of the newest bot event, bots never get NEW, and HTML comment markers no longer show in summaries.

## 0.12.0 (2026-09-30)

### Added

- Comments and reviews in the timeline render Markdown (bold, lists, code, links, task lists) instead of raw text. Raw HTML and remote images stay out.
- The Dock shows how many tiles are your move as a badge, pings leave Notification Center once their tile is read or done in PostPile, and the Dock bounces once for a personal ask (mention, question, reply, review requested from you) while the window is in the background.
- Agent PRs a bot opens for someone count as that person's PR: one assigned to you shows as "Your PR" under My PRs, and one assigned to a teammate counts as your team's (a team review request on it is for you). Whose move names the assignee instead of the bot, and "Ask" asks them.
- PR rows and the detail pane show "assigned to" with faces when someone other than the author is assigned.
- The full sync also finds every open PR assigned to you. Only the ones a bot opened become yours; a PR a person assigned to you stays theirs and shows "assigned to you".
- Team roles: each of your GitHub teams is a home team or routing only. A home team works as before: its members are your teammates. A routing-only team, such as a big approvers team, only brings you its review requests and mentions: its members are not your teammates, its requests never count as "For you" on a teammate's PR, its chip is neutral without the side band, and its mentions no longer make a tile unread. Setup decides the roles from how your reviews of the last 90 days reached you (existing installs on the next sync), and you can flip one under the setup sweep or in "Your teams" below your instructions. With no home team there is no Team filter and no Team's PRs.
- Errors in the window are reported to PostHog Error Tracking like the app's other errors: scrubbed the same way, and off whenever usage analytics are off. A crash while drawing a screen shows a Reload button instead of a blank window.
- Error reports carry the release they came from, and release builds upload their source maps to PostHog (never shipped in the app), so error stacks point at the source instead of bundled files. Needs a one-time `POSTHOG_CLI_API_KEY` secret, see RELEASING.md.

### Changed

- GitHub unread is PostPile unread: a tile is unread while one of its PR threads is unread on GitHub, done or not, so nothing stays "done here, unread there". Pings, the coral "new since you looked" and the topic's "needs you" still follow loud news only; a tile unread with only quiet news counts in the Unread filter and the sidebar count but does not ping. A snoozed tile keeps its snooze and counts in the Unread filter.
- PostPile clears more by itself on GitHub (only while GitHub writes are unlocked, listed under Handled quietly): threads where everything since you last looked is bots or people's activity the events agent judged as not needing you. Review requests to you or your team, mentions, team mentions, questions and replies to you, and merges without your review are never cleared by PostPile. The events agent now also sees quiet activity by people on unread threads, and raising one to loud pings as usual.
- Release and issue notifications are marked read on GitHub by the sync (while writes are unlocked); PostPile does not show them.
- A finished topic never holds an unread thread: it retires only once every thread is read, and a finished topic whose thread turns unread comes back.
- Interface polish pass: a lighter selected tile with a pointer to the detail pane, one text grid in the detail pane, a ruled "Since you last looked" timeline, quieter sidebar rows, ink numbers in the title bar and footer, thin scrollbars. Approve is green now, the color of the "Approved" state it produces.
- Error messages sent to PostHog also drop repo names, PR numbers and quoted text, and stack frames from dependencies are always left out.
- Approve, Mark read, Mark done and Snooze change the tile and buttons as soon as they're clicked instead of after a few seconds. A failed action puts things back and says why.
- A snooze on a stack or set wakes when any of its tracked PRs meets the condition, for example the first PR to go green, instead of waiting for all of them.
- Under the hood: each rule (automation, who a review request asks, whose move, loudness, pings, button offers) is worked out once in core and read by the app, pings, MCP and sample mode alike, so they can no longer disagree.
- The coral dot means exactly "unread", on PR rows (single-PR tiles too), in the detail pane and on topics, and replaces the "Not done yet" dot. Dotted PRs add up to the tile, the topic bubble (now counting unread PRs, not tiles) and the footer count, so they match GitHub's unread count. What you saw but still owe shows as the honey "Your move", not as a dot.
- A bot's event the agent raised to loud wakes a snooze like a person's loud news: the tile turns unread and pings. A bot's event the agent left alone, and PostPile's own "Look closer" event, still never wake one.

### Fixed

- A sync touching many PRs no longer fails with "Expression tree is too large": the facts lookup built two SQL conditions per PR and SQLite gave up past about 500.
- A review request a bot made for you counts as an ask everywhere: it pings, wakes a snooze, and keeps quiet reads from marking the thread read as bot activity.
- A dismissed review no longer counts as reviewed for "To review" while whose move says "Review".
- Asked again after you requested changes, without a new push, whose move says "Re-review, ada asked", like with a push. It said "ada to address your changes".
- Inside "Changes you requested", a topic whose move says Re-review sorts first, also after a re-request. It sorted among the ones waiting on the author.
- Asked again after you requested changes, with only a comment from you since, whose move says "Re-review, ada asked" to match "Changes you requested". It said "Review, ada asked".
- Snoozes belong to PRs, not tiles, so they survive a PR joining a stack or set. A new unsnoozed PR in a snoozed tile makes the tile show again.
- Every snooze ends when its PR is merged or closed, so its topic can retire. A "someone replies" or "until" snooze on a finished PR still held it.
- A finished topic's retired time no longer moves when the topic is renamed.
- A mention the agent turns quiet no longer brings back a finished topic when the full sync is first to see it.
- A done PR in the detail pane offers only Open on GitHub, like a done tile, also on a snoozed tile. A handled PR by someone else with nothing asked still led with Approve.
- A snoozed tile whose PRs are all done shows Open in its footer, like the detail pane, instead of "Mark done". Snooze stays to take the snooze back.
- "Ask <author>" is hidden for every automation account PostPile knows, not only `[bot]` logins.
- MCP `pr_context` and `search_prs` name the move of the PR itself, not of its tile, so they match the detail pane on stacks and sets.
- The MCP server says so, and asks for a reconnect, when the app was updated while it kept running.
- A snoozed tile no longer pings. A bot's event the agent raised to loud used to leave the snooze in place and still send a Mac notification for it.
- An event the agent raises to loud after the poll saw it, like a push after your approval, now pings (and wakes a snooze) while it is fresh. The poll had already decided it while it was quiet, so no notification came.

### Removed

- "Leave GitHub alone, start fresh here" in the inbox cleanup. It hid things in PostPile that stayed unread on GitHub; a stored start-fresh date is dropped on upgrade, so they show again. "Mark everything older than 14 / 30 days read on GitHub" stays.

## 0.11.1 (2026-09-29)

### Fixed

- Your own unsubmitted review no longer counts as your reply. A pending review, or its pending inline comments, kept an ask quiet while the answer was still unsent, and could let PostPile mark the thread read on GitHub.
- Approve approves the commit you looked at. If new commits arrived since the pane last refreshed, the approval is refused with "New commits since you looked; take another look".
- PRs with more activity than PostPile fetches (more than 50 reviews, 60 comments, 50 review threads, 30 comments in one thread, 50 commits or 60 timeline events) are never marked read on GitHub by PostPile itself (bot-only, "you already dealt with it" or opened): something past those caps may be missing from what PostPile fetched.
- The MCP server no longer fails on a PR or topic after `instructions.md` was edited while the app was closed. It shows the glance as out of date until the app records the edit.
- With several reviewers asking for changes, the author's move stays until every one of them was asked to re-review after the author's push. Before, "Bob to re-review" could hide open work for Carol.
- A pending inbox cleanup stays pending when the lock closes while pending writes are sent, instead of being dropped as sent.
- Two processes taking over the same stale lock no longer delete each other's fresh lock: a takeover runs under a short-lived `postpile.lock.takeover` folder.
- Topic names are stored as one line of at most 80 characters, and agents only ever see them as data. A name that is empty after cleaning is refused. Existing names are cleaned once on update.

## 0.11.0 (2026-09-29)

### New

- MCP `refresh_from_github`: an agent can have the running app re-read a PR, or a topic's open PRs, from GitHub now. It only reads, skips PRs fetched in the last minute, allows 20 refreshes an hour across all agents, and only single PRs while your GitHub quota is low. Each one is in the action log.
- MCP `propose_topic_change`: an agent can suggest splitting PRs out of a topic, renaming it or merging it into another. The suggestion shows in the Inbox as "suggested by Claude Code", with the agent's reason, and nothing changes until you accept it. It comes with a preview of what accepting would do (a stack moves as a whole), at most 3 per topic, 10 in total and 20 a day, and expires after 14 days. The MCP `topic` tool shows agents what became of their suggestions.
- "Remove <team>" in the detail pane on PRs with a pending review request for one of your teams: removes the team's review request, unsubscribes you from the PR's notifications and marks the PR done. Asks once, cannot be undone, blocked while GitHub writes are locked.

### Changed

- A topic opens with no tile selected when nothing in it is unread (under Unread), and the right pane says "No tile selected". The app only auto-selects an unread tile (under All, else the first open one), never a done one. Switching the All / Unread filter picks again under an app-picked tile; if that tile changes state while you look at it, it stays in the pane and in the grid until you move on.
- Done tiles offer Open and nothing else: no Mark read button and no Snooze, in the tile footer and in the detail pane (where Open on GitHub leads).
- The detail pane acts on the PR you look at: on a stack or set, Mark read and Mark done mark only the selected PR (with its own undo), the label follows that PR, and there is no mark button while that PR is still your move. Snooze stays in the tile footer for sets and stacks. Single-PR tiles behave as before, and the tile footer still acts on the whole tile.
- The coral dot marks every PR of a stack or set that keeps the tile from being done ("Not done yet"), on read tiles too, so an open set says which PR still holds it. Mark a dotted PR done and its dot goes.
- Opening a PR in PostPile also marks it done there when nothing is asked of you on that PR (checked per PR now, not for the whole tile), not only read on GitHub. It happens when you move on (another PR or tile, closing the pane, leaving the app) after looking at it for 1.5 seconds, never while it is still on screen. A visit on github.com still only marks it read.
- The selected tile, and its topic in the sidebar, keep their place while selected, even when their state changes; they move once you select something else.
- The verdict pill on a multi-PR tile talks about the PR the footer names.
- Whose turn names the re-reviewer: once the author pushed after a change request and requested that reviewer again, it says "ada to re-review" instead of "rowan to address ada's changes". Also on your own PRs.
- A review request a bot made for you or your team counts like one a person made: it makes the tile unread and pings the same way. Before, a reviewer-assigning bot's request to your team was taken for bot activity and never pinged.
- Reviews routed to your team on PRs from outside the team no longer go through the ping check on every event. They ping once, when the PR's assessment says "Look closer" (even if a teammate reviewed already), and the tile turns unread with "Look closer: review routed to <team>". "Looks safe" and "Not yours" never ping for them.
- Your own merged or closed PRs are marked read on GitHub when only bots came after your last read or touch (the own-PR exception now only applies while the PR is open). Your own review after the last read no longer counts as someone else's activity.
- MCP answers are short by default: `pr_context` and `topic` take `detail: "full"` for everything. `search_prs` and `whats_on_me` page (`limit`, `offset`) and filter (`state`, `repo`, `whose_move`). Unknown PRs and topics, and bad filters, come back as errors with an example.
- `pr_context` says when PostPile last fetched the PR and whether the running app checks it again within a minute.
- Accepting a topic proposal that no longer fits (its topic was merged or retired, or a split's PRs moved elsewhere) is refused with the reason instead of moving PRs from other topics.
- GitHub text in MCP answers sits in a fence with a random id, with control characters and invisible Unicode removed.

## 0.10.0 (2026-09-29)

### Changed

- Whatever happened on a PR before your own last action on it counts as seen, however you acted (github.com, the gh CLI, GitHub Mobile, an agent commenting as you): your review, a comment or reply, a push to your own PR, or merging or closing it yourself. A "ready for review" from before your CLI approval no longer keeps the tile unread, and never pings.
- "New since you looked" can now say "since you merged it" or "since you closed it"; a push to someone else's PR no longer counts as your last look.
- Threads where you reviewed or replied after everything unread (from the gh CLI, GitHub Mobile or an agent) are marked read on GitHub after a sync, your own PRs included, only while GitHub writes are unlocked. A push does not count, and a merge without your review stays unread unless you acted after it. "Handled quietly" lists them with the reason ("you approved after it").
- A push to your own PR answers a mention or reply before it, like a comment would: "this needs a merge-in from master" stops being your move once you pushed.
- The move for a mention or a reply says what happened ("lyra mentioned you", "lyra replied to you") instead of "Reply to …". A question still says "Answer lyra's question".
- Opening a PR in the detail pane marks it read on GitHub, like a visit on github.com, when nothing is asked of you (the tile would be done after a mark-read), it is not snoozed and GitHub writes are unlocked. "Handled quietly" lists these as "opened in PostPile".
- A stale assessment looks stale: the verdict box goes grey and dashed, says "out of date" and folds the old advice behind "Show old assessment".
- One wording for "not up to date": "updating" while a sync or catch-up runs, "out of date" otherwise. The live footer says "paused while syncing".
- The detail pane's main button is the tile's main button (Mark read, Mark done, Snooze), with "Approve again" outlined next to it. The role chip reads "Reviewer", "Driver" and so on.
- Deletions in the Size fact get their own red; the Checks fact is plain grey with "N checks · M not passing".
- A single-PR tile shows its title once; the detail header shows just "PR" without a counter or arrows.
- The status bar drops the dollar figure from "last sync".
- Sidebar faces are PR authors only: you and your team in a sea team pill, then the other authors.
- Small grey text that carries information is darker and readable (4.5:1 or more).
- A repeated source chip shows once per block.
- A coral dot marks the PR that keeps a tile unread.

## 0.9.0 (2026-09-29)

### Changed

- CI is no longer a signal: the agents no longer see or mention check status (no more "hold approval until CI is green"), and failing CI on your own PR is no longer your move. The "Checks" line in the detail pane and the "Until CI is green" snooze stay.

## 0.8.0 (2026-09-29)

### Changed

- The live poll checks GitHub every minute, as GitHub's `X-Poll-Interval` asks, instead of every 10 seconds, and once right away when you switch to the app. `POSTPILE_POLL_SECONDS` can no longer go below GitHub's value.

## 0.7.0 (2026-09-29)

### Changed

- Threads you had read that came back only because of bots (CI, merge queue, review and deploy bots) are marked read on GitHub by PostPile after a sync, 10 minutes after the last bot activity at the earliest. Never your own PRs, never when something is your move or new for you, never a merge without your review, and only while GitHub writes are unlocked. "Handled quietly" in the sidebar lists the last 7 days.
- The notifications debug view shows each thread's ping decisions: pinged or withheld, by the rules or the agent, and why.
- One hourly usage event counts pings sent and withheld and threads handled quietly (counts only).

## 0.6.0 (2026-09-29)

### Changed

- New sidebar section "Changes you requested", right under Needs reply: open PRs where your latest review asks for changes. The ones where the author pushed or replied since come first; the ones still waiting on the author follow. The "author addressed your changes" case used to sit under To review. The Review filter covers both.
- Each topic shows once in the sidebar, in its most urgent section, instead of in every section where it has a PR. The Mine, Team, Reply and Review filters still find a topic by any of its PRs.
- Your own PRs stay under My PRs whatever area or team the code belongs to; only Needs reply ranks above them.
- The "your move" chip on a topic row names the most urgent move ("Reply", "Re-review", "Review", "Address changes", "Fix CI", "Merge") and how many more ("Reply +2"). Hover it to see every move.
- A reply or mention that asks nothing of you ("thanks", "yeah that's fine") no longer makes it your move: when the agent judges it quiet, the tile stops saying "Reply to …", the topic leaves Needs reply, and marking it read no longer says "still your move". A real question still waits for your answer.
- Comments and review texts from people now show in full in the detail pane, in "New since you looked" and in the activity list. They used to be cut to one short line. Bot and CI lines stay compact.

## 0.5.0 (2026-09-29)

### Changed

- PRs that merged without your review are no longer tucked into Done. Their tile stays in the list with a grey line ("nell merged it without your review"), never unread and never a ping, until you mark it read, which also marks it read on GitHub. The agent now also glances these PRs after the merge, so "Look closer" tells you which ones are worth a look; "Not yours" moves one to Done. The topic row says how many are waiting ("2 merged without you"), and a topic with one doesn't retire. This works for everyone; the "merged without my review" instruction is no longer needed.

## 0.4.0 (2026-09-29)

### New

- Setup checks your instructions before you accept them. The Accept step says which lines PostPile can't act on (rules for coding agents, like pushing or merging), which sit under the wrong heading, and which are too vague. Each note has a fix: remove the line, move it, or use a suggested wording. These are only suggestions: Accept saves the text as it is.
- Each section in setup's review step says what it is for. Preferences says that PostPile never pushes, merges or reviews code.

### Changed

- Topic areas name the part of the product or codebase the work touches ("Data warehouse", "posthog-cli") instead of a catch-all like "Dev tooling". Existing topics get a better area the next time their dossier updates.
- PostPile keeps well under your GitHub rate limit, which it shares with your own `gh` and other tools. With half or less of the hourly limit left, the hourly background sync waits for the reset and the live poll slows to once a minute; at a fifth or less the live poll waits too. "Sync now" still works. The status bar says so while it happens, e.g. "GitHub quota low: background sync paused until 14:05".
- The setup draft leaves rules for coding agents out of Preferences, even when your Claude Code notes have them.
- No live poll, Mac notifications or agent catch-ups while first-run setup is open. They start once you accept or skip setup, so setup's own agent calls don't wait behind them.

## 0.3.1 (2026-09-29)

### Changed

- Finished topics leave the sidebar on their own: every sync retires a topic once all its PRs are merged or closed, nothing is unread or snoozed, and it has been quiet for 3 days (was 14 days, and only in the nightly tidy-up). A new event or PR brings it back. Topics retired in the last 30 days wait in a folded "Finished" drawer at the bottom of the sidebar.

## 0.3.0 (2026-09-29)

### New

- Read-only MCP server, `postpile-mcp`: other agents can ask what PostPile knows about a PR and its topic (`pr_context`, `topic`, `search_prs`, `whats_on_me`). Set it up with `claude mcp add postpile -- postpile-mcp`. It ships inside the app and Homebrew links it. From the repo, run `pnpm cli mcp`.
- "Add to Claude Code": while Claude Code does not have PostPile's MCP server, the status bar shows "agents: not connected". A click offers to add it (`claude mcp add --scope user`), shows the command for other agents, or hides the item with "Not now". The last setup step offers the same. Nothing is added without the click.

### Changed

- Topics are cut by goal: every agent gets the same definition of area, topic, tile and set, and a PR no longer lands in a broad topic it only shares a repo or a word with. With no live goal to join, it gets a new topic.
- The nightly tidy-up applies small topic splits (up to 3 PRs) by itself. Bigger splits still wait in the Inbox.
- A team review request routed to your team is no longer your move while someone else's change request stands (it is the author's move), or when the agent glance says Not yours. Marking such a tile read makes it done.

### Fixed

- The first sync no longer runs for 20+ minutes on a big inbox. Notifications older than 30 days are left alone, one sync takes at most 60 PRs (newest and unread first), and when there are more, the next background sync follows 2 minutes later instead of an hour.
- The repo menu says "6 topics" instead of a bare "6" that read like an unread count.

## 0.2.1 (2026-09-29)

### Fixed

- Usage analytics: finishing or skipping setup is now recorded, so the activation funnel shows it.
- Usage analytics: a sync that fails halfway is recorded as failed, not as completed.

## 0.2.0 (2026-09-29)

### New

- Update reminder: when a new release is out, the title bar shows "Update available" with the release notes and the `brew upgrade --cask postpile` command. "Later" hides it until the next version. The app asks api.github.com for releases every 6 hours, without a token. Turn it off with `POSTPILE_UPDATE_CHECK=0`.
- New PRs get their glance within a minute or so instead of waiting for the next sync. When the live poll brings new activity or a PR without a glance, the app updates that topic and its glances right away. Capped per day with `POSTPILE_CATCHUP_CAP` (default 300 agent calls, 0 turns it off).
- A full sync runs in the background every 60 minutes while the app is open, shown in the title bar like any sync. Change the interval or turn it off (0) with `POSTPILE_AUTO_SYNC_MINUTES`.
- Glances name up to three files to look at first, with why and +/- counts, linking to the PR's files on GitHub. FYI: existing glances are written again once on the next sync to get them.
- The PR description shows in the detail pane, in a small scroll box with Expand. Raw HTML, PR template comments and remote images are left out.
- Stack layers show where they sit: a small blue tag like "1/3" (1 = bottom) before the PR title, in tiles, in stacks inside sets and in the detail pane. The tooltip names the PR it builds on.
- Usage analytics, on by default: counts and enums only (syncs, tile opens, proposal decisions, tool health and the like), never PR titles, bodies, repo or branch names, logins, prompts or agent text. Identity is a hashed GitHub id, never the login. Turn it off with `POSTPILE_TELEMETRY=0` or `DO_NOT_TRACK=1`. Details in README › Privacy.

### Changed

- A tile's button only says "Mark done" when marking it read actually makes it done. On a PR that still waits on you (say the author addressed your changes) it says "Mark read", and once read Snooze becomes the main button, next to "Review on GitHub". The toast says "Marked read. Still your move: re-review." and offers "Snooze until next push". Read tiles get a regular-weight title and keep their place in the list.
- Coming back to a PR you already reviewed, commented on or marked read, the tile's "why now" line says what changed since then: "6 commits since your changes request", "lyra replied to your review", "lyra requested changes since you approved". Bot and CI activity never counts. First-time asks keep their wording.
- The detail pane's "New since you looked" box moved up under the title and says since when ("since your changes request yesterday"). It shows up to 3 lines, folds bot and CI activity into one line, and the activity list below no longer repeats it.
- Every PR lands in a topic on the sync that sees it: the agent picks an existing topic or starts a new one named after the work. Unsorted only holds PRs the agent could not get to yet (daily limit, `claude` missing, a failed call), and the next sync places them. PRs an earlier version left in Unsorted get placed on the next sync too.
- The daily memory tidy-up (merge suggestions for small topics, merging duplicate facts, retiring finished topics) runs by itself when it is due.
- PR state reads like GitHub: rows show a state icon (open, draft, merged, closed, queued) and the review state in words ("Needs review", "Approved", "Changes requested"), and drafts get a DRAFT chip. CI status moved out of rows and tiles; it only shows in the detail pane's Checks line.
- Clearer glance status instead of "the next sync picks it up": "Writing the glance…", "Glance queued", "Agent features are off", "Waiting: daily agent limit reached", and "Glance failed" with a Retry button.
- A low-risk glance no longer shows a red RISK box; the verdict already covers it.

### Fixed

- Fewer macOS permission prompts. The app no longer runs your login shell at launch to find tools (that ran your whole `.zshrc` in PostPile's name); it reads `/etc/paths` and `/etc/paths.d` and adds the usual install folders. Tools installed elsewhere (mise, asdf) go in `toolPath` in `~/.config/postpile/config.json`. `gh` and `claude` run in an empty app folder, agent calls leave out your CLAUDE.md, memory, skills and claude.ai connectors, and the work context sweep stays out of Documents, iCloud, cloud drives, other apps' data and `/Volumes`. FYI: old grants can be cleared with `tccutil reset All com.posthog.postpile`.
- Stacks no longer go missing. A stack whose bottom PR merged stays one stack, a closed attempt no longer pushes the open PRs that replaced it out of the stack, and a stack with a PR in a retired topic still shows in its active topic. Stacks inside a set show as stacks. PRs from forks never join a stack by branch name.
- No more stray focus borders on tiles after going back and forward.
- Approving (or marking read) no longer jumps to another topic or tile. The picked topic and tile stay on screen until you pick something else or change a filter, even when the topic leaves the Review filter or the tile turns done or read. The tile also stays in the Unread list while it is selected.

## 0.1.0-alpha.0 (2026-09-28)

First public build. macOS arm64 only, ad-hoc signed, not notarized.

- Topics instead of a notification pile: an agent groups PRs into topics and keeps a dossier per topic. Renames and merges are proposals you accept.
- Queues (Needs reply, My PRs, Team's PRs, To review, Team mentioned) that hold topics, with tiles that say for whom, why now, what state and whose move.
- Stacks stay together as one unit; agent-grouped sets for related PRs.
- Per-PR glances (verdict and risk) with sources, recheck and forget.
- Live notification poll with Mac notifications for pings that are your move.
- GitHub stays the source of truth for read/unread. Writes (approve, comment, mark read) sit behind a lock, and queued mark-reads have an undo window.
- `instructions.md` for your own rules, changed only by hand or through accepted proposals.
- Setup on first run: checks gh, your GitHub login, notification access and the claude CLI (with the exact fix commands), sweeps your last 30 days of PRs, CODEOWNERS or owners.yaml rules and work context, and has the agent draft your `instructions.md`. Every line says where it came from; edit it, tell the agent what's off, pick quiet repos and, if you like, a main repo, then accept. Skip it or run it again from "Your instructions"; a re-run shows up as a diff and a new version. `POSTPILE_SETUP_MODEL` picks its model (default opus).
- Daily work context sweep over `~/.claude` with secret masking and a skip list (default `personal,private`). Edit your own list under "What you're working on"; it is saved to `~/.config/postpile/config.json` as `sweepSkip`, so it also holds when the app is started from Finder. `POSTPILE_SWEEP_SKIP` still wins when set.
- A team @-mention stops being your move once you read the tile; personal questions and mentions stay until you answer.
- The CLI's `sync` and `consolidate` now respect `POSTPILE_MAX_AGENT_CALLS` (default 150) when no `--max-agent-calls` is given, and `pnpm cli ... --read-only` opens the database read-only.
- Approvals say who gave them: "approved by agent" in the status pill and "approved by reviewbot (agent)" in the detail when only a bot (for example an AI review agent) approved. Still counts as approved, like on GitHub; glances know whether a person or an agent approved.
- Sonnet calls are pinned to Sonnet 5.5 (`claude-sonnet-5-5`) instead of the `sonnet` alias. FYI: the model is part of the glance and set hashes, so existing glances and sets regenerate once on the next sync. `POSTPILE_MODEL` / `POSTPILE_GLANCE_MODEL` still override it.
- About box with version, Help links to the repo and issues.
- Missing `gh` or `claude` no longer ends in failing syncs and a red footer. The app checks both once, says what is missing with the exact fix (`brew install gh` + `gh auth login`; install Claude Code + `claude auth login`) and a Check again button, and looks again by itself on a backoff. Without gh the first screen is that fix instead of errors; without claude everything runs on rules only and says so ("Agent features are off: claude not found"). An expired gh token is picked up after `gh auth login` without a restart, and a Claude usage limit pauses the agent until it resets. `pnpm cli tools` prints the same check; `~/.claude/local` joins the folders searched for a Finder launch.
- FYI for anyone who ran a pre-release build: the bundle id changed from `com.postpile.app` to `com.posthog.postpile`, so macOS asks for notification permission again. Data stays in `~/Library/Application Support/PostPile`.
