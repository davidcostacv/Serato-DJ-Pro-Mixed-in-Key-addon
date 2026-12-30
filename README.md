# Serato DJ Pro Mixed in Key addon

A strip that floats over Serato DJ Pro and lists the songs that mix in key with the one playing.
![Key Mixer over Serato DJ Pro](docs/screenshots/glass-serato.jpg)

It only reads Serato's library, history and log. It never writes to them.

- `npm install`: first time only. Needs Windows, Node.js and Serato DJ Pro 4
- `npm start`: run it
- `npm run check`: types, lint and tests
- `npm run build`: makes `dist/Key Mixer-win32-x64/Key Mixer.exe`

Deck detection reads Serato's log first (about one second) and its history second.
Errors and detections go to `%APPDATA%/Key Mixer/key-mixer.log`.

The program is called Key Mixer. It is not made by or connected to Serato or Mixed In Key.
