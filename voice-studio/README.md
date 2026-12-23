# Voice Studio

Clone a voice from one audio file. Runs on your own computer: no account, no fees, and recordings stay with you.

## Start it

- **Mac:** double-click `start.command`. If macOS blocks it, open Terminal, type `bash `, drag the file in and press Return.
- **Windows:** double-click `start.bat`.

The first start downloads about 5 GB and takes several minutes. After that it works offline.

## Use it

1. Drop in a recording (MP3, WAV, M4A or a video). 15 to 30 seconds of one person, no music, works best.
2. Name it and confirm you have permission.
3. Type your words and click **Generate speech**. Play it or download the MP3.

## Good to know

- English only.
- An Apple Silicon Mac or an NVIDIA graphics card on Linux is quickest. Other computers work, slowly. Intel Macs aren't supported.
- Every clip carries an inaudible watermark marking it as AI-made.
- Voices and clips are saved in `data/`. Delete that folder to remove everything.

Voice engine: [Chatterbox](https://github.com/resemble-ai/chatterbox) by Resemble AI (MIT license).
