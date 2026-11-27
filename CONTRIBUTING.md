# Contributing

## Suggest an organisation

Open the "Add an organisation" issue form. Fill every field and tick the consent box. The form asks for no personal details about you.

An organisation can be listed when:

- It is based in or primarily works in India.
- Free and open source software is its primary choice, and proprietary tools are the exception.
- The evidence page is public and needs no login. This is a public page where the organisation names the software it uses.

These criteria are a draft until FOSS United confirms them.

## How a maintainer reviews

1. Read the issue and open the evidence page. Check that it names every software in the list.
2. If a software is missing from `data/software.huml`, add it first (name, website, category and description are required).
3. Add the `org-approved` label. A workflow adds the org to `data/orgs.huml` as `stage: pending` and opens a pull request.
4. Review the pull request. To publish the org, change `stage: pending` to `stage: listed`. Only listed orgs are built.

You can also run the writer yourself on a saved issue body: `just add-org issue.md`.

## Edit data by hand

Records are keyed by slug in `data/orgs.huml` and `data/software.huml`. Run `just check-data` before opening a pull request. It prints every problem at once, with the file, the record and the line.

Rules the checks enforce:

- A listed org needs `evidence_url` and at least one stack entry.
- A stack entry is a software slug that exists in `data/software.huml`.
- Software `category` must be in `data/vocab.huml`.
- Description is at most 280 characters, and URLs start with `http` or `https`.

## Use the data in another format

Every listed record is published as `/data.json` on the site. To get JSON from your own checkout, run `node -e "import('./lib/data.js').then(async (d) => console.log(JSON.stringify(await d.loadAll('data'), null, 2)))"`. For YAML, pass the JSON through any converter, for example `yq -p json -o yaml`.
