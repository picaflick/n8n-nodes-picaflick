# Changelog

## 0.1.1 (2026-12-07)

- Published from GitHub Actions through npm trusted publishing. Nothing in the node changed.

## 0.1.0 (2026-12-07)

The first release of the Picaflick node for n8n.

- Covers the Picaflick API v1 across 14 resources: Catalog, Movie, Show, Season, Episode, Person, Streaming Service, Watch, Watchlist, Show Progress, List, List Item, User, and Settings.
- Two ways to connect: OAuth2 with one-click connect (n8n 2.49 or later, over https or at localhost), or a personal access token.
- Return All pages through every result, and waits out rate limits and a busy server on reads.
- Writes send an idempotency key, so Retry On Fail never logs a watch twice.
- Pick movies, shows, people, lists, genres, and runs from a list, or give an ID or a picaflick.app link.
- Social Activity for movies, shows, seasons, and episodes.
- Runs of a show: Get Runs, Add Run, Update Run, Start Over, and Delete Run.
- Usable as a tool by n8n's AI Agent node.
