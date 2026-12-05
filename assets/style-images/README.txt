DROP STYLE SAMPLE IMAGES HERE
=============================

One image per style per sample scene: 5 images per style.

FILE NAME FORMAT (exact):

    NN - Style Name - Sample.png

  NN          two-digit number: the row number in styles_template.csv (01, 02, ... 25)
  Style Name  the style's name exactly as written in the CSV
  Sample      one of: Knight, Cyberpunk, Rogue, Office, Jungle

  Spaces around the dashes matter. .png, .jpg, .jpeg or .webp are all fine.

EXAMPLE (style #04 called "16-Bit Hero"):

    04 - 16-Bit Hero - Knight.png
    04 - 16-Bit Hero - Cyberpunk.png
    04 - 16-Bit Hero - Rogue.png
    04 - 16-Bit Hero - Office.png
    04 - 16-Bit Hero - Jungle.png

Portrait images work best (the site's samples are 3:4).

You don't have to get the names perfect. When you hand over the images and
the filled-in CSV, Claude will match them up, rename anything that's off,
and switch the demo over to them (IW.CONFIG.userImages in js/images.js).
Until then the demo shows the site's official Knight thumbnails plus
labelled placeholders.
