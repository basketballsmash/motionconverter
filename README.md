# MotionBridge

Standalone Electron app for retargeting BVH, FBX, and VRMA humanoid motion onto PMX, PMD, or VRM target models and exporting VMD. Files are processed locally.

## Run

Install Node.js 20 or newer, then:

```sh
npm install
npm start
```

Run `npm run build` to create the production web bundle. `npm run dev` starts the browser version.

## Publish on GitHub Pages

The app has no backend and can be hosted as a static site. The included GitHub Actions workflow builds and deploys `dist` when you push to `main` or `master`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. The Vite base path is derived from the repository name for project sites. For a custom domain or a `username.github.io` site, define the repository variable `PAGES_BASE_PATH` as `/`.

The browser app reads motion and model files locally in your browser; hosting the page does not upload them to a conversion server.

## Conversion

1. Choose a BVH, animated FBX, or VRMA motion.
2. Choose a PMX/PMD MMD model or humanoid VRM as the target rig.
3. Set the motion scale and VMD model name, then export.

The converter maps common humanoid names, retargets onto the target skeleton rest pose, and scales root translation using source and target skeleton heights. VRMA input requires a VRM target. The VMD contains bone motion; morph, camera, lighting, and physics tracks are not exported. Nonstandard source bone names may need additional mappings. MMD model textures are not needed for conversion.

## Attribution and license

The VMD binary writer in `src/vmd.js` and humanoid rig mapping in `src/retarget.js` are adapted from **SystemAnimatorOnline** by **Butz Yung / Anime Theme**. The original project documents the converter and adaptation license in its [README](https://github.com/ButzYung/SystemAnimatorOnline/blob/master/readme.md#copyrightlicensecredits). Changes include a standalone interface, PMX/PMD/VRM target rigs, VRMA input, user-controlled model naming, and returning VMD bytes for local download.

MotionBridge source is licensed under **CC BY-NC-SA 4.0**. Use is noncommercial; adaptations require attribution, a notice of changes, and the same license. See [LICENSE](LICENSE) and the [license text](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode). Third-party libraries retain their own licenses; the upstream license excludes third-party assets.

