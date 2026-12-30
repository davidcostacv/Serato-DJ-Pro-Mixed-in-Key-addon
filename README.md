# Serato DJ Pro Mixed in Key addon

[![Donate with PayPal](https://img.shields.io/badge/Donate-PayPal-0070ba?logo=paypal&logoColor=white)](https://paypal.me/costa69420)

**Key Mixer helps you mix in key.** It is a small window that sits on top of Serato DJ Pro and tells you which of your own songs sound good after the one on your deck.

![Key Mixer over Serato DJ Pro](docs/screenshots/glass-serato.jpg)

## What it does

- **Knows what you loaded.** Load a song in Serato and its key and BPM show up by themselves.
- **Finds what mixes with it.** It goes through your library and lists the songs whose key and tempo fit.
- **Lets you steer the energy.** Stay in the same key, calm things down, lift them up or change the mood.
- **Loads the next song.** Press 1 or 2 to load it on that deck, or click its name to select it in Serato and load it from your controller.
- **Looks after your mix.** It asks before replacing a song that is already on a deck.

## Why key matters

Every song has a musical key. Two songs in keys that fit sound smooth together. Two that don't can clash, even when the beats line up.

DJs write keys as a number from 1 to 12 and a letter, such as `8A`. The numbers go around like a clock. You can mix a song with:

- the same key: `8A` with `8A`
- one number up or down: `8A` with `7A` or `9A`
- the same number with the other letter: `8A` with `8B`

Key Mixer finds those songs for you.

## What you need

- Windows 11. Other versions have not been tested.
- Serato DJ Pro 4. It was made and tested with 4.0.10.
- Songs that Serato has analyzed, so they have a **key** and a **BPM**. Songs without them do not show up.
- Serato's normal keyboard shortcuts. Key Mixer uses them to find and load songs.

A DJ controller is optional.

## Install

1. **[Download Key Mixer](https://github.com/davidcostacv/Serato-DJ-Pro-Mixed-in-Key-addon/releases/latest)**: under **Assets**, press the file that ends in `windows.zip`.
2. Right-click the ZIP and choose **Extract All**.
3. Open the `Key Mixer` folder and double-click `Key Mixer.exe`. Keep all the files together: the program needs them.

Windows may say it does not know who made this program, because it is not signed. If you trust it, press **More info**, then **Run anyway**. You can also build it yourself from the code, as shown below.

To have it at hand, right-click `Key Mixer.exe` and make a shortcut.

## Your first mix

1. **Open Serato and Key Mixer**, in any order. The strip shows up at the bottom right of Serato.
2. **Load a song** on a deck, the way you always do. In about a second it appears at the top of the strip with its BPM and key.
3. **Pick how you want to move.** Each box shows a key and how many of your songs fit:

   | Box | What it does |
   |---|---|
   | All keys | Every key below that mixes as it is, closest BPM first. Each song shows its key |
   | Same key | The safest mix |
   | Calmer | One number down, a little less energy |
   | Lifts | One number up, a little more energy |
   | Brighter or Darker | Same number, other letter: changes the mood |
   | Energy jump | Two numbers up, a bigger change |
   | Shift key | Songs that fit if you move their key by one semitone. You need a key shift tool, such as Serato's Pitch 'n Time |

   ![All keys, showing only one genre](docs/screenshots/all-keys.png)

4. **Choose a song** from the list. The closest tempo comes first. The percentage is how much its tempo has to change.
5. **Load it.** You can do it two ways:
   - Press **1** or **2** next to the song to load it on that deck.
   - Click the song's name. Serato selects it, and you load it with your controller.

If the deck already has a song, Key Mixer asks before replacing it. Press the button again to confirm.

![The question before replacing a song](docs/screenshots/glass-replace-preview.png)

## The other buttons

- **±2%, ±4%, ±8%, Any BPM**: how far the tempo can be from your song. If songs are left out, the end of the list says how many.
- **½ 2×**: also shows songs at half or double the tempo, such as 70 with 140.
- **All, Reggaeton, Genres**: show every genre, only the genre of the song on your deck, or one you pick. The genres are your Serato crates. If you have no crates, they come from the genre tag in each song.
- **The deck rows at the top**: click one to match songs to that deck.
- **The magnifier**: pick a song by hand to see what mixes with it.
- **Mix in key**, at the bottom right: hides the strip or brings it back.

To close the program, right-click its icon next to the Windows clock and choose **Quit Key Mixer**.

## If something goes wrong

- **The strip is not there.** It hides when Serato is minimized or covered. Bring Serato to the front, then press **Mix in key**.
- **A song is missing.** Try **All** and **Any BPM** first. Then check that it has a key and a BPM in Serato, and that its drive is connected.
- **"Serato did not load it."** Serato may be locking a deck that is playing. Stop the deck, or check that setting in Serato.
- **It matches the wrong deck.** It follows the last song you loaded, because Serato does not say which deck is playing. Click the deck you want at the top of the strip.
- **Anything else.** Look at `%APPDATA%\Key Mixer\key-mixer.log`.

## Is it safe for my library?

Key Mixer only reads Serato's files and never writes to them. To find and load songs it presses Serato's own shortcuts, and only while Serato is in front. It uses your clipboard for a moment to search, then puts back what you had copied.

## Support the project

Key Mixer is free. If it helps your mixes, you can [donate with PayPal](https://paypal.me/costa69420).

## For developers

You need [Node.js](https://nodejs.org) 24 or newer. Download the code, open a terminal in its folder and run:

- `npm install`: first time only. A few lines that say `warn` are normal
- `npm run build`: makes `dist\Key Mixer-win32-x64\Key Mixer.exe`
- `npm start`: runs it without building
- `npm run check`: types, lint and tests

Not made by or connected to Serato or Mixed In Key.
