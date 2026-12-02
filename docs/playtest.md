# The Ford private playtest

## Three rounds

Recruit five to eight people per round. In round one, invite the operator's circle. Aim for two thirds who play this genre and one third who do not, with English and French speakers. In round two, invite strangers from communities that allow playtest requests. In round three, invite new strangers and bring back two or three round-one testers. Thank participants in the credits with their permission and give them a key at release.

Observe two screen-share sessions per round. Ask permission to watch, keep the same opening instructions for everyone, and let players find their own way unless they ask to stop. Offer the same optional story prompt after unobserved sessions. Keep recruitment contact details separate from game data.

1. Give each participant the round's private link and let them choose their reporting preference before entering. Note build and language. Let them stop when they would naturally stop.
2. Ask the player to use **End the session** at the end of the visit. The first prompt asks what happened at the Ford. Give players room to write or record a voice note of up to two minutes, and request permission before receiving either. Ask about confusing bonds or grudges only after the unprompted retelling.
3. Ask the player to save their personal follow-up link. The question opens 48 hours after the immediate reply. Send a brief reminder after 48 hours through the recruitment channel, asking them to reopen the link they saved. The build collects no contact details.
4. For each round, record the share of players who retell a story with a named character and a cause (target 60%), the share who can explain a bond or grudge (70%), and the median voluntary session duration (25 minutes). Compare the immediate and later replies to see what stayed with players. Keep the denominator and missing responses with each result.

## Round zero

One tester tried v0.2.0. They could operate the controls and camera and distinguish their own companions, but could not place the wreck, the three Lowkin or the cart. Wolves looked like dogs and wiped their first company. On a second attempt the large button played the opening steps for them and gave them no lead after the toll choice. They also missed the portraits, needs and chronicle, and could not reliably tell villagers, raiders and wildlife apart. No story emerged from the session. In the next round, observe whether players choose their own first action, recognise a warning and find something to investigate after the decision. Check whether they can name a companion and explain what happened without prompting.

## Release and private access

Use a Node 22 Render **Web Service** with a persistent disk in Frankfurt. Serve the production bundle and accept replies on the same origin. Configure the service in the Render dashboard with automatic deployments off, health check path `/healthz`, build command `npm ci && npm run build` and start command `npm run playtest:serve`. Deploy the exact commit of a published GitHub release from `main` after CI is green on that commit. Set the release tag as `PLAYTEST_RELEASE` so the same version appears in game and in session telemetry. Retain the release changelog with the tag. [Render deployment](https://render.com/docs/deploys) · [Render regions](https://render.com/docs/regions)

| Environment variable | Value |
|---|---|
| `PLAYTEST_ORIGIN` | Exact HTTPS origin of the service, without a trailing slash |
| `PLAYTEST_REGION` | `frankfurt`, matching the service and its disk |
| `PLAYTEST_DATABASE_PATH` | SQLite file path on the persistent disk |
| `PLAYTEST_SIGNING_KEY` | A randomly generated cookie signing key of at least 32 characters |
| `PLAYTEST_INVITES` | Three distinct URL-safe random invite codes of at least 24 characters, comma-separated in round order |
| `PLAYTEST_RELEASE` | The published release tag, including any prerelease suffix |
| `PORT` | Render supplies the listening port |

Give participants `/join?invite=<round code>` on that origin. The link opens The Ford after a signed access cookie is issued. An invitation can be shared by anyone who has the link, so distribute it through the recruitment channel. Keep the signing key stable over a round. A follow-up link opens only its own question, including in a browser with no invite cookie. Treat both links as private and keep them out of analytics, support tickets and exports. Verify the origin's TLS, invitation, release version, en/fr playthrough, microphone permission and pre-consent network trace on the deployed build.

## Data handling and export

The invite establishes the round. Analytics and crash categories use a random install and session ID. Analytics can record session start/end, company creation, entry into The Ford, company wipe, the empty mod-set fingerprint, frame timing and crash categories. The shared schema reserves Seal attempts/results, ambitions, stealth detections and desyncs for slices that produce those events. Crash reports contain a fixed category. This private build stores its telemetry and retellings on its own EU service. It sends no player responses to an external forms or analytics provider.

The first reply and follow-up are independent opt-ins and share an anonymous session ID. A reply can include text or PCM audio, or both. The server validates the audio length from the samples. The follow-up can be submitted once and expires with the initial reply. Raw telemetry is collapsed to anonymous totals within 90 days and crash reports expire within 30 days. Players can delete raw reports from Settings. Playtest retellings have a 90-day deletion limit, measured from the first reply. The service sweeps the live database on startup and once a minute. Production removes replies and raw analytics from the live database by day 82 and crash reports by day 22 to allow for Render's seven-day snapshot window and a one-day operating margin. [Render disk snapshots](https://render.com/docs/disks#disk-snapshots)

From the EU service shell, with the same `PLAYTEST_DATABASE_PATH`:

```sh
npm run playtest:export -- 1 round-1.json
```

The script creates a single private JSON file for the selected round with the immediate and later replies grouped by session, voice data as base64 WAV, and a deletion deadline. It excludes expired replies, access links and install identifiers. Keep exports in EU-controlled storage with access limited to the playtest team. Delete each exported reply by its deadline, including any copies, or delete the entire export by its earliest deadline.

A local production preview is exercised by `npm run ci` with dummy invite codes and a test database under `.cache`. Verify Render's region, disk and snapshot expiry on the provisioned service before recruiting. Check the actual build's frame timing on a representative integrated GPU and record the result separately from software-rendered Chromium smoke tests.
