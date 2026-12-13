// Original portfolio illustrations. Local drawing coordinates are centered on the plate.
window.projectDrawing = (() => {
  const ink = "var(--drawing-ink, #e0f4ff)",
    blue = "var(--drawing-blue, #64c5ff)",
    faint = "var(--drawing-guide, #32719c)",
    paper = "var(--drawing-paper, #092644)",
    fill = "var(--drawing-fill, #123f66)";
  const repeat = (n, draw) =>
    Array.from({ length: n }, (_, i) => draw(i)).join("");
  const group = (transform, body) =>
    '<g transform="' + transform + '">' + body + "</g>";
  const at = (x, y, body) => group("translate(" + x + " " + y + ")", body);
  const rotate = (a, body) => group("rotate(" + a + ")", body);
  const scale = (n, body) => group("scale(" + n + ")", body);
  const path = (d, color = ink, bg = "none", w = 1.6) =>
    '<path stroke="' +
    color +
    '" stroke-width="' +
    w +
    '" fill="' +
    bg +
    '" d="' +
    d +
    '"/>';
  const box = (x, y, w, h, r = 2, color = ink, bg = paper) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" stroke="' +
    color +
    '" fill="' +
    bg +
    '"/>';
  const ring = (x, y, r, color = ink, bg = "none") =>
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" stroke="' +
    color +
    '" fill="' +
    bg +
    '"/>';
  const text = (x, y, s, size = 10, c = blue) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="middle" font-size="' +
    size +
    '" letter-spacing="1" stroke="none" fill="' +
    c +
    '">' +
    s +
    "</text>";
  const guide = (d) =>
    '<path d="' +
    d +
    '" stroke="' +
    faint +
    '" stroke-width="1" stroke-dasharray="6 4"/>';
  const axis = guide("M-156 0H156 M0-87V87");
  const screws = (x, y) =>
    [-x, x].map((i) => ring(i, -y, 3, blue) + ring(i, y, 3, blue)).join("");
  const ticks = (r, n) =>
    repeat(n, (i) =>
      rotate(
        (i * 360) / n,
        path("M0 -" + r + "v" + (i % 5 ? 4 : 8), blue, "none", 1),
      ),
    );
  const rows = (x, y, n, w) =>
    repeat(n, (i) => at(x, y + i * 9, path("M0 0h" + (w - (i % 3) * 7), blue)));
  const pins = (x, y, n) => repeat(n, (i) => ring(x + 9 * i, y, 2.1, blue));
  const wire = (d) => path(d, blue, "none", 1.25);
  const chip =
    box(-20, -20, 40, 40, 2, ink, fill) +
    ring(-12, -12, 2, blue) +
    repeat(4, (j) =>
      rotate(
        j * 90,
        repeat(7, (i) => at(i * 5 - 15, 20, wire("M0 0v7"))),
      ),
    );
  const board =
    box(-100, -57, 200, 114, 7) +
    screws(91, 48) +
    pins(-76, -45, 18) +
    pins(-76, 45, 18);
  const lock =
    path("M-15 -5v-11a15 15 0 0 1 30 0v11") +
    box(-23, -6, 46, 34, 5, blue, fill) +
    ring(0, 7, 4) +
    path("M0 11v7");
  const browser =
    box(-114, -66, 228, 132, 6) +
    wire("M-114 -46H114") +
    repeat(3, (i) => ring(-102 + 9 * i, -56, 1.8, blue, blue));
  const panel = box(-126, -66, 252, 132, 5) + screws(118, 58);
  const dial =
    ring(0, 0, 39) +
    ticks(34, 30) +
    ring(0, 0, 4, blue) +
    path("M3 -3L22 -18", ink, "none", 3);
  const lens =
    ring(0, 0, 29, ink, paper) +
    ring(0, 0, 23, blue) +
    ring(0, 0, 15) +
    ring(-6, -6, 3, blue, blue);
  const wave = (smooth) =>
    path(
      "M" +
        Array.from({ length: 221 }, (_, i) =>
          [
            i - 110,
            (
              Math.sin(i * 0.11) * 24 +
              Math.cos(i * 0.26) * 6 +
              (smooth ? 0 : Math.cos(i * 2.6) * 8 + Math.sin(i * 1.1) * 5)
            ).toFixed(1),
          ].join(" "),
        ).join(" L"),
      smooth ? ink : blue,
      "none",
      smooth ? 2 : 1,
    );
  const rotor =
    ring(0, 0, 39, faint) +
    rotate(
      35,
      path(
        "M-4 -2Q-37 -16 -37 -3Q-36 4 -4 2 M4 2Q37 16 37 3Q36 -4 4 -2",
        ink,
        fill,
      ),
    ) +
    ring(0, 0, 6, blue, paper) +
    ring(0, 0, 2);
  const plane =
    path(
      "M0 -73Q8 -71 10 -26L131 6L132 24L9 9L5 53L42 67V75L0 71L-42 75V67L-5 53L-9 9L-132 24L-131 6L-10 -26Q-8 -71 0 -73Z",
      ink,
      fill,
    ) +
    wire(
      "M-10 -26V9M10 -26V9M-132 16L-10 4M132 16L10 4M0 49V72M-6 -20Q0 -33 6 -20L5 -5H-5Z",
    );
  const badge = ring(0, 0, 74, blue) + ring(0, 0, 68) + ticks(65, 60);
  const model =
    path(
      "M-13 -29Q-12 -58 0 -75Q12 -58 13 -29V45L29 66V73L10 65H-10L-29 73V66L-13 45Z",
      ink,
      fill,
    ) +
    wire("M-13 -29H13M-13 45V63M13 45V63M-13 29H13M-13 35H13") +
    ring(0, -9, 7);
  const paperSheet = path(
    "M-57 -72H31L57 -46V72H-57ZM31 -72V-46H57",
    ink,
    paper,
  );
  const watch =
    path("M-39 -42L-33 -83H33L39 -42M-39 42L-33 83H33L39 42", blue, fill) +
    box(-58, -56, 116, 112, 27) +
    box(-51, -49, 102, 98, 22, blue) +
    box(59, -18, 4, 23);
  const wheels = repeat(4, (i) =>
    at(
      i % 2 ? 75 : -75,
      i < 2 ? -48 : 48,
      box(-18, -26, 36, 52, 6, ink, fill) +
        repeat(6, (j) => at(0, -19 + j * 8, wire("M-16 0l7 3M16 0l-7 3"))),
    ),
  );
  const truck =
    path("M-66 -44H66M-66 44H66", blue, "none", 9) +
    wheels +
    box(-46, -70, 92, 140, 12) +
    box(-37, -55, 74, 110, 5, blue, fill) +
    screws(40, 61);
  const photo =
    box(-44, -54, 88, 108) +
    box(-36, -46, 72, 77, 0, blue, fill) +
    path("M-36 21L-13 -9L8 10L16 2L36 23M-22 42H22") +
    ring(15, -26, 7);
  const heart = path(
    "M0 24L-24 0C-47 -25 -12 -41 0 -19C12 -41 47 -25 24 0Z",
    ink,
    fill,
  );
  const candle =
    box(-6, -18, 12, 38, 2) +
    wire("M-6 -7L6 -14M-6 4L6 -3M-6 15L6 8") +
    path("M0 -24Q-14 -27 0 -44Q14 -27 0 -24Z", blue, fill);
  const cake =
    box(-67, 7, 134, 50, 5) +
    path(
      "M-67 16Q-56 40 -45 16Q-34 40 -23 16Q-12 40 0 16Q12 40 23 16Q34 40 45 16Q56 40 67 16M-67 43H67",
      blue,
    ) +
    path("M-80 58H80L71 65H-71Z");
  const burst = repeat(8, (i) => rotate(i * 45, path("M0 -8V-18", blue)));
  const sheets = {
    signal:
      panel +
      wire("M-110 -38H110M-110 46H110") +
      text(-80, -46, "CH 01") +
      at(0, 4, wave(false) + wave(true)) +
      repeat(11, (i) => at(-110 + 22 * i, 46, wire("M0 0v5"))),
    journal:
      at(-18, 0, rotate(-9, box(-65, -70, 130, 140, 4, blue, fill))) +
      box(-58, -72, 131, 144, 5) +
      wire("M-42 -71V71") +
      repeat(8, (i) => at(-62, -55 + i * 16, path("M-5 0H10"))) +
      at(15, -6, scale(0.57, rotate(31, model))) +
      text(14, 56, "FLIGHT LOG") +
      at(
        105,
        0,
        rotate(
          12,
          path("M-5 -64H5V45L0 60L-5 45ZM-5 -51H5M-5 44H5", blue, fill),
        ),
      ),
    paper:
      at(-15, 4, rotate(-7, paperSheet)) +
      paperSheet +
      rows(-41, -53, 2, 64) +
      rows(-41, -22, 8, 36) +
      rows(7, 22, 3, 34) +
      at(22, -5, scale(0.33, rotate(32, model))) +
      text(0, 63, "AIAA"),
    research:
      axis +
      plane +
      guide("M-132 28V55M132 28V55") +
      wire("M-130 46H-48M130 46H48M-128 42l-5 4 5 4M128 42l5 4 -5 4"),
    network:
      box(-48, -30, 96, 60, 5) +
      repeat(5, (i) => box(-38 + i * 16, 4, 12, 14, 1, blue, fill)) +
      text(0, -8, "NETWORK") +
      wire("M-48 0H-83V-42H-99M-83 0V42H-99M48 0H83V-42H99M83 0V42H99") +
      repeat(4, (i) =>
        at(
          i % 2 ? 121 : -121,
          i < 2 ? -42 : 42,
          box(-22, -16, 44, 32, 3) + wire("M-15 -8H15M-15 0H6M-15 8H-3"),
        ),
      ),
    fc3:
      board +
      at(-31, 0, rotate(45, chip)) +
      box(24, -31, 53, 62, 3, blue, fill) +
      box(33, -22, 35, 44) +
      wire(
        "M-99 -14H-68L-52 -30H-42M-98 17H-68L-50 35H-13M-5 18H12L24 6M-5 -18H12L24 -6",
      ) +
      box(-110, -11, 24, 22),
    telemetry:
      panel +
      at(
        -57,
        0,
        ring(0, 0, 48) +
          ticks(43, 36) +
          rotate(16, wire("M-47 0H47M-15 -10H15M-15 10H15M-8 20H8")) +
          path("M-30 0H-12L0 7L12 0H30"),
      ) +
      rows(11, -40, 4, 90) +
      box(10, 3, 96, 39, 1, blue) +
      path("M14 30L29 23L40 35L54 13L65 22L80 8L101 16"),
    ugv2:
      axis +
      truck +
      at(0, -28, scale(0.58, chip)) +
      box(-26, 6, 52, 36) +
      pins(-18, 15, 5) +
      pins(-18, 33, 5) +
      wire("M-46 -20H-107L-128 -41M46 19H106L128 41") +
      ring(-128, -41, 3) +
      ring(128, 41, 3),
    blynk:
      browser +
      at(-54, 10, lock) +
      box(-3, -19, 93, 23, 11, blue, fill) +
      ring(76, -7, 7) +
      box(-3, 16, 93, 23, 11, blue) +
      ring(10, 28, 7),
    fitbit:
      axis +
      watch +
      at(0, -8, scale(0.72, lock)) +
      box(-27, 24, 54, 11, 5, blue),
    quad:
      axis +
      repeat(4, (i) => {
        const x = i % 2 ? 75 : -75,
          y = i < 2 ? -45 : 45;
        return (
          path("M0 0L" + x + " " + y, ink, "none", 13) +
          path("M0 0L" + x + " " + y, fill, "none", 10) +
          at(x, y, rotate(i % 3 ? 0 : 90, rotor))
        );
      }) +
      box(-25, -42, 50, 84, 9) +
      box(-18, -26, 36, 55, 4, blue, fill) +
      screws(17, 34) +
      ring(0, -11, 9) +
      wire("M-17 12H17M-17 18H17"),
    ugv1:
      truck +
      box(-31, -16, 62, 60, 3) +
      at(0, 14, scale(0.7, chip)) +
      ring(0, -36, 12) +
      wire("M0 -48V-80M-7 -80H7M-121 -40V40M121 -40V40"),
    gauges:
      panel +
      at(-54, -6, dial) +
      at(54, -6, rotate(-72, dial)) +
      text(-54, 50, "CH A") +
      text(54, 50, "CH B"),
    menu:
      browser +
      repeat(3, (i) =>
        at(
          -85,
          -20 + i * 30,
          ring(0, 0, 8, blue) +
            path("M-4 0l3 3 7 -8") +
            wire("M21 0H105") +
            box(127, -6, 46 - i * 11, 12, 2, blue, fill),
        ),
      ),
    windmill:
      axis +
      path("M-4 0L-9 81H9L4 0M-30 81H30") +
      at(
        0,
        -7,
        ring(0, 0, 70, faint) +
          repeat(4, (i) =>
            rotate(
              35 + i * 90,
              path("M-4 -7L-13 -65L6 -70L11 -38L4 -7Z", ink, fill) +
                wire("M0 -8V-68"),
            ),
          ) +
          ring(0, 0, 11, blue, paper) +
          ring(0, 0, 4),
      ),
    clock:
      watch +
      ring(0, 0, 40, faint) +
      path("M0 -40A40 40 0 1 1 -39 9", blue, "none", 4) +
      text(0, 6, "10:28", 20, ink) +
      text(0, 23, "38"),
    sir:
      path("M-118 -66V60H120") +
      guide("M-118 -30H120M-118 15H120") +
      path("M-116 -54C0 -54 -70 50 115 50") +
      wire("M-116 52C-27 52 -42 -36 115 -36") +
      path("M-116 55C-70 55 -68 -12 -33 -12S-13 53 115 54", blue) +
      text(-104, -64, "S") +
      text(-33, -22, "I") +
      text(108, -46, "R"),
    brake:
      axis +
      ring(0, 0, 75, faint) +
      ring(0, 0, 54, ink, fill) +
      ring(0, 0, 43, blue, paper) +
      repeat(4, (i) =>
        rotate(45 + 90 * i, box(-14, -72, 28, 17, 1, blue, fill)),
      ) +
      ring(0, 0, 31, faint),
    camera:
      at(
        0,
        -22,
        box(-64, -43, 128, 86, 8) +
          screws(55, 34) +
          lens +
          ring(39, -18, 4, blue) +
          box(-24, -52, 48, 9),
      ) + path("M-14 21V34H14V21M-8 34L-58 78M0 34V79M8 34L58 78M10 27L64 45"),
    door:
      box(-56, -73, 112, 146, 8) +
      screws(45, 62) +
      at(
        0,
        -14,
        ring(0, 0, 38, blue, fill) +
          ring(0, 0, 29) +
          rotate(-28, box(-8, -23, 16, 46, 5)),
      ) +
      box(-26, 40, 52, 12, 6, blue) +
      ring(-18, 46, 3) +
      path("M56 10H84V30H56"),
    iot:
      board +
      box(-70, -30, 100, 60, 2, blue) +
      at(-16, 0, scale(0.75, chip)) +
      path("M-62 21V-21H-55V15H-48V-21H-41V15") +
      repeat(
        3,
        (i) =>
          ring(60, -24 + 24 * i, 8, blue, fill) +
          wire("M30 " + (-24 + 24 * i) + "h22"),
      ),
    gyro:
      axis +
      rotate(44, model) +
      path("M-75 -12C-103 49 68 56 89 5M76 9L89 5L91 17", blue) +
      guide("M89 5C103 -45 -68 -58 -75 -12"),
    uav:
      axis +
      path("M0 -62L146 15V51L29 22L0 34L-29 22L-146 51V15Z", ink, fill) +
      wire("M-146 34L-30 9V22M146 34L30 9V22M-13 -54V15H13V-54M0 34V47") +
      box(-46, 45, 92, 6, 3) +
      ring(0, 48, 5),
    fc2:
      board +
      box(-71, -28, 65, 56, 4, blue, fill) +
      at(-38, 0, scale(0.65, chip)) +
      ring(48, -5, 22) +
      ring(48, -5, 12, blue) +
      wire("M-6 -16H13L24 -5M-6 16H14L31 33H64") +
      pins(24, 31, 6),
    fc1:
      at(
        -31,
        0,
        rotate(
          -6,
          scale(
            0.86,
            board +
              chip +
              box(-82, -21, 42, 42) +
              box(34, -26, 44, 52, 3, blue) +
              pins(39, -18, 4) +
              pins(39, 18, 4),
          ),
        ),
      ) +
      at(
        91,
        0,
        box(-20, -47, 40, 94) +
          repeat(7, (i) =>
            at(0, -33 + 11 * i, wire("M-19 0H-36") + pins(-8, 0, 3)),
          ),
      ),
    cam2:
      axis +
      at(-50, 0, rotate(26, model)) +
      at(69, 0, box(-46, -34, 92, 68, 7) + lens) +
      guide("M-36 -16L24 -34M-45 4L24 34"),
    fin:
      axis +
      rotate(90, scale(1.52, model)) +
      guide("M-123 -47H123M-123 47H123"),
    cam1:
      at(-12, 0, rotate(-20, model)) +
      repeat(4, (i) =>
        rotate(i * 90, at(0, 0, scale(0.9, path("M-82 -72H-105V-49", blue)))),
      ) +
      text(69, 53, "REC") +
      ring(48, 50, 3, blue, blue),
    club:
      badge +
      scale(0.7, rotate(26, plane)) +
      at(-92, 0, burst) +
      at(92, 0, burst),
    museum:
      path("M-126 64V-17L0 -68L126 -17V64ZM-110 64V-10H110V64M-126 -17H126") +
      repeat(4, (i) => at(i * 35 - 70, -17, wire("M0 0l18 -20 17 20"))) +
      at(0, 21, scale(0.57, plane)) +
      wire("M-146 64H146"),
    library:
      path(
        "M-74 -25V60H74V-25M-90 -27L0 -76L90 -27L86 -20H-86ZM-9 60V83M9 60V83",
        ink,
        fill,
      ) +
      box(-61, -11, 122, 60) +
      repeat(8, (i) =>
        at(
          i * 12 - 52,
          0,
          box(0, (i % 3) * 5, 10, 47 - (i % 3) * 5, 1, blue) +
            wire("M0 30h10M0 35h10"),
        ),
      ) +
      ring(0, -43, 10),
    bench:
      panel +
      at(-40, 0, scale(0.57, chip)) +
      box(-101, -28, 35, 56, 3, blue) +
      pins(-62, -36, 6) +
      pins(-62, 36, 6) +
      repeat(2, (i) =>
        at(
          63,
          i * 55 - 27,
          box(-31, -18, 62, 36, 3, blue) +
            ring(-11, 0, 9) +
            rotate(i ? 23 : -23, path("M-11 0H23", ink, "none", 4)),
        ),
      ) +
      wire("M-22 0H6L32 27M6 0L32 -27"),
    kayak:
      axis +
      path("M-149 0Q0 -80 149 0Q0 80 -149 0Z", ink, fill) +
      path("M-145 0H-44M44 0H145M-80 -27V27M80 -27V27", blue) +
      box(-44, -23, 88, 46, 22) +
      box(-20, -15, 26, 30, 5, blue) +
      rotate(
        -39,
        path(
          "M-63 0H63M63 -3L87 -10L105 -5V5L87 10L63 3ZM-63 -3L-87 -10L-105 -5V5L-87 10L-63 3Z",
          ink,
          paper,
        ),
      ),
    hues: repeat(6, (i) =>
      at(
        0,
        58,
        rotate(
          -40 + i * 16,
          box(-19, -134, 38, 154, 6) +
            repeat(3, (j) =>
              box(
                -12,
                -124 + j * 31,
                24,
                24,
                1,
                blue,
                [paper, fill, faint][(j + i) % 3],
              ),
            ) +
            ring(0, 0, 6),
        ),
      ),
    ),
    chat:
      at(
        -27,
        -12,
        path("M-88 -45H80V26H-19L-50 49V26H-88Z", ink, fill) +
          rows(-66, -23, 4, 120),
      ) +
      at(
        55,
        28,
        path("M-61 -28H61V22H42V42L13 22H-61Z", ink, paper) +
          repeat(3, (i) => ring(-21 + 21 * i, -3, 4, blue, blue)),
      ),
    report:
      paperSheet +
      text(-9, -48, "REPORT") +
      repeat(4, (i) =>
        at(-38, -25 + i * 16, wire("M0 0l4 4 6 -8") + path("M19 0h46")),
      ) +
      at(
        52,
        39,
        ring(0, 0, 34, ink, fill) +
          path("M-17 0l11 11 23 -24", blue, "none", 4),
      ),
    cards:
      at(-68, 0, rotate(-17, photo)) +
      at(68, 0, rotate(17, photo)) +
      box(-52, -65, 104, 130, 4) +
      heart +
      at(0, 46, wire("M-28 0H28")),
    flip:
      path("M0 -52L-99 -69V50L0 69L99 50V-69ZM0 -52V69", ink, fill) +
      at(-49, -10, scale(0.76, burst)) +
      at(-50, 15, text(0, 0, "HAPPY", 12, ink)) +
      rows(19, -23, 6, 60) +
      wire("M-47 -72Q0 -92 47 -72M34 -71L47 -72L40 -81"),
    candle:
      at(
        -45,
        0,
        rotate(
          -10,
          box(-52, -64, 104, 128, 5) +
            scale(1.35, candle) +
            path("M-34 28H34V44H-34Z"),
        ),
      ) + at(60, 0, rotate(12, photo)),
    cake:
      cake +
      repeat(3, (i) => at((i - 1) * 40, -13, candle)) +
      at(-92, -39, burst) +
      at(92, -39, burst),
    party:
      heart +
      repeat(2, (i) =>
        at(
          i ? 73 : -73,
          i * 14 - 22,
          path(
            "M0 33C-49 -12 -20 -38 0 -38S49 -12 0 33ZM0 33L-5 39H5ZM0 39Q-7 63 7 79",
            ink,
            fill,
          ) + wire("M-16 -8Q-20 -20 -5 -26"),
        ),
      ) +
      at(0, -58, burst) +
      at(0, 48, text(0, 0, "BIRTHDAY")),
    car:
      path(
        "M-130 25L-126 -4L-66 -18L-26 -52H47L79 -16L120 -6L130 25V37H-130Z",
        ink,
        fill,
      ) +
      path(
        "M-52 -18L-20 -45H7V-18ZM14 -45H43L67 -18H14ZM-128 5H123M-16 -8H-3",
        blue,
      ) +
      [-80, 80]
        .map(
          (x) =>
            ring(x, 34, 25, ink, paper) +
            ring(x, 34, 15, blue) +
            ring(x, 34, 5),
        )
        .join("") +
      wire("M-144 60H144"),
    anniversary:
      at(-43, -7, rotate(-14, photo)) +
      at(38, 6, rotate(11, photo)) +
      at(-4, 36, scale(0.74, heart)) +
      at(106, -44, burst),
  };
  return (key, number) => {
    const art = sheets[key];
    if (!art) return "";
    return (
      '<svg class="drawing" aria-hidden="true" viewBox="0 0 400 250" fill="none" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" font-family="Consolas,monospace">' +
      at(200, 135, art) +
      text(348, 29, "FIG. " + String(number).padStart(2, "0"), 11) +
      at(19, 230, wire("M-5 0H5M0 -5V5")) +
      at(381, 230, wire("M-5 0H5M0 -5V5")) +
      "</svg>"
    );
  };
})();
