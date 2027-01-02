# Ameerah Perfumes: scroll-driven 3D storefront

A static site with no build step. Serve the folder and open it:

    python3 -m http.server 8080

- `js/data.js`: perfumes, notes, prices, Shopify variant ids, trio price
- `js/scene.js`: the 3D bottles, ingredients and scroll choreography (three.js, vendored)
- `js/app.js`: carousel, bag, trio builder, Shopify cart link
- `tools/render-bottles.mjs`: re-renders the shop pictures in `assets/` after a colour, name or note changes
- `tools/studio.py`: path-traces the glass bottles into `assets/render/` (Blender/Cycles). Only needed when a bottle shape changes; juice colours are set in `js/data.js`
- `tools/photos.py`: cuts the ingredient photos into `assets/raw/` and prepares the section backgrounds in `assets/bg/`
