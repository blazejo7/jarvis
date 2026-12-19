# What the nightly run shipped

Newest last. Each entry: the day reviewed, what was fixed, what was skipped and why.

## 2026-12-18
- Nothing to fix: no conversations were logged and the live self-test was all green.

## 2026-12-19
- Fixed: the nightly review couldn't see live voice chat. Anything Jarvis's voice answered by itself (small talk, quick answers, "no, I said...") was never logged, only the asks it handed to the brain. Those voice turns are now logged too, without double-counting handed-over asks or the bare wake word.
- Note: the review again found no logged conversations, and the live self-test was all green.
