# Snow Index · Public Beta

[Explore the conditions.](https://mariacharrouf.github.io/snowindex/) Independent, free, non-commercial winter mountain research. Verify forecasts and warnings with the issuing services. No safety assessment.

## Shared weather

Standard Linux GitHub Actions runners build GitHub Pages from main. The public workflow runs on release, manual dispatch and at 05:37, 11:37, 17:37 and 23:37 UTC. Each deployment includes only static assets and validated forecast files. No API credentials, database or billable fallback. Failed builds leave the preceding deployment live. Check Actions for failures and schedule deactivation after 60 days of repository inactivity. Avoid unnecessary dispatches or pushes.

Open-Meteo Best Match and ECMWF via [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Period sums and unit conversions are calculated in the browser. See [source register](https://mariacharrouf.github.io/snowindex/sources.html) for additional attribution.

A refresh uses 401 × 2.6 plus 244 = 1,286.6 weighted calls, capped at 1,460 including retries and 350 per rolling 62 seconds. Normal scheduled cost is 5,146.4 per day. No bulk browser fallback. Snapshots are marked stale after 8 hours and rejected after 24 hours on read. Browser requests for detailed forecasts, user points, observation comparisons, geocoding and alternate models are metered separately. Cached values keep their original timestamps. The per-browser guard is not an application-wide counter. Watch rate limits and shared runner IP throttling. Named model queries across a whole band cost up to 108 per selection. Keep the site non-commercial and review capacity before growing traffic.

To reproduce the build use Node 24 and the file allowlist in .github/workflows/pages.yml. Serve the resulting _site directory over HTTP. Running the generator consumes real quota. No production snapshots or user inputs are committed.
