# Home page

The chosen "Color" look, as Gauges by Gils Customs. `index.html` is the page and `main.js` its movement. The gauges are drawn live
by the code in `../../app/src/gauge`, so run `npm install` and `npm run build` here after that code changes. The results, `page.js` and `faces-page.js`, are kept in
the repo. To see the page, run `python3 -m http.server` in this folder.

`custom-face.js` is the face in the editor section. After changing it, `editor-shots.mjs` takes the editor pictures again from the real app.
`logo-face.jpg` is the Gils Customs logo from the owner's own website.

`faces.html` and `faces.js` are the gallery page. It lists every face in the app's gallery, so a build picks up new ones. Both pages share
`common.css` and the live gauge in `gauge.js`.


`how.html` and `how.js` are the How it works page. `how-shots.mjs` takes its phone pictures from the app's demo.


`waitlist.html` and `waitlist.js` are the waitlist. It is **not connected**: `ENDPOINT` in `waitlist.js` is empty, so the page says that nothing
was sent. Set it to an address that saves sign-ups, then build. The comment there says what is sent.

`nav.js` keeps the bar at the top in view on every page and colors it like the section under it. It needs no build.

Animated faces, custom readings, oil and intake temperature and fuel level need gauge programs that had not run on a real gauge when this was
written. The pages say so in `faces.js` and `index.html`. Change that once they have.
