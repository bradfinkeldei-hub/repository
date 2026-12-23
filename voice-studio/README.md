# Voice Studio

Clone a voice from one audio file. Runs on your own computer: no account, no fees, and recordings stay with you.

## Start it

- **Mac (M1 or newer):** unzip `Voice-Studio-Mac.zip`, drag **Voice Studio** to Applications and open it. macOS blocks it the first time: go to System Settings > Privacy & Security, scroll down and click **Open Anyway**.
- **Windows:** double-click `start.bat`.
- **Linux:** run `./start.command`.

The first start downloads about 5 GB and takes several minutes. After that it works offline.

## Use it

1. Drop in a recording (MP3, WAV, M4A or a video). 15 to 30 seconds of one person, no music, works best.
2. Name it and confirm you have permission.
3. Type your words and click **Generate speech**. Play it or download the MP3.

## Good to know

- English only.
- An Apple Silicon Mac or an NVIDIA graphics card on Linux is quickest. Other computers work, slowly. Intel Macs aren't supported.
- Every clip carries an inaudible watermark marking it as AI-made.
- On a Mac, everything is saved in `~/Library/Application Support/Voice Studio`. Delete that folder and the app to uninstall. Elsewhere, voices and clips are in `data/`.
- `mac/build.sh` rebuilds the Mac zip.

Voice engine: [Chatterbox](https://github.com/resemble-ai/chatterbox) by Resemble AI (MIT license).
