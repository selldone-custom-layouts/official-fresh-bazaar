/*
 * Enamel merchant signs and price tickets. Canvas text is redrawn from the
 * supplied catalog strings, including after currency and availability changes.
 */
import type { TagInfo } from "./crate";
import type { MarketStallData } from "./stall";
import { marketT } from "../../i18n";

const font = (text: string, display: boolean) => /[\u0600-\u06ff]/.test(text)
  ? '"lang-fa-iransans", "IRANSans", Tahoma, sans-serif'
  : display ? 'Georgia, "Times New Roman", serif' : '"Segoe UI", Arial, sans-serif';

/** Fit a single line without clipping descenders, even with mixed scripts. */
function line(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, size: number, color: string, display = false) {
  const family = font(text, display);
  c.font = `bold ${size}px ${family}`;
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const fit = Math.max(12, Math.floor(size * Math.min(1, maxWidth / (c.measureText(text).width || 1))));
  c.font = `bold ${fit}px ${family}`;
  const m = c.measureText(text);
  c.fillText(text, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, maxWidth);
  return Math.min(m.width, maxWidth);
}

function rosette(c: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  c.fillStyle = "#efc26e";
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const r = i % 2 ? radius * 0.53 : radius;
    c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  c.fill();
  c.fillStyle = "#138683";
  c.beginPath();
  c.arc(x, y, radius * 0.35, 0, Math.PI * 2);
  c.fill();
}

export function paintMerchantSign(canvas: HTMLCanvasElement, data: MarketStallData, img: HTMLImageElement | null) {
  const c = canvas.getContext("2d")!;
  c.save();
  c.scale(canvas.width / 1024, canvas.height / 300);
  c.direction = data.dir || "inherit";
  const enamel = c.createLinearGradient(0, 0, 0, 300);
  enamel.addColorStop(0, "#102032");
  enamel.addColorStop(0.35, "#184459");
  enamel.addColorStop(1, "#0b2433");
  c.fillStyle = enamel;
  c.fillRect(0, 0, 1024, 300);
  for (const [pad, width, color] of [[6, 9, "#d49a4d"], [19, 9, "#187d79"], [30, 3, "#e5bd7c"]] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.strokeRect(pad, pad, 1024 - 2 * pad, 300 - 2 * pad);
  }
  for (const x of [37, 987]) for (const y of [37, 263]) rosette(c, x, y, 27);
  const photo = img?.width && img.height ? img : null;
  let center = 512;
  if (photo) {
    const rtl = data.dir === "rtl";
    const x = rtl ? 864 : 160;
    center += rtl ? -110 : 110;
    const crop = Math.min(photo.width, photo.height);
    c.beginPath();
    c.arc(x, 150, 94, 0, Math.PI * 2);
    c.strokeStyle = "#eec27c";
    c.lineWidth = 12;
    c.stroke();
    c.save();
    try {
      c.clip();
      c.drawImage(photo, (photo.width - crop) / 2, (photo.height - crop) / 2, crop, crop, x - 94, 56, 188, 188);
    } finally {
      c.restore();
    }
  } else {
    for (const x of [78, 946]) rosette(c, x, 150, 28);
  }
  c.shadowColor = "#091822";
  c.shadowBlur = 4;
  c.shadowOffsetY = 4;
  line(c, data.title, center, 150, photo ? 664 : 790, 142, "#fff3d4", true);
  c.restore();
}

export function paintTicket(canvas: HTMLCanvasElement, info: TagInfo) {
  const c = canvas.getContext("2d")!;
  c.save();
  c.scale(canvas.width / 384, canvas.height / 224);
  c.direction = info.dir || "inherit";
  const card = c.createLinearGradient(0, 0, 55, 224);
  card.addColorStop(0, "#d9c4a0");
  card.addColorStop(0.17, "#fff2d6");
  card.addColorStop(1, "#eddbb6");
  c.fillStyle = card;
  c.fillRect(0, 0, 384, 224);
  c.strokeStyle = "#a2703c";
  c.lineWidth = 3;
  c.strokeRect(8, 8, 368, 208);
  c.fillStyle = "#795333";
  for (const x of [21, 363]) {
    c.beginPath();
    c.arc(x, 22, 6, 0, Math.PI * 2);
    c.fill();
  }

  const old = info.soldOut ? null : info.oldPrice;
  const price = info.soldOut
    ? marketT(info.dir === "rtl" ? "fa" : "en", "sold_out")
    : [info.price, info.unit].filter(Boolean).join(" / ");
  line(c, info.title, 192, 55, 328, 51, "#142e30");
  c.fillRect(48, 93, 288, 2);
  line(c, price, 192, old ? 133 : 154, 338, old ? 60 : 69, info.soldOut ? "#95281c" : "#7f2417");
  if (old) {
    const w = line(c, old, 192, 188, 300, 33, "#695239");
    c.fillStyle = "#9c3827";
    c.fillRect(190 - w / 2, 187, w + 4, 3);
  }
  c.restore();
}
