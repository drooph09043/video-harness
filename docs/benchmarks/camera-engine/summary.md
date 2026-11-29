# Reel benchmark summary

| label | file | duration_s | visual_novelty_pct | static_pct | dead_hold_count | longest_static_s | full_frame_motion_pct | motion_energy_cv | cuts_per_min | integrated_lufs | true_peak_dbtp | silence_pct | flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| beat-engine | docs\benchmarks\beat-engine\renders\how-apis-work.mp4 | 32.3 | 31.2 | 15.5 | 1 | 4.5 | 76.2 | 2.93 | 7.4 | -14.1 | -0.1 | 0.0 | static>15% (slide-like); 1 dead holds >1.5s; low visual novelty (same picture second to second); few visual changes (<8 cuts/min); true peak > -1 dBTP |
| beat-engine | docs\benchmarks\beat-engine\renders\how-rag-works.mp4 | 31.3 | 19.4 | 74.2 | 7 | 4.3 | 15.1 | 2.23 | 0.0 | -14.1 | -0.0 | 0.0 | static>15% (slide-like); 7 dead holds >1.5s; low visual novelty (same picture second to second); little camera/parallax motion; few visual changes (<8 cuts/min) |
| beat-engine | docs\benchmarks\beat-engine\renders\what-is-mcp.mp4 | 31.0 | 10.0 | 74.1 | 5 | 3.7 | 15.7 | 2.23 | 0.0 | -14.1 | 0.2 | 0.0 | static>15% (slide-like); 5 dead holds >1.5s; low visual novelty (same picture second to second); little camera/parallax motion; few visual changes (<8 cuts/min); true peak > -1 dBTP |
| camera-engine | episodes\how-apis-work\out\final\how-apis-work_9x16_fulls_1.mp4 | 32.3 | 84.4 | 8.8 | 1 | 1.7 | 83.4 | 1.26 | 1.9 | -14.1 | -0.1 | 0.0 | 1 dead holds >1.5s; few visual changes (<8 cuts/min); true peak > -1 dBTP |
| camera-engine | episodes\how-rag-works\out\final\how-rag-works_9x16_fulls_1.mp4 | 31.3 | 41.9 | 24.2 | 0 | 0.8 | 54.8 | 1.33 | 0.0 | -14.1 | -0.0 | 0.0 | static>15% (slide-like); few visual changes (<8 cuts/min) |
| camera-engine | episodes\what-is-mcp\out\final\what-is-mcp_9x16_fulls_1.mp4 | 31.0 | 40.0 | 27.0 | 0 | 1.5 | 57.8 | 1.32 | 0.0 | -14.1 | 0.2 | 0.0 | static>15% (slide-like); few visual changes (<8 cuts/min); true peak > -1 dBTP |

Lower is better: static_pct, dead_hold_count, longest_static_s, silence_pct.
Higher is better: visual_novelty_pct (share of seconds where the picture actually changes; Ken Burns on a still does not count), full_frame_motion_pct (camera/parallax), motion_energy_cv (rhythm), cuts_per_min (8-30 typical for reels).
Loudness target: about -14 LUFS integrated, true peak at or below -1 dBTP.