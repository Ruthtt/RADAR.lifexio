# SenseRNA: RNA Programming Sensor Design System

<p align="center"><img src="assets/lifexio-logo.png" alt="LIFEXIO" width="300"></p>

English · [简体中文](README.zh-CN.md)

[Open SenseRNA](http://119.29.207.251/)

SenseRNA designs endogenous RNA sensors that use ADAR (adenosine deaminase acting on RNA) to edit an A to I site in a target mature RNA. The edit switches on translation of a downstream reporter or effector. The local web interface takes a target sequence, proposes DNA sensor candidates for insertion into an expression vector, and screens each candidate against human or mouse mature transcripts with BLAST+.

SenseRNA runs entirely on your own machine or server. Target sequences are sent only to the local SenseRNA server, and BLAST query files are deleted after each job.

## Features

- Candidate generation around a central CCA motif (CCA → TGG → TAG design route), with optional exploratory motifs GCA, TCA and CAA.
- Single sensor, AND (two sensors in series), and NOT (miRNA repression sites) logic modes.
- Flexible repair and strict screening design modes. Flexible repair mode can repair in-frame ATG and extra stop codons near the switch, with options for each.
- Optional upstream Kozak + ATG or upstream 2A, and downstream 2A, for assembling a complete insert.
- Optional design range limit on the input coordinates.
- Mature transcript BLAST against human or mouse cDNA and ncRNA references, with off-target gene and transcript counts for each candidate.
- Recommendation score from transcript risk, sensor RNA structure, background signals and output pathway, reported as a 0–100 engineering score or a score range when some components are missing.
- Candidate table sorting and a sequence map that links each candidate to its position in the input.
- English and Chinese interface, switched with **English / 中文** in the header.

## Run locally

Requirements:

- Node.js 18 or newer.
- Linux or Windows, with the BLAST+ 2.17.0 binaries that `setup-transcriptomes.js` downloads into `tools/`.
- Enough disk space for the human and mouse reference libraries and BLAST indexes, which together take about 3.6 GB in the current server deployment.

Steps:

```bash
npm run setup
npm start
```

`npm run setup` downloads and indexes the human and mouse mature transcript libraries. Run it once before the first design job. Then open `http://127.0.0.1:8765/` in a browser. The server binds to `127.0.0.1` by default. Stop it with Ctrl+C.

The BLAST search needs the local server. Opening `index.html` directly does not run transcript matching.

Optional setup:

- `npm run setup:structure` installs the ViennaRNA Python package used for local RNA structure scoring. Pass the Python path as an argument if the default interpreter is not the one you want.
- `npm run setup:annotations` imports a precomputed coding annotation file for CDS and UTR context. Pass `--check` to validate a file without importing it.
- `npm run setup:genomes` builds genomic reference indexes for the legacy genome BLAST endpoint. This step needs much more disk space and is not used by the default web interface.

## Configuration

The server reads these environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `RADAR_PORT` | `8765` | Port the server listens on |
| `RADAR_BIND` | `127.0.0.1` | Address the server binds to |
| `RADAR_ALLOWED_HOSTS` | `127.0.0.1:<port>,localhost:<port>` | Comma-separated Host headers accepted by the server |
| `RADAR_ALLOWED_ORIGINS` | Derived from allowed hosts | Comma-separated Origin headers accepted by the server |

Set `RADAR_ALLOWED_HOSTS` and `RADAR_ALLOWED_ORIGINS` when a reverse proxy serves RADAR under a different public host. The deployment template in `deploy/` shows a complete example.

## API

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Returns server status and version |
| `GET /api/references` | Returns the status of the transcript reference libraries |
| `POST /api/design` | Starts a design job. Body is JSON with `sequence` (string), `species` (`human` or `mouse`) and optional `options` |
| `GET /api/jobs/:id` | Returns the job status and, when finished, the design report |

Only one BLAST job runs at a time. A second job request returns HTTP 409 until the running job finishes or is cancelled.

## Deployment

The `deploy/` directory contains a systemd unit, an Nginx template and an environment file template for an Ubuntu server. The Node process listens on `127.0.0.1` only, and the reverse proxy exposes it to the network. See [deploy/README.md](deploy/README.md) for the full procedure.

## Screenshots

![SenseRNA in English](docs/screenshots/radar-en.png)

![SenseRNA in Chinese](docs/screenshots/radar-zh-CN.png)

## Limitations

- Scores are engineering rules. They do not predict measured editing efficiency or expression level.
- Candidates still need experimental testing with positive and negative target conditions.
- Off-target screening covers mature cDNA and ncRNA references only. The default interface does not search genomic or intronic sequences.
- The RNA structure score requires ViennaRNA, and results show a score range when that component is not available.

## Changelog

The version history is in [README.zh-CN.md](README.zh-CN.md).

## Repository guide

| Path | Purpose |
| --- | --- |
| `index.html`, `app.js`, `view.js`, `styles.css`, `results.css` | Web interface and result rendering |
| `locale.js` | English and Chinese interface text |
| `engine.js` | Candidate generation, repair rules and scoring |
| `blast.js`, `transcript-blast.js` | BLAST+ search and result analysis |
| `structure.js`, `structure-worker.py` | Local RNA structure calculation |
| `references.js` | Reference library and tool locations |
| `server.js` | Local application server and job queue |
| `setup-*.js` | Reference library and annotation setup scripts |
| `deploy/` | Deployment templates and guide |
| `docs/screenshots/` | Interface screenshots |
| `LICENSE` | Repository license |
