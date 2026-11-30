# Reel benchmark summary

| label | file | duration_s | visual_novelty_pct | static_pct | dead_hold_count | longest_static_s | full_frame_motion_pct | motion_energy_cv | cuts_per_min | integrated_lufs | true_peak_dbtp | silence_pct | flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| camera-engine | docs\benchmarks\grammar-pack\prior-camera-engine\how-apis-work_9x16_fulls_1.mp4 | 32.3 | 84.4 | 8.8 | 1 | 1.7 | 83.4 | 1.26 | 1.9 | -14.1 | -0.1 | 0.0 | 1 dead holds >1.5s; few visual changes (<8 cuts/min); true peak > -1 dBTP |
| camera-engine | docs\benchmarks\grammar-pack\prior-camera-engine\how-rag-works_9x16_fulls_1.mp4 | 31.3 | 41.9 | 24.2 | 0 | 0.8 | 54.8 | 1.33 | 0.0 | -14.1 | -0.0 | 0.0 | static>15% (slide-like); few visual changes (<8 cuts/min) |
| camera-engine | docs\benchmarks\grammar-pack\prior-camera-engine\what-is-mcp_9x16_fulls_1.mp4 | 31.0 | 40.0 | 27.0 | 0 | 1.5 | 57.8 | 1.32 | 0.0 | -14.1 | 0.2 | 0.0 | static>15% (slide-like); few visual changes (<8 cuts/min); true peak > -1 dBTP |
| grammar-pack | episodes\how-apis-work\out\final\how-apis-work_9x16_fulls_1.mp4 | 32.3 | 84.4 | 8.8 | 1 | 1.7 | 82.9 | 1.22 | 1.9 | -14.0 | -0.5 | 0.0 | 1 dead holds >1.5s; few visual changes (<8 cuts/min); true peak > -1 dBTP |
| grammar-pack | episodes\how-rag-works\out\final\how-rag-works_9x16_fulls_1.mp4 | 31.3 | 45.2 | 13.4 | 0 | 0.7 | 56.5 | 1.23 | 0.0 | -14.1 | 0.3 | 0.0 | few visual changes (<8 cuts/min); true peak > -1 dBTP |
| grammar-pack | episodes\what-is-mcp\out\final\what-is-mcp_9x16_fulls_1.mp4 | 31.0 | 40.0 | 21.6 | 0 | 1.5 | 58.4 | 1.29 | 0.0 | -14.1 | -0.0 | 0.0 | static>15% (slide-like); few visual changes (<8 cuts/min) |

Lower is better: static_pct, dead_hold_count, longest_static_s, silence_pct.
Higher is better: visual_novelty_pct (share of seconds where the picture actually changes; Ken Burns on a still does not count), full_frame_motion_pct (camera/parallax), motion_energy_cv (rhythm), cuts_per_min (8-30 typical for reels).
Loudness target: about -14 LUFS integrated, true peak at or below -1 dBTP.