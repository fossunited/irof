# India Runs on FOSS

A directory of Indian organisations that run on free and open source software.

## Develop

All tools are pinned in `shell.nix`. With direnv the shell loads on entering the folder.

```sh
direnv allow     # or: nix-shell
just             # list tasks
just install     # npm install
just serve       # live preview at http://localhost:8080/irof/
just build       # build into _site
just test        # run the tests
just check-data  # check every data file and the links between them
just add-org f   # append the org in a saved issue body f as pending
```

## Data

Data is plain text in [HUML](https://huml.io), one table file per kind, each a map from slug to record.

```
data/orgs.huml        organisations
data/software.huml    software
data/vocab.huml       allowed categories and org types
schema/irof.schema.json   rules for both record kinds
```

`lib/data.js` is the single module for the file syntax, the schema checks, loading, the derived site model and the issue-form writer. The site publishes every listed record as `/data.json`.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licences

Site code is under [GPL-3.0](LICENSE). Content and data are under [CC BY-SA 4.0](LICENSE-CONTENT).
