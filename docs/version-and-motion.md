# Together 1.6 compatibility and dashboard motion

Checked official upstream releases on 28 November 2026. The latest overall release,
`26.11.21.1_(1)`, targets RimWorld 1.7 only. This deployment uses RimWorld 1.6, so
the server is upgraded from `26.8.31.1` to **`26.10.15.1`**, the final official 1.6
release: https://github.com/RimWorld-Together/Rimworld-Together/releases/tag/26.10.15.1.
Players must use the matching Together 1.6 client from that release.

The official runtime image is pinned by digest. Vendored server source and the
RTShared/RTNetwork assemblies come from tag `26.10.15.1`, commit
`d301605c61b96343a4f610e836db8367fd99c9a9`. The three existing policy patches remain:
initial world event-catalog upload is accepted, and disabled paid events, player
raids and Sites apply to native game admins too. Native handler tests run during
the Docker build. The update does not require resetting a world or game accounts.

Dashboard entrances use Anime.js **4.5.0**, pinned in the npm lockfile.
`MotionSurface` sequences panel shells, controls/metrics, then text with a custom
cubic Bézier curve and capped staggers. Only transform and opacity are animated.
Each mounted panel enters once, including panels arriving after an API response;
routine polling and editing do not replay the sequence. Hidden tabs enter on first
reveal. Completed/unmounted timelines revert their styles and temporary will-change.
Reduced-motion preferences skip animation, including preference changes during
playback. Keyboard focus and pointer interaction immediately reveal active content.

Browser acceptance: `node scripts/test-motion-ui.cjs` with Playwright available.
Set `MOTION_TEST_URL` for the running development/production build and `CHROME_PATH`
for Chrome on another operating system. The fixture verifies actual stage order,
stable layout geometry, no polling replay, route cleanup, reduced-motion changes,
mobile widths and immediate keyboard form interaction. Existing layout acceptance
uses reduced motion so measurements are independent of entrance timing.
