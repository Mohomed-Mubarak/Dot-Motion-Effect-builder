# DotMotion Studio

## Production hosting

Run `npm ci` and `npm run build`, then serve the contents of `dist/` from the root of an HTTPS origin. Use `npm run preview` to check the production output locally.

The default build targets the private DotMotion Studio deployment. It generates a canonical URL, social preview metadata, WebApplication structured data, a single-page sitemap and a robots.txt that disallows crawling. Hosting access controls provide privacy.

For a publicly accessible release, set `SITE_ORIGIN` to the production HTTPS origin and `SITE_INDEXABLE=true` in the build environment, then rebuild. The public build enables indexing and advertises `/sitemap.xml` in `/robots.txt`. These values configure the generated files only. Manage the site's actual audience separately in your host.

A local-first React app that turns an uploaded image into a responsive, animated 3D dot field and exports it as a self-contained React component.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To create a production build, run `npm run build`.

## Use the studio

1. Drop a PNG, JPG/JPEG, or WebP image into the source panel, or choose it with **Browse files**.
2. Adjust original colors, density, dot size, motion strength, and stage color. Choose Smoke, Hologram, Warp, Aurora, Flow, Ripple, Vortex, Pulse, or Orbit and adjust Motion speed; move the pointer over the preview to influence the field.
3. Use **View code** to inspect the generated component, **Copy component** to copy it, or download `DotMotionImage.jsx`.

The exported file embeds a resized WebP data URL, the image sampling logic, and the current settings. Import its default export into a React project:

```jsx
import DotMotionImage from './DotMotionImage.jsx';

export default function App() {
  return <DotMotionImage width="100%" height={480} />;
}
```

## Local processing and limits

Images are decoded, normalized, and sampled entirely in the browser. The app does not upload images or send analytics. Sampling is capped at a maximum image dimension of 480 pixels; the density slider sets the approximate samples along the shorter side. Transparent pixels are skipped, and partial alpha is retained. The exported component includes the image data, so its source size grows with the image.
