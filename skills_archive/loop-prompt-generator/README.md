# Loop Prompt Generator

A Codex / Agent Skill that turns a short project brief into a complete, self-iterating execution prompt designed to drive a capable agent toward a high-quality finished result.

## Example

Invoke:

```text
$loop-prompt-generator 做一个极简但高级的个人作品集网站，面向广告导演，重点展示视频作品。
```

The skill should return one self-contained execution prompt ready to paste into a fresh Codex, Claude Code, or other capable agent session.

## Install for current Codex user scope

Current OpenAI documentation lists the user-level skill directory as:

```text
$HOME/.agents/skills/
```

Place this entire `loop-prompt-generator` folder inside that directory.

Repository-scoped installation:

```text
<repo>/.agents/skills/loop-prompt-generator/
```

Then invoke it with:

```text
$loop-prompt-generator <your short project brief>
```

If a newly added skill does not appear, restart Codex.
