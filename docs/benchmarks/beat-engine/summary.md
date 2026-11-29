# Reel benchmark summary

| label | file | duration_s | visual_novelty_pct | static_pct | dead_hold_count | longest_static_s | full_frame_motion_pct | motion_energy_cv | cuts_per_min | integrated_lufs | true_peak_dbtp | silence_pct | flags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| baseline | docs\benchmarks\baseline\blind\1INI8G.mp4 | 32.3 | 18.8 | 16.1 | 1 | 4.5 | 76.2 | 3.29 | 7.4 | -14.0 | -0.5 | 0.0 | static>15% (slide-like); 1 dead holds >1.5s; low visual novelty (same picture second to second); few visual changes (<8 cuts/min); true peak > -1 dBTP |
| baseline | docs\benchmarks\baseline\blind\W9I226.mp4 | 31.3 | 3.2 | 87.6 | 5 | 6.3 | 1.1 | 1.36 | 0.0 | -14.1 | 0.3 | 0.0 | static>15% (slide-like); 5 dead holds >1.5s; low visual novelty (same picture second to second); little camera/parallax motion; few visual changes (<8 cuts/min); true peak > -1 dBTP |
| baseline | docs\benchmarks\baseline\blind\P7UT7Y.mp4 | 31.0 | 0.0 | 89.2 | 5 | 6.7 | 1.1 | 1.48 | 0.0 | -14.1 | -0.0 | 0.0 | static>15% (slide-like); 5 dead holds >1.5s; low visual novelty (same picture second to second); little camera/parallax motion; few visual changes (<8 cuts/min) |
| beat-engine | episodes\how-apis-work\out\final\how-apis-work_9x16_fulls_1.mp4 | 32.3 | 31.2 | 15.5 | 1 | 4.5 | 76.2 | 2.93 | 7.4 | -14.1 | -0.1 | 0.0 | static>15% (slide-like); 1 dead holds >1.5s; low visual novelty (same picture second to second); few visual changes (<8 cuts/min); true peak > -1 dBTP |
| beat-engine | episodes\how-rag-works\out\final\how-rag-works_9x16_fulls_1.mp4 | 31.3 | 19.4 | 74.2 | 7 | 4.3 | 15.1 | 2.23 | 0.0 | -14.1 | -0.0 | 0.0 | static>15% (slide-like); 7 dead holds >1.5s; low visual novelty (same picture second to second); little camera/parallax motion; few visual changes (<8 cuts/min) |
| beat-engine | episodes\what-is-mcp\out\final\what-is-mcp_9x16_fulls_1.mp4 | 31.0 | 10.0 | 74.1 | 5 | 3.7 | 15.7 | 2.23 | 0.0 | -14.1 | 0.2 | 0.0 | static>15% (slide-like); 5 dead holds >1.5s; low visual novelty (same picture second to second); little camera/parallax motion; few visual changes (<8 cuts/min); true peak > -1 dBTP |

Lower is better: static_pct, dead_hold_count, longest_static_s, silence_pct.
Higher is better: visual_novelty_pct (share of seconds where the picture actually changes; Ken Burns on a still does not count), full_frame_motion_pct (camera/parallax), motion_energy_cv (rhythm), cuts_per_min (8-30 typical for reels).
Loudness target: about -14 LUFS integrated, true peak at or below -1 dBTP.