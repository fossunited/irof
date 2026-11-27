# India Runs on FOSS: project guide

A static directory of Indian organisations that run on free and open source software, built with 11ty. Read this before changing the stack so decisions are not reopened by accident.

## Stack decisions and why

- **HUML for data** (`@huml-lang/huml`, files start with `%HUML v0.2.0`, with the `v`). Files are reviewed by people and HUML allows comments. All syntax lives in one marked section of `lib/data.js`, so a format change is a small edit.
- **Few, large files.** Data is `data/orgs.huml` and `data/software.huml`, each a map from slug to record, plus `data/vocab.huml`. Code for data is one module, `lib/data.js`. The schema is one file. Do not split into a file per record or a module per function.
- **Show data as it is.** A stack entry is only a software slug. There is no `status` or `role`, because the source lists do not state them and orgs will not tell us when they change. Fields are added only when a real need and a source exist. `license` on software is optional until licences are checked.
- **Slug is the key.** A record's slug is its key in the table. The loader checks slugs, links between files, categories and the listed rules, and collects every problem before failing.
- **11ty with Nunjucks**, autoescape on. Prose pages (About, Submit) are Markdown with Nunjucks inside, so their internal links must keep the `url` filter. The `url` filter with `pathPrefix` (from `IROF_BASE_URL`, default `/irof/`) prefixes every link. Logic stays in `derive` in `lib/data.js`, templates only loop and print.
- **Own small classless stylesheet** driven by custom properties, light and dark, WCAG contrast tested. A designed theme can replace `src/assets/style.css`.
- **No JavaScript on the site.** Pages are complete HTML. `/data.json` and the Atom feed are build output only and are never read back.
- **Submissions** come from the issue form. A maintainer label runs `.github/workflows/org-from-issue.yml`, which appends a pending org and opens a pull request. The writer reads nothing about the submitter.
- **CI is deploy only** (`.github/workflows/pages.yml`, push to `master`). Checks and scanners are added as the project matures, not before.
- **Tools are pinned in `shell.nix`**, used through direnv. Packages missing from the system come from the shell, not a global install.

## Working rules

- Commits use a conventional subject and a flat bullet list in easy English that states the purpose and reason of each change.
- No emoji, no em or en dashes (use `::`), no hard-wrapped lines.
- Reuse code and templates (shared includes, helpers) instead of repeating them.
- Let the user engineer and agent to only aid in research and options.
- Write code as docs
