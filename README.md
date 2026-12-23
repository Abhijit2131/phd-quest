# PhD Quest website

The PhD Quest app in any browser: Home, Research Brain, Thesis Studio, Journey, Mastery Academy and Progress. It works offline after the first visit.

This repository holds only the website code. Lessons, prompts, results and plans are **not** here: the website reads them from a private file that its owner chooses, or from `private.bin`, which is locked with AES-256-GCM. It opens only with the owner's private link together with their PIN. Neither is **ever** stored here. Data stays in the browser that uses it, in backup files, and, if connected, in a separate private repository. **Never commit a PhDQuest data file or private file here.**

Plain HTML and JavaScript with no build step. `app.js` handles addresses and events, `screens.js` and `academy.js` draw the screens, `store.js` saves and syncs, `rules.js` and `academy-rules.js` hold the planning and learning rules. Raise the cache name in `sw.js` when files are added or removed. Test locally with `python3 -m http.server`.

Icons: Material Icons by Google, Apache License 2.0.
