# Self-hosted font register

Document version: 0.1.0
Updated: 2026-11-27

All bundled font files are WOFF2 subsets served locally; no runtime Google Fonts request is used. Each family is identified as SIL Open Font License (OFL) by its Google Fonts metadata. The corresponding license text is retained in this directory.

| Family | Subsets and weights used | License source / upstream commit | Bundled files |
| --- | --- | --- | --- |
| Noto Serif Thai | Thai and Latin; variable 400–700 | [Google Fonts metadata](https://github.com/google/fonts/blob/main/ofl/notoserifthai/METADATA.pb), Noto fonts commit `f8f3f024703f9d939d02f4e2fe16f1d5a39ca963` | `noto-serif-thai-thai.woff2`, `noto-serif-thai-latin.woff2` |
| IBM Plex Sans Thai | Thai; 400, 500, 600 | [Google Fonts metadata](https://github.com/google/fonts/blob/main/ofl/ibmplexsansthai/METADATA.pb), IBM Plex commit `67b4babc1f9b57d6ad3e362cf5bbc1c4026b2d63` | `ibm-plex-sans-thai-400.woff2`, `ibm-plex-sans-thai-500.woff2`, `ibm-plex-sans-thai-600.woff2` |
| Cormorant Garamond | Latin; variable 400–700 | [Google Fonts metadata](https://github.com/google/fonts/blob/main/ofl/cormorantgaramond/METADATA.pb), Cormorant commit `6d210fd3550b7358ca62d6ba3e354ec1ec940813` | `cormorant-garamond-latin.woff2` |
| Inter | Latin; variable 400–700 | [Google Fonts metadata](https://github.com/google/fonts/blob/main/ofl/inter/METADATA.pb), Inter source commit `66647c0bbbe41a850d79d9c76fb13add3378940f` | `inter-latin.woff2` |

The WOFF2 bytes were downloaded from the Google Fonts CSS API/font CDN on 2026-11-27, then pinned here. SHA-256:

```text
d80df8ff5aecd299a61549f9e29ab1ed0b9b05f4ea71d50fe978e07d5240b235  cormorant-garamond-latin.woff2
2d66381c26d32bf2a95bfe559d1a5ed5475fcdac3fa128e45a33301010d42056  ibm-plex-sans-thai-400.woff2
7e01c133031aba4ca902d81930096f0224d83f808014c1232016b49e0a7ecff6  ibm-plex-sans-thai-500.woff2
ea935955dc3bccb684f8fb772dbd429250dd0d3dfee9483995a3ee3456471df8  ibm-plex-sans-thai-600.woff2
3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62  inter-latin.woff2
2d9bafd2b21e96ef27c165012ed36a050dd7f32738fcb32066c5ed528e32fe14  noto-serif-thai-latin.woff2
9f3427e0d6a6ed4d5d1aa4cec9d0633771f46648bcfd39f9f0f4889a446141bb  noto-serif-thai-thai.woff2
```

When editing or replacing font files, verify the license and hashes, then qualify actual loading in Chromium. System serif and sans-serif stacks remain available as offline fallbacks.
