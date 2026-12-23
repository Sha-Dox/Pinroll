# Pinroll

A bookmarklet that plays any webpage like a music box. A steel comb sweeps down the page, and every link, heading, image and button it passes plucks a note.

![Pinroll playing its own page](screenshot.png)

**Try it:** https://sha-dox.github.io/Pinroll/

## Install

Drag the button on the page above to your bookmarks bar. Or make a new bookmark and paste the contents of [bookmarklet.txt](bookmarklet.txt) as its URL.

## How it plays

- Left to right on the page is low to high in pitch.
- Links are bright tines, text is soft tines, headings are bass, images are chords, buttons are knocks.
- The site's address picks the key and scale, so each site has its own sound.

## Controls

| Input | Action |
| --- | --- |
| Scroll | Crank by hand, forwards or backwards |
| Space | Play or pause |
| Left / Right | Slower / faster |
| Esc, or the bookmark again | Close |

It makes no network requests and stores nothing. Some sites with strict security policies may block bookmarklets, and browser pages such as `chrome://` always do.

## Build

`node build.mjs` minifies `pinroll.js` into `bookmarklet.txt` and `index.html`.

