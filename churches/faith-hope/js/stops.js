/* Faith & Hope demo v3: the camera script. Stops 1-5 are the painted keyframes, stops 6-12 are real stock photos,
   all prepared at 2752 x 1536. All points are fractions of the full picture: [x, y].
   kb:     Ken Burns camera at the start and end of the stop: [x, y, zoom], zoom 1 = cover.
   out:    focal point the camera flies into on the way to the next stop.
   inn:    point of this picture that grows out of the previous stop's focal point.
   cropX:  left edge (px) of the 1400 x 1536 phone crop (must match build_img_v3.sh).
   kbM / innM / outM: phone overrides.
   fx:     [star dust, warm motes, light rays], 0..1 (paintings only). rays: [x, y] of the ray source.
   vig:    vignette strength.
   flyOut: how far the camera flies into `out` (zoom factor), flash: white flash on the way out (0..1).
   anchor: the giant word is placed in the picture (moves with the camera): centre [x, y] of the word box,
           h = font size as a fraction of picture height; gap = put the gap between the words on x. *M = phone.
   cut:    mask region (px) of the picture that stands in front of the giant word; the alpha mask is js/data/mask_NN.js and
           cuts holes in the word, so the picture itself shows through (no second image that could drift). */
window.STOPS = {
  W: 2752, H: 1536, CROPW: 1400,
  list: [
    { kf: '01', kb: [[0.50, 0.52, 1.00], [0.57, 0.46, 1.08]], out: [0.672, 0.345], inn: [0.5, 0.5],
      cropX: 1050, fx: [1, 0, 0], vig: 0.42 },
    { kf: '02', kb: [[0.52, 0.45, 1.02], [0.57, 0.53, 1.09]], inn: [0.598, 0.10], out: [0.597, 0.735],
      cropX: 940, fx: [0.8, 0.2, 0], vig: 0.42 },
    { kf: '03', kb: [[0.53, 0.46, 1.00], [0.58, 0.46, 1.06]], inn: [0.62, 0.30], out: [0.640, 0.455],
      cropX: 1000, kbM: [[0.64, 0.50, 1.00], [0.64, 0.48, 1.05]], fx: [0, 0, 0], vig: 0,
      anchor: { x: 0.6403, y: 0.512, h: 0.145, gap: true, xM: 0.6403, yM: 0.465, hM: 0.112 },
      cut: { src: '03', x: 1250, y: 600, w: 1100, h: 500 } },
    { kf: '04', kb: [[0.53, 0.48, 1.00], [0.45, 0.52, 1.07]], inn: [0.45, 0.55], out: [0.285, 0.555],
      cropX: 300, fx: [0, 0.8, 1], rays: [0.278, 0.55], vig: 0.42 },
    { kf: '05', kb: [[0.50, 0.55, 1.00], [0.50, 0.42, 1.08]], inn: [0.5, 0.62], out: [0.50, 0.29],
      cropX: 676, fx: [0, 0.9, 0], vig: 0.42, flyOut: 16, flash: 1, transX: 1.6 },
    // from here on: real photographs
    { kf: '06', kb: [[0.50, 0.50, 1.00], [0.54, 0.47, 1.08]], inn: [0.555, 0.47], out: [0.51, 0.65],
      cropX: 840, fx: [0, 0, 0], vig: 0.25 },
    { kf: '07', kb: [[0.50, 0.50, 1.00], [0.50, 0.46, 1.06]], inn: [0.5, 0.4], out: [0.82, 0.3],
      cropX: 700, fx: [0, 0, 0], vig: 0.1 },
    { kf: '08', kb: [[0.50, 0.52, 1.00], [0.55, 0.50, 1.07]], inn: [0.3, 0.45], out: [0.28, 0.45],
      cropX: 900, fx: [0, 0, 0], vig: 0.25 },
    { kf: '09', kb: [[0.50, 0.50, 1.00], [0.52, 0.47, 1.06]], inn: [0.49, 0.3], out: [0.62, 0.08],
      cropX: 760, fx: [0, 0, 0], vig: 0.3 },
    { kf: '10', kb: [[0.50, 0.50, 1.02], [0.48, 0.50, 1.07]], inn: [0.62, 0.3], out: [0.96, 0.3],
      cropX: 820, fx: [0, 0, 0], vig: 0.1 },
    { kf: '11', kb: [[0.50, 0.50, 1.00], [0.48, 0.48, 1.06]], inn: [0.5, 0.3], out: [0.48, 0.6],
      cropX: 520, fx: [0, 0, 0], vig: 0.1 },
    { kf: '12', kb: [[0.50, 0.50, 1.00], [0.50, 0.47, 1.07]], inn: [0.5, 0.55],
      cropX: 700, fx: [0, 0, 0], vig: 0.3 }
  ]
};
