# Hindi Immersion

A single-user app for studying Hindi from video. Play **A morning in Agra**, tap समझ in your own captions or ताज in the lesson, then save a word and open Flashcards. Three short, narrated photo lessons are included.

## Windows setup

1. Install 64-bit Python 3.12 with the Python launcher, Node.js 24 LTS with npm, and FFmpeg with ffprobe. In PowerShell with WinGet, run each line below, then reopen the terminal.

   ```powershell
   winget install Python.Python.3.12
   winget install OpenJS.NodeJS.LTS
   winget install Gyan.FFmpeg
   ```

2. Download the source ZIP from GitHub and extract it. Double-click **start-windows.bat** in the folder containing server.py. The first run installs dependencies and builds the frontend. Keep that window open.
3. Visit http://127.0.0.1:8090 and use the same browser and address each time. Press Ctrl+C in the terminal to stop the server. For code updates run the manual setup again, using .venv\Scripts\python.exe in place of .venv/bin/python and py -3.12 in place of python3.12.

## Manual setup for macOS or Linux

Install Node 24, Python 3.12, ffmpeg and ffprobe. Run these commands from the project directory.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
npm run build
.venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port 8090
```

No paid API or account is needed for local practice. The first translation downloads the [Argos Hindi to English package](https://github.com/argosopentech/argospm-index) into models. The first transcription downloads the chosen [Faster-Whisper model](https://github.com/SYSTRAN/faster-whisper) to the Hugging Face cache. Allow several GB of disk space, extra temporary space equal to your movie, and time for CPU inference. Internet and any hosting or bandwidth charges are yours. The app does not purchase services.

## Watch

- Paste a YouTube watch, Shorts or youtu.be URL. The [official IFrame API](https://developers.google.com/youtube/iframe_api_reference) needs internet and an embeddable video. Some content is private, region restricted or unavailable. Allow the browser to send the normal origin referrer. Native YouTube captions can be visible without access to an interactive transcript.
- For videos you manage, copy .env.example to .env. Set YOUTUBE_TOKEN to a short-lived Google OAuth **access token** with youtube.force-ssl scope from a project with YouTube Data API v3 enabled. Restart the server. It tries [captions.list](https://developers.google.com/youtube/v3/docs/captions/list) and [captions.download](https://developers.google.com/youtube/v3/docs/captions/download) for a Hindi track when none is saved. Google requires sufficient edit permissions and charges API quota. Replace expired tokens manually. Respect [YouTube policies](https://developers.google.com/youtube/terms/developer-policies) and remove saved captions when access ends. No YouTube media is extracted, recorded or sent to Whisper.
- Select a subtitle file before opening a new video or use **Import captions** in Watch. Import replaces the transcript and its bookmarks. Use UTF-8 SRT/VTT with blank lines between cues. Plain text gets estimated timing, divided across known duration or four seconds per line. Use the pencil to edit text and seconds. Positive delay displays captions later.
- Local media plays via a browser object URL. For best compatibility use MP4 with H.264 and AAC. **Generate Hindi** sends the entire authorized local file to the configured server only after confirmation. On localhost it stays on the same computer. FFmpeg decodes 60-second chunks. The temporary file is deleted after processing. Keep the page open through transfer. Once queued, processing continues while the server runs. Reopen Watch to check progress. After a server restart retry interrupted jobs. Identical completed uploads with the same model use cached results.
- Click a word to pause and see its dictionary entry, an estimated sense and sentence translation where available. Edit the meaning before saving. Use the transcript time to jump, the bookmark to save a sentence and My Videos to return. Shadowing pauses for the configured duration. Listening hides subtitles until revealed. Immersion reveals them on pause. Click the transcript icon to hide the panel.
- Keyboard controls work outside text inputs and the embedded player's own focus. Space toggles playback, arrows move between sentences, R replays, T reveals or hides English, S saves the selected word, F toggles fullscreen and Escape closes the popup. Native player controls provide volume.
- Flashcard ratings schedule another review in one minute for Again or increasing day intervals for Hard, Good and Easy. Import Anki TSV as two tab-separated plain-text fields with HTML disabled. Export learning data from Settings before clearing browser storage. Restore only trusted backups.

## Storage and offline use

React, TypeScript and Vite serve a responsive interface with CSS variables. IndexedDB holds video references, transcripts, cached lookups, vocabulary, daily activity and settings per browser origin. SQLite on the server caches machine transcripts. No cross-device sync. Enable **Keep new local files offline** before adding a file to copy it into IndexedDB. Otherwise select the original file again after closing the page. Storage quotas and browser eviction apply. Remove a video in My Videos to remove its saved media. Clear caches in Settings to remove cached translations and server transcripts while retaining learning data. Backups exclude media, model weights and tokens.

After a successful online load install via the browser's Install option, or Safari Share → Add to Home Screen on iOS. The service worker caches the interface, fonts and lessons on localhost or HTTPS. Offline review, saved transcripts, retained media and previously cached translations work in that browser. New model requests require a reachable backend. YouTube requires internet.

## Translation and accuracy

The built-in glossary covers common words, the sample lessons and selected expressions. Rules disambiguate some constructions such as कल with past and future cues. Argos runs through CTranslate2 and SentencePiece. For other words the server compares sentence translations with and without the selection to estimate its contribution. Estimates can be wrong. Transliteration is approximate. For richer grammar and idiom explanations, optionally install Ollama on the server, pull a Hindi-capable model whose license suits your use, set OLLAMA_MODEL to its local name, restart and clear cached translations. Ollama receives the word and sentence locally. Failure falls back to Argos.

Whisper can miss names, switch scripts, mishear Hinglish or split speech at chunk boundaries. Small is recommended over tiny. Flags indicate low model confidence or estimated timing and can miss errors. Check generated text before studying. Word counts include repeats and are approximate. Sentence practice relies on browser playback timing, which can drift in background tabs. Device codec, fullscreen and speed support vary.

## Private online deployment

Build and install as above on a trusted host. Run one Uvicorn process behind an HTTPS reverse proxy at the domain root. Require authentication for the entire site, set a suitable upload size limit and timeouts, preserve the origin referrer and disable proxy request buffering for large uploads. Keep the app directory writable only by the service account. Persist models, speech.sqlite and the model cache. Run as an unprivileged account with patched FFmpeg and adequate disk limits. Never serve the source directory, .env or database as static files. Only dist is public. This app has no built-in accounts, quota controls or user isolation. Do not expose it directly to the public. Remote transcription sends media to that host and translation sends caption text. Use one private deployment per learner. A static-only host cannot run the API.

## Checks

Use a test server at http://localhost:8090 with no token or Ollama configured. Run from a second terminal. The backend test downloads the small model if needed.

```sh
npm test
npx playwright install chromium
npm run browser
.venv/bin/python tests/backend.py
```

Set CHROME to use an existing Chromium executable. Set URL to change the test server address. Tests cover URL parsing, timing, context, scheduling, browser workflow, offline reload and speech inference. Live YouTube playback and OAuth require separate manual verification in an unrestricted browser with an authorized account. Windows, physical mobile devices, other browser engines, long movies and optional Ollama integration have not been verified here.

## Media and dependencies

The three original listening scripts use synthesized Hindi speech from Google Translate TTS and stills from Unsplash ([Agra](https://images.unsplash.com/photo-1524492412937-b28074a5d7da), [Jaipur](https://images.unsplash.com/photo-1477587458883-47145ed94245), [hills](https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05)). The hills image is illustrative. Review the [Unsplash license](https://unsplash.com/license) and provider terms before redistributing media. Inter and Noto Sans Devanagari are bundled via Fontsource under the SIL Open Font License. Lucide supplies the icons. Third-party tools, models and data retain their own licenses.
