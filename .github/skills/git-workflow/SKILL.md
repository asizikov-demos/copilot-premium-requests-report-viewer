---
name: git-workflow
description: >
  Handles git workflow: creating branches, atomic commits with conventional prefixes,
  PR creation with structured summaries, keeping PR descriptions updated on follow-up pushes,
  and post-merge cleanup.
  Use when the user asks to commit, create or update a PR, push changes, address PR feedback,
  or says a PR was merged.
---

# Git Workflow

Manage the git workflow for this project. Follow these conventions strictly.

## Branch Naming

Create descriptive branch names using category prefixes:

- `feat/short-description` — new features
- `fix/short-description` — bug fixes
- `refactor/short-description` — code restructuring
- `chore/short-description` — maintenance, deps, config
- `security/short-description` — security fixes
- `ui/short-description` — UI/UX changes
- `improve/short-description` — improvements and optimizations

## Commit Conventions

Each commit must be **atomic** — one logical change per commit.

Commit message format: `prefix: short imperative description`

Prefixes: `fix:`, `feat:`, `refactor:`, `chore:`, `ci:`, `docs:`, `test:`

Use `feat!:` or `fix!:` for breaking changes.

Rules:
- If this is the first commit in a batch and any non-Markdown code/config file changed, run `npm run build && npm run lint && npm run test` before creating commits. If all changed files are Markdown (`*.md`), skip build/lint/test and state that validation was skipped because the change is docs-only. If any validation step fails, abort immediately and return the failure to the caller. Do not attempt to fix unrelated issues from inside this skill.
- Keep the subject line under 72 characters
- No period at the end of the subject line
- Always include this trailer at the end of every commit message:
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`

Before creating any commit, review staged changes with `git diff --cached` to ensure only intended changes are included.

## PR Creation and Updates

After all commits are ready and pushed:

1. Push the branch: `git push -u origin <branch-name>`
2. Create a PR with `gh pr create`
3. PR body must include a **summary table** of all commits:

```markdown
| Commit | Change |
|--------|--------|
| `fix:` description | What was fixed and why |
| `feat:` description | What was added |
```

When reporting success back to the user, include the branch name, relevant commit SHA(s), and PR URL.

## PR Follow-Up Pushes

When a branch already has an open PR and you push additional commits:

1. Read the current PR body with `gh pr view --json body -q .body` and use that exact content as the base for your update. Do not generate a fresh PR description from scratch.
2. Push the branch updates.
3. Refresh the PR description with `gh pr edit` so it reflects the latest state of the branch.
4. Treat the PR body as a surgical update, not a full rewrite:
   - preserve existing sections such as summary prose, validation steps, and other reviewer context
   - update the **summary table** to include new commits
   - remove or rewrite outdated entries when the implementation changed
   - mention review feedback fixes in the description when the new commits address PR comments
5. If the PR body does not already contain a summary table, add one without removing the rest of the description.
6. Before running `gh pr edit`, verify the updated body still contains the important sections from the original PR description.

## PR Artifacts (When Requested)

PR artifacts are Markdown or HTML reports published to the pull request's **Artifacts** tab; they are separate from the PR description, comments, and workflow artifacts. Publish one only when the user requests it.

- Prefer the configured GitHub MCP publishing tool when requested. The GitHub account must have the **Pull Request Artifacts** feature preview enabled, and MCP requires GitHub MCP Server v2.3.0 or later with `pull_request_artifacts` enabled. For a local server, use `--features=pull_request_artifacts` or set `GITHUB_FEATURES=pull_request_artifacts`. Confirm the publishing tool is actually available; do not assume the feature is enabled. See the [GitHub artifact publishing guide](https://docs.github.com/en/pull-requests/reference/pull-request-artifacts).
- If MCP publishing is unavailable, explain the blocker and ask before switching methods, especially when the user explicitly requested MCP.
- If the user authorizes GitHub CLI publishing, install the `github/gh-pr-artifact` extension if needed, then publish with `gh pr-artifact publish <PR-URL> --name <artifact-name> --body-file <report.md>`. For screenshots or videos, reference each local file in the Markdown report and pass it with `--attach <path>`.
- Keep artifact content limited to the requested evidence and selected visuals. Do not publish unselected design options. Do not add temporary reports or candidate assets to the PR branch unless the user asks.
- Verify the artifact appears on the target PR, inspect its contents and attachments, and confirm any associated commit is the revision the artifact describes.


## History Rewrites

If the user explicitly asks to redo commits, split a monolithic commit, or force-push a corrected branch:

1. Rebuild the branch history into atomic commits that match the conventions above.
2. Use `git push --force-with-lease` only when the user explicitly requested rewriting remote history.
3. After the push, make sure the PR description still matches the new commit set.

## Post-Merge Cleanup

When told a PR is merged:

1. `git checkout main`
2. `git pull origin main`
3. Delete the merged branch locally: `git branch -d <branch-name>`
4. Confirm the local main is up to date
