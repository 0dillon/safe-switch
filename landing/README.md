# SafeSwitch landing page

A standalone static page, separate from the web app. No build step and no dependencies.

```bash
node landing/serve.js
```

Open http://localhost:4173. Any static host can serve this folder.

The "Sign in" and "Create your vault" buttons go to `APP_URL` at the top of `main.js` (default `http://localhost:3000`). Change it when you deploy.

The contract addresses in `index.html` are written in by hand, so update them if the contracts are redeployed.

## Third-party resources

- Fonts: Newsreader and Geist from Google Fonts.
- Grass video and images: hosted AI-generated media from `d8j0ntlcm91z4.cloudfront.net` and `images.higgs.ai`.
- Browser APIs: WebGL (grass), Web Crypto (hash demo).
- No templates or libraries.
