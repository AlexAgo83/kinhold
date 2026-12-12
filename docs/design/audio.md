# Music playback

To add music, drop its Opus file in `assets/audio` and add one entry in
`src/audio/tracks.ts` with the filename stem as its ID. The manifest supplies
the track title, group, ambient biome or fight role, and moment. The moment can
be `day`, `night` or `any`.

The first home soundtrack in a tab session starts with the main theme. Later
home visits, the character creator and Studio play the full ambient pool. The
home cycle also includes the Close place track. New and loaded games draw from
the region's biome and the global biome, with day and night preferences described
in [Sound direction](sound.md). Cycle follows manifest order and Shuffle draws
at random without an immediate repeat. Repeat track loops the current track.
Disabled tracks are excluded from each mode and from navigation resume. Fight
cues take priority in the region and the ambient cycle continues when the danger
and any aftermath have passed.

On navigation, the page saves the track ID, playback position and departure
time in session storage. If the destination accepts the track and its music
is audible, a record younger than ten seconds queues playback at the saved
position plus the navigation gap, with a 1.5-second fade. A missing or stale
record starts the usual playlist. If the decoded track cannot use the saved
offset, it starts from the beginning with the normal three-second fade.
The existing audio gesture and volume settings apply on every page.
