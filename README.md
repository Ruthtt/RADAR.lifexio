# RADAR RNA Sensor Designer

<p align="center"><img src="assets/lifexio-logo.png" alt="LIFEXIO" width="300"></p>

English · [简体中文](README.zh-CN.md)

[Open RADAR](http://119.29.207.251/)

RADAR is a browser interface for exploring ADAR-based RNA sensor candidates. It displays candidate windows, filtering decisions, and matches against human or mouse transcript references. The interface opens in English by default. Use **English / 中文** in the header to change the language.

## Run locally

Install Node.js 18 or newer. In the project directory, run `npm start` and open `http://127.0.0.1:8765/`. The application serves its own web interface and API.

Reference data and tool binaries are fetched separately from the Git repository. See the [Chinese documentation](README.zh-CN.md) for the original changelog and setup details, or the [deployment guide](deploy/README.md) for the server configuration.

## Screenshots

![RADAR in English](docs/screenshots/radar-en.png)

![RADAR in Chinese](docs/screenshots/radar-zh-CN.png)

## Repository guide

| Path | Purpose |
| --- | --- |
| `index.html`, `app.js`, `view.js` | Web interface and result rendering |
| `server.js` | Local application server |
| `deploy/` | Deployment templates and guide |
| `LICENSE` | Repository license |
