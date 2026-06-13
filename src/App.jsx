import { useState, useEffect, useRef, useCallback } from "react";

// ── NORM TABLOLARI (Stanford-Binet'e yakın) ─────────────────────────────────
// Yaş grubuna göre baz IQ, standart sapma ve yüzdelik dilim eşleşmesi
const NORM = {
  "4-6": { baz: 100, sapma: 15, minPuan: 0, maxPuan: 44 },
  "7-8": { baz: 100, sapma: 15, minPuan: 0, maxPuan: 56 },
  "9-10": { baz: 100, sapma: 15, minPuan: 0, maxPuan: 72 },
};

// z-skoru → yüzdelik dilim (approximate)
function zToPercentile(z) {
  if (z <= -3) return 1;
  if (z <= -2.5) return 2;
  if (z <= -2) return 5;
  if (z <= -1.5) return 7;
  if (z <= -1) return 16;
  if (z <= -0.5) return 31;
  if (z <= 0) return 50;
  if (z <= 0.5) return 69;
  if (z <= 1) return 84;
  if (z <= 1.5) return 93;
  if (z <= 2) return 98;
  if (z <= 2.5) return 99;
  return 99;
}

function hesaplaIQ(kazanilanPuan, maxPuan, yasGrubu, tepkiSuresi, bellek) {
  const norm = NORM[yasGrubu] || NORM["7-8"];
  const oran = maxPuan > 0 ? kazanilanPuan / maxPuan : 0;
  // Temel IQ: z-skoru hesabı
  const z = (oran - 0.5) / 0.18;
  let iq = Math.round(norm.baz + z * norm.sapma);

  // Tepki hızı bonusu (max ±5 puan)
  if (tepkiSuresi > 0) {
    const hizBonus = tepkiSuresi < 8000 ? 5 : tepkiSuresi < 12000 ? 2 : tepkiSuresi < 18000 ? 0 : -3;
    iq += hizBonus;
  }

  // Bellek bonusu (max +4 puan)
  if (bellek && bellek.dogru > 0) {
    const belOran = bellek.dogru / bellek.toplam;
    iq += belOran >= 0.8 ? 4 : belOran >= 0.6 ? 2 : 0;
  }

  return Math.min(145, Math.max(60, iq));
}

function hesaplaYuzdelik(iq) {
  const z = (iq - 100) / 15;
  return zToPercentile(z);
}

// ── BELLEK TEST VERİLERİ ────────────────────────────────────────────────────
const BELLEK_SORULARI = [
  {
    id: "b1",
    goster: ["🔴", "🟡", "🔵"],
    soru: "Az önce hangi şekli GÖRDÜN?",
    secenekler: [
      { id: "A", etiket: "🟢", aciklama: "Yeşil daire" },
      { id: "B", etiket: "🔴", aciklama: "Kırmızı daire" },
      { id: "C", etiket: "🟣", aciklama: "Mor daire" },
      { id: "D", etiket: "⭐", aciklama: "Yıldız" },
    ],
    dogru: "B",
  },
  {
    id: "b2",
    goster: ["🐶", "🐱", "🐰"],
    soru: "Az önce hangisi YOKTU?",
    secenekler: [
      { id: "A", etiket: "🐶", aciklama: "Köpek" },
      { id: "B", etiket: "🐱", aciklama: "Kedi" },
      { id: "C", etiket: "🦊", aciklama: "Tilki" },
      { id: "D", etiket: "🐰", aciklama: "Tavşan" },
    ],
    dogru: "C",
  },
  {
    id: "b3",
    goster: ["⭐", "🌙", "☀️", "⭐"],
    soru: "Kaç tane ⭐ yıldız VARDI?",
    secenekler: [
      { id: "A", etiket: "1", aciklama: "Bir" },
      { id: "B", etiket: "2", aciklama: "İki" },
      { id: "C", etiket: "3", aciklama: "Üç" },
      { id: "D", etiket: "4", aciklama: "Dört" },
    ],
    dogru: "B",
  },
  {
    id: "b4",
    goster: ["🍎", "🍌", "🍇", "🍓"],
    soru: "Hangi meyve VARDI?",
    secenekler: [
      { id: "A", etiket: "🍊", aciklama: "Portakal" },
      { id: "B", etiket: "🍋", aciklama: "Limon" },
      { id: "C", etiket: "🍇", aciklama: "Üzüm" },
      { id: "D", etiket: "🫐", aciklama: "Yaban mersini" },
    ],
    dogru: "C",
  },
];

// ── SVG MATRİS SORULARI ────────────────────────────────────────────────────
const SVG_MATRİS = [
  {
    id: "m1", yasGrubu: "7-8", puan: 8, kategori: "MATRİS",
    soru: "Matristeki eksik parça hangisi? (Sağ alt köşe)",
    matris: [
      ["circle-red", "circle-blue", "circle-green"],
      ["square-red", "square-blue", "square-green"],
      ["tri-red", "tri-blue", "?"],
    ],
    secenekler: [
      { id: "A", sekil: "tri-red", aciklama: "Kırmızı üçgen" },
      { id: "B", sekil: "tri-blue", aciklama: "Mavi üçgen" },
      { id: "C", sekil: "tri-green", aciklama: "Yeşil üçgen" },
      { id: "D", sekil: "square-green", aciklama: "Yeşil kare" },
    ],
    dogru: "C",
  },
  {
    id: "m2", yasGrubu: "9-10", puan: 10, kategori: "MATRİS",
    soru: "Matristeki eksik parça hangisi? (Sağ alt köşe)",
    matris: [
      ["big-circle", "med-circle", "small-circle"],
      ["big-square", "med-square", "small-square"],
      ["big-tri", "med-tri", "?"],
    ],
    secenekler: [
      { id: "A", sekil: "big-tri", aciklama: "Büyük üçgen" },
      { id: "B", sekil: "med-tri", aciklama: "Orta üçgen" },
      { id: "C", sekil: "small-tri", aciklama: "Küçük üçgen" },
      { id: "D", sekil: "small-circle", aciklama: "Küçük daire" },
    ],
    dogru: "C",
  },
];

// SVG şekil çizici
function SvgSekil({ tip, boyut = 36 }) {
  const renkMap = { red: "#EF4444", blue: "#3B82F6", green: "#10B981" };
  const b = boyut;
  const c = b / 2;

  if (tip === "?") return (
    <svg width={b} height={b}><text x={c} y={c + 6} textAnchor="middle" fontSize={b * 0.5} fill="#9CA3AF">?</text></svg>
  );

  const parts = tip.split("-");
  const boyutMod = parts[0] === "big" ? 1 : parts[0] === "med" ? 0.65 : parts[0] === "small" ? 0.4 : 1;
  const sekil = parts.length >= 2 ? (["big","med","small"].includes(parts[0]) ? parts[1] : parts[1]) : parts[0];
  const renk = parts.length >= 3 ? renkMap[parts[2]] : parts.length === 2 ? renkMap[parts[1]] : "#6B7280";
  const r = (b / 2) * boyutMod;

  if (sekil === "circle") return (
    <svg width={b} height={b}><circle cx={c} cy={c} r={r * 0.85} fill={renk} /></svg>
  );
  if (sekil === "square") {
    const sz = r * 1.5;
    return <svg width={b} height={b}><rect x={c - sz / 2} y={c - sz / 2} width={sz} height={sz} fill={renk} /></svg>;
  }
  if (sekil === "tri") {
    const h = r * 1.6;
    const pts = `${c},${c - h * 0.7} ${c - h * 0.7},${c + h * 0.5} ${c + h * 0.7},${c + h * 0.5}`;
    return <svg width={b} height={b}><polygon points={pts} fill={renk} /></svg>;
  }
  return <svg width={b} height={b}><circle cx={c} cy={c} r={r} fill="#9CA3AF" /></svg>;
}

// ── SORU BANKASI ──────────────────────────────────────────────────────────────
const SORULAR = [
  // ── 4-6 YAŞ GRUBU ──────────────────────────────────────────
  {
    id: 1, yasGrubu: "4-6", kategori: "SINIFLANDIRMA", puan: 4,
    soru: "Hangisi diğerlerinden farklı?",
    secenekler: [
      { id: "A", etiket: "🐶", aciklama: "Köpek" },
      { id: "B", etiket: "🐱", aciklama: "Kedi" },
      { id: "C", etiket: "🐦", aciklama: "Kuş" },
      { id: "D", etiket: "🚗", aciklama: "Araba" },
    ],
    dogru: "D",
  },
  {
    id: 2, yasGrubu: "4-6", kategori: "DİZİ", puan: 4,
    soru: "Sıradaki şekil hangisi?  🔴 🔵 🔴 🔵 🔴 ___",
    secenekler: [
      { id: "A", etiket: "🔴", aciklama: "Kırmızı daire" },
      { id: "B", etiket: "🔵", aciklama: "Mavi daire" },
      { id: "C", etiket: "🟡", aciklama: "Sarı daire" },
      { id: "D", etiket: "🟢", aciklama: "Yeşil daire" },
    ],
    dogru: "B",
  },
  {
    id: 3, yasGrubu: "4-6", kategori: "SINIFLANDIRMA", puan: 4,
    soru: "Hangisi gökyüzünde uçar?",
    secenekler: [
      { id: "A", etiket: "🐟", aciklama: "Balık" },
      { id: "B", etiket: "✈️", aciklama: "Uçak" },
      { id: "C", etiket: "🐢", aciklama: "Kaplumbağa" },
      { id: "D", etiket: "🐘", aciklama: "Fil" },
    ],
    dogru: "B",
  },
  {
    id: 4, yasGrubu: "4-6", kategori: "ÖRÜNTÜ", puan: 4,
    soru: "Eksik parça hangisi?  🌕 🌗 🌑 🌓 ___",
    secenekler: [
      { id: "A", etiket: "🌕", aciklama: "Dolunay" },
      { id: "B", etiket: "🌑", aciklama: "Yeni ay" },
      { id: "C", etiket: "🌗", aciklama: "Son dördün" },
      { id: "D", etiket: "🌔", aciklama: "Hilal" },
    ],
    dogru: "A",
  },
  {
    id: 5, yasGrubu: "4-6", kategori: "DİZİ", puan: 4,
    soru: "Kaç tane elma var?  🍎🍎🍎 + 🍎🍎 = ?",
    secenekler: [
      { id: "A", etiket: "4", aciklama: "Dört" },
      { id: "B", etiket: "5", aciklama: "Beş" },
      { id: "C", etiket: "6", aciklama: "Altı" },
      { id: "D", etiket: "7", aciklama: "Yedi" },
    ],
    dogru: "B",
  },
  {
    id: 6, yasGrubu: "4-6", kategori: "SINIFLANDIRMA", puan: 4,
    soru: "Hangisi yenilir?",
    secenekler: [
      { id: "A", etiket: "🪨", aciklama: "Taş" },
      { id: "B", etiket: "🍓", aciklama: "Çilek" },
      { id: "C", etiket: "🖊️", aciklama: "Kalem" },
      { id: "D", etiket: "🧲", aciklama: "Mıknatıs" },
    ],
    dogru: "B",
  },
  {
    id: 7, yasGrubu: "4-6", kategori: "ÖRÜNTÜ", puan: 5,
    soru: "Sıradaki sayı hangisi?  1 — 2 — 3 — 4 — ___",
    secenekler: [
      { id: "A", etiket: "3", aciklama: "Üç" },
      { id: "B", etiket: "6", aciklama: "Altı" },
      { id: "C", etiket: "5", aciklama: "Beş" },
      { id: "D", etiket: "7", aciklama: "Yedi" },
    ],
    dogru: "C",
  },
  {
    id: 8, yasGrubu: "4-6", kategori: "UZAMSAL", puan: 5,
    soru: "Büyükten küçüğe sırala — hangisi en büyük?",
    secenekler: [
      { id: "A", etiket: "🐭", aciklama: "Fare" },
      { id: "B", etiket: "🐘", aciklama: "Fil" },
      { id: "C", etiket: "🐱", aciklama: "Kedi" },
      { id: "D", etiket: "🐇", aciklama: "Tavşan" },
    ],
    dogru: "B",
  },

  // ── 7-8 YAŞ GRUBU ──────────────────────────────────────────
  {
    id: 9, yasGrubu: "7-8", kategori: "DİZİ", puan: 6,
    soru: "Sıradaki sayı hangisi?  2 — 4 — 6 — 8 — ___",
    secenekler: [
      { id: "A", etiket: "9", aciklama: "Dokuz" },
      { id: "B", etiket: "10", aciklama: "On" },
      { id: "C", etiket: "11", aciklama: "On bir" },
      { id: "D", etiket: "12", aciklama: "On iki" },
    ],
    dogru: "B",
  },
  {
    id: 10, yasGrubu: "7-8", kategori: "ÖRÜNTÜ", puan: 6,
    soru: "Hangisi seriyi tamamlar?  🔺🔺🔻 — 🔺🔺🔻 — 🔺🔺___",
    secenekler: [
      { id: "A", etiket: "🔺", aciklama: "Yukarı üçgen" },
      { id: "B", etiket: "🔻", aciklama: "Aşağı üçgen" },
      { id: "C", etiket: "🔷", aciklama: "Baklava" },
      { id: "D", etiket: "🟦", aciklama: "Kare" },
    ],
    dogru: "B",
  },
  {
    id: 11, yasGrubu: "7-8", kategori: "SINIFLANDIRMA", puan: 6,
    soru: "Hangisi meyvedir?",
    secenekler: [
      { id: "A", etiket: "🥕", aciklama: "Havuç" },
      { id: "B", etiket: "🥦", aciklama: "Brokoli" },
      { id: "C", etiket: "🍇", aciklama: "Üzüm" },
      { id: "D", etiket: "🥬", aciklama: "Marul" },
    ],
    dogru: "C",
  },
  {
    id: 12, yasGrubu: "7-8", kategori: "DİZİ", puan: 7,
    soru: "3 — 6 — 9 — 12 — ___ dizisinde sıradaki sayı?",
    secenekler: [
      { id: "A", etiket: "14", aciklama: "On dört" },
      { id: "B", etiket: "15", aciklama: "On beş" },
      { id: "C", etiket: "16", aciklama: "On altı" },
      { id: "D", etiket: "18", aciklama: "On sekiz" },
    ],
    dogru: "B",
  },
  {
    id: 13, yasGrubu: "7-8", kategori: "UZAMSAL", puan: 6,
    soru: "Bir kare kağıdı tam ortadan iki kez katlarsak kaç parça olur?",
    secenekler: [
      { id: "A", etiket: "2", aciklama: "İki" },
      { id: "B", etiket: "3", aciklama: "Üç" },
      { id: "C", etiket: "4", aciklama: "Dört" },
      { id: "D", etiket: "6", aciklama: "Altı" },
    ],
    dogru: "C",
  },
  {
    id: 14, yasGrubu: "7-8", kategori: "SINIFLANDIRMA", puan: 6,
    soru: "Kalem — Defter — Silgi — Kitap — ___. Hangisi bu gruba girer?",
    secenekler: [
      { id: "A", etiket: "🚲", aciklama: "Bisiklet" },
      { id: "B", etiket: "📐", aciklama: "Cetvel" },
      { id: "C", etiket: "🍕", aciklama: "Pizza" },
      { id: "D", etiket: "🎸", aciklama: "Gitar" },
    ],
    dogru: "B",
  },
  {
    id: 15, yasGrubu: "7-8", kategori: "DİZİ", puan: 7,
    soru: "1 — 4 — 9 — 16 — ___ Sıradaki sayı hangisi?",
    secenekler: [
      { id: "A", etiket: "20", aciklama: "Yirmi" },
      { id: "B", etiket: "24", aciklama: "Yirmi dört" },
      { id: "C", etiket: "25", aciklama: "Yirmi beş" },
      { id: "D", etiket: "36", aciklama: "Otuz altı" },
    ],
    dogru: "C",
  },
  {
    id: 16, yasGrubu: "7-8", kategori: "ÖRÜNTÜ", puan: 7,
    soru: "Elmalar: 🍎🍎🍎 = 6 TL.  2 elma kaç TL eder?",
    secenekler: [
      { id: "A", etiket: "2 TL", aciklama: "İki lira" },
      { id: "B", etiket: "3 TL", aciklama: "Üç lira" },
      { id: "C", etiket: "4 TL", aciklama: "Dört lira" },
      { id: "D", etiket: "6 TL", aciklama: "Altı lira" },
    ],
    dogru: "C",
  },
  {
    id: 17, yasGrubu: "7-8", kategori: "UZAMSAL", puan: 7,
    soru: "Ayşe'nin önünde 3, arkasında 4 kişi var. Sırada kaç kişi vardır?",
    secenekler: [
      { id: "A", etiket: "7", aciklama: "Yedi" },
      { id: "B", etiket: "8", aciklama: "Sekiz" },
      { id: "C", etiket: "9", aciklama: "Dokuz" },
      { id: "D", etiket: "6", aciklama: "Altı" },
    ],
    dogru: "B",
  },

  // ── 9-10 YAŞ GRUBU ─────────────────────────────────────────
  {
    id: 18, yasGrubu: "9-10", kategori: "MATRİS", puan: 8,
    soru: "2 — 3 — 5 — 8 — 12 — ___ Sıradaki sayı hangisi?",
    secenekler: [
      { id: "A", etiket: "15", aciklama: "On beş" },
      { id: "B", etiket: "16", aciklama: "On altı" },
      { id: "C", etiket: "17", aciklama: "On yedi" },
      { id: "D", etiket: "18", aciklama: "On sekiz" },
    ],
    dogru: "C",
  },
  {
    id: 19, yasGrubu: "9-10", kategori: "UZAMSAL", puan: 8,
    soru: "Bir saatin akrebi 3'te, yelkovanı 12'de gösteriyor. Saat kaçtır?",
    secenekler: [
      { id: "A", etiket: "12:03", aciklama: "On iki üç" },
      { id: "B", etiket: "3:00", aciklama: "Üç sıfır sıfır" },
      { id: "C", etiket: "3:12", aciklama: "Üç on iki" },
      { id: "D", etiket: "15:00", aciklama: "On beş sıfır sıfır" },
    ],
    dogru: "B",
  },
  {
    id: 20, yasGrubu: "9-10", kategori: "ÖRÜNTÜ", puan: 8,
    soru: "A=1, B=2, C=3 ise CAB = ?",
    secenekler: [
      { id: "A", etiket: "123", aciklama: "Yüz yirmi üç" },
      { id: "B", etiket: "312", aciklama: "Üç yüz on iki" },
      { id: "C", etiket: "321", aciklama: "Üç yüz yirmi bir" },
      { id: "D", etiket: "213", aciklama: "İki yüz on üç" },
    ],
    dogru: "B",
  },
  {
    id: 21, yasGrubu: "9-10", kategori: "DİZİ", puan: 9,
    soru: "5 kişi el sıkışırsa toplam kaç el sıkışma olur?",
    secenekler: [
      { id: "A", etiket: "8", aciklama: "Sekiz" },
      { id: "B", etiket: "10", aciklama: "On" },
      { id: "C", etiket: "12", aciklama: "On iki" },
      { id: "D", etiket: "20", aciklama: "Yirmi" },
    ],
    dogru: "B",
  },
  {
    id: 22, yasGrubu: "9-10", kategori: "MATRİS", puan: 9,
    soru: "Sabah 08:00'de yola çıkan tren 3 saat 45 dakikada varır. Varış saati?",
    secenekler: [
      { id: "A", etiket: "11:30", aciklama: "On bir otuz" },
      { id: "B", etiket: "11:45", aciklama: "On bir kırk beş" },
      { id: "C", etiket: "12:00", aciklama: "On iki" },
      { id: "D", etiket: "12:15", aciklama: "On iki on beş" },
    ],
    dogru: "B",
  },
  {
    id: 23, yasGrubu: "9-10", kategori: "UZAMSAL", puan: 9,
    soru: "Bir küpün kaç yüzü vardır?",
    secenekler: [
      { id: "A", etiket: "4", aciklama: "Dört" },
      { id: "B", etiket: "5", aciklama: "Beş" },
      { id: "C", etiket: "6", aciklama: "Altı" },
      { id: "D", etiket: "8", aciklama: "Sekiz" },
    ],
    dogru: "C",
  },
  {
    id: 24, yasGrubu: "9-10", kategori: "ÖRÜNTÜ", puan: 9,
    soru: "64 ÷ 8 = ?   sonra bu sonucu 2 ile çarp. Cevap?",
    secenekler: [
      { id: "A", etiket: "12", aciklama: "On iki" },
      { id: "B", etiket: "14", aciklama: "On dört" },
      { id: "C", etiket: "16", aciklama: "On altı" },
      { id: "D", etiket: "18", aciklama: "On sekiz" },
    ],
    dogru: "C",
  },
  {
    id: 25, yasGrubu: "9-10", kategori: "MATRİS", puan: 10,
    soru: "Ali Ahmet'ten büyük, Mehmet Ali'den küçük. En büyük kim?",
    secenekler: [
      { id: "A", etiket: "Ali", aciklama: "Ali" },
      { id: "B", etiket: "Ahmet", aciklama: "Ahmet" },
      { id: "C", etiket: "Mehmet", aciklama: "Mehmet" },
      { id: "D", etiket: "Hepsi eşit", aciklama: "Hepsi eşit" },
    ],
    dogru: "C",
  },
];

const KATEGORILER = {
  "ÖRÜNTÜ":       { renk: "#7C3AED", acik: "#EDE9FE", isim: "Örüntü Tanıma" },
  "MATRİS":       { renk: "#0369A1", acik: "#E0F2FE", isim: "Mantıksal Düşünme" },
  "SVG-MATRİS":   { renk: "#0369A1", acik: "#E0F2FE", isim: "Görsel Matris" },
  "SINIFLANDIRMA":{ renk: "#065F46", acik: "#D1FAE5", isim: "Sınıflandırma" },
  "DİZİ":         { renk: "#92400E", acik: "#FEF3C7", isim: "Sayı Dizisi" },
  "UZAMSAL":      { renk: "#9D174D", acik: "#FCE7F3", isim: "Uzamsal Algı" },
  "BELLEK":       { renk: "#1E3A5F", acik: "#DBEAFE", isim: "Bellek" },
};

function iqBant(iq) {
  if (iq >= 130) return { etiket: "Çok Üstün 🏆", renk: "#7C3AED", acik: "#EDE9FE" };
  if (iq >= 115) return { etiket: "Üstün ⭐",      renk: "#0369A1", acik: "#E0F2FE" };
  if (iq >= 100) return { etiket: "Ortalamanın Üzeri 👍", renk: "#065F46", acik: "#D1FAE5" };
  if (iq >= 85)  return { etiket: "Ortalama 📊",   renk: "#92400E", acik: "#FEF3C7" };
  return           { etiket: "Gelişmekte 🌱",      renk: "#9D174D", acik: "#FCE7F3" };
}

function dakikaStr(sn) {
  const d = Math.floor(sn / 60);
  const s = sn % 60;
  return `${d}:${String(s).padStart(2, "0")}`;
}

// ── ANA UYGULAMA ─────────────────────────────────────────────────────────────
export default function App() {
  const [ekran, setEkran] = useState("giris");
  const [yasGrubu, setYasGrubu] = useState(null);
  const [cocukAdi, setCocukAdi] = useState("");
  const [sorular, setSorular] = useState([]);
  const [soruIndex, setSoruIndex] = useState(0);
  const [cevaplar, setCevaplar] = useState({});
  const [secilen, setSecilen] = useState(null);
  const [gosterFeedback, setGosterFeedback] = useState(false);
  const [sure, setSure] = useState(0);
  const [tepkiSureleri, setTepkiSureleri] = useState([]);
  const [soruBaslangic, setSoruBaslangic] = useState(null);
  const [bellekSonuc, setBellekSonuc] = useState({ dogru: 0, toplam: 0 });
  const sureRef = useRef(null);

  useEffect(() => {
    if (ekran === "test") {
      sureRef.current = setInterval(() => setSure(s => s + 1), 1000);
      setSoruBaslangic(Date.now());
    }
    return () => clearInterval(sureRef.current);
  }, [ekran]);

  function basla() {
    const normal = SORULAR.filter(s => s.yasGrubu === yasGrubu);
    const svgMat = SVG_MATRİS.filter(s => s.yasGrubu === yasGrubu);
    // Bellek soruları (2 tane): ilk bölüme yerleştir
    const bellek = BELLEK_SORULARI.slice(0, 2).map(b => ({
      ...b, yasGrubu, kategori: "BELLEK", puan: 5, tip: "bellek",
    }));
    // SVG matris sorularını ekle
    const svgMapped = svgMat.map(s => ({ ...s, tip: "svg-matris" }));
    // Karma liste: normal shuffle + bellek + svg
    const karisik = [...normal].sort(() => Math.random() - 0.5).slice(0, 18);
    // Bellek sorularını 5. ve 12. sıraya ekle
    const tam = [...karisik];
    tam.splice(4, 0, ...bellek.slice(0, 1));
    tam.splice(11, 0, ...bellek.slice(1, 2));
    // SVG matris sonuna ekle
    tam.push(...svgMapped);

    setSorular(tam);
    setSoruIndex(0);
    setCevaplar({});
    setSecilen(null);
    setSure(0);
    setTepkiSureleri([]);
    setBellekSonuc({ dogru: 0, toplam: 0 });
    setEkran("test");
  }

  function cevapSec(id) {
    if (gosterFeedback) return;
    const soru = sorular[soruIndex];
    const gecenSure = soruBaslangic ? Date.now() - soruBaslangic : 10000;
    setSecilen(id);
    setGosterFeedback(true);
    setTepkiSureleri(prev => [...prev, gecenSure]);

    // Bellek istatistiği güncelle
    if (soru.tip === "bellek") {
      setBellekSonuc(prev => ({
        dogru: prev.dogru + (id === soru.dogru ? 1 : 0),
        toplam: prev.toplam + 1,
      }));
    }

    setTimeout(() => {
      setCevaplar(prev => ({ ...prev, [soru.id]: id }));
      setGosterFeedback(false);
      setSecilen(null);
      if (soruIndex + 1 >= sorular.length) {
        clearInterval(sureRef.current);
        setEkran("sonuc");
      } else {
        setSoruIndex(i => i + 1);
        setSoruBaslangic(Date.now());
      }
    }, 1000);
  }

  function hesaplaSonuc() {
    let dogru = 0, kazanilanPuan = 0, maxPuan = 0;
    const katSonuc = {};
    sorular.forEach(s => {
      maxPuan += s.puan || 0;
      if (!katSonuc[s.kategori]) katSonuc[s.kategori] = { dogru: 0, toplam: 0 };
      katSonuc[s.kategori].toplam++;
      if (cevaplar[s.id] === s.dogru) {
        dogru++;
        kazanilanPuan += s.puan || 0;
        katSonuc[s.kategori].dogru++;
      }
    });
    const ortTepki = tepkiSureleri.length > 0
      ? tepkiSureleri.reduce((a, b) => a + b, 0) / tepkiSureleri.length
      : 10000;
    const iq = hesaplaIQ(kazanilanPuan, maxPuan, yasGrubu, ortTepki, bellekSonuc);
    const yuzdelik = hesaplaYuzdelik(iq);
    return { dogru, toplam: sorular.length, kazanilanPuan, maxPuan, iq, yuzdelik, katSonuc, ortTepki };
  }

  if (ekran === "giris")    return <GirisEkrani onBasla={() => setEkran("yasSecim")} />;
  if (ekran === "yasSecim") return (
    <YasSecimEkrani
      cocukAdi={cocukAdi} setCocukAdi={setCocukAdi}
      yasGrubu={yasGrubu} setYasGrubu={setYasGrubu}
      onBasla={basla} onGeri={() => setEkran("giris")}
    />
  );
  if (ekran === "test") return (
    <TestEkrani
      soru={sorular[soruIndex]}
      soruIndex={soruIndex} toplamSoru={sorular.length}
      secilen={secilen} gosterFeedback={gosterFeedback}
      onCevap={cevapSec} sure={sure}
    />
  );
  if (ekran === "sonuc") {
    const sonuc = hesaplaSonuc();
    return <SonucEkrani sonuc={sonuc} cocukAdi={cocukAdi} yasGrubu={yasGrubu} sure={sure} onYeniden={() => setEkran("giris")} />;
  }
  return null;
}

// ── GİRİŞ EKRANI ─────────────────────────────────────────────────────────────
function GirisEkrani({ onBasla }) {
  return (
    <div style={s.sayfa}>
      <div style={s.kart}>
        <div style={{ fontSize: 64, textAlign: "center", marginBottom: 8 }}>🧠</div>
        <h1 style={{ ...s.baslik, textAlign: "center", fontSize: 26, marginBottom: 6 }}>
          Çocuk Zeka Testi
        </h1>
        <p style={{ ...s.metin, textAlign: "center", color: "#6B7280", marginBottom: 24 }}>
          4–10 yaş arası çocuklar için geliştirilmiş zeka değerlendirme testi
        </p>
        <div style={s.bilgiKutu}>
          <BilgiSatir ikon="🎯" metin="20+ görsel + mantık sorusu" />
          <BilgiSatir ikon="🧩" metin="SVG görsel matris soruları" />
          <BilgiSatir ikon="🧠" metin="Bellek testi dahil" />
          <BilgiSatir ikon="⚡" metin="Tepki hızı ölçümü" />
          <BilgiSatir ikon="📊" metin="Yüzdelik dilim & gelişim raporu" />
        </div>
        <button style={s.anaButon} onClick={onBasla}>Teste Başla →</button>
        <p style={{ ...s.kucukMetin, textAlign: "center", marginTop: 16 }}>
          Bu test tanı koymaz; gelişim rehberi niteliğindedir.
        </p>
      </div>
    </div>
  );
}

function BilgiSatir({ ikon, metin }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #F3F4F6" }}>
      <span style={{ fontSize: 20 }}>{ikon}</span>
      <span style={{ fontSize: 15, color: "#374151" }}>{metin}</span>
    </div>
  );
}

// ── YAŞ SEÇİM EKRANI ─────────────────────────────────────────────────────────
function YasSecimEkrani({ cocukAdi, setCocukAdi, yasGrubu, setYasGrubu, onBasla, onGeri }) {
  const yaslar = [
    { id: "4-6",  ikon: "🌱", baslik: "4–6 Yaş",  alt: "Temel mantık ve tanıma" },
    { id: "7-8",  ikon: "🌿", baslik: "7–8 Yaş",  alt: "Örüntü, matris ve sıralama" },
    { id: "9-10", ikon: "🌳", baslik: "9–10 Yaş", alt: "Soyut ve analitik düşünce" },
  ];
  return (
    <div style={s.sayfa}>
      <div style={s.kart}>
        <button style={s.geriButon} onClick={onGeri}>← Geri</button>
        <h2 style={{ ...s.baslik, marginBottom: 20 }}>Çocuk Bilgileri</h2>
        <label style={s.etiket}>Çocuğun Adı (isteğe bağlı)</label>
        <input
          style={s.input} placeholder="Örn: Zeynep" value={cocukAdi}
          onChange={e => setCocukAdi(e.target.value)} maxLength={30}
        />
        <label style={{ ...s.etiket, marginTop: 20 }}>Yaş Grubu Seç</label>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
          {yaslar.map(y => (
            <div key={y.id} style={{
              ...s.yasKart,
              borderColor: yasGrubu === y.id ? "#7C3AED" : "#E5E7EB",
              background: yasGrubu === y.id ? "#F5F3FF" : "#fff",
            }} onClick={() => setYasGrubu(y.id)}>
              <span style={{ fontSize: 28 }}>{y.ikon}</span>
              <div>
                <div style={{ fontWeight: 600, color: yasGrubu === y.id ? "#7C3AED" : "#111827" }}>{y.baslik}</div>
                <div style={{ fontSize: 13, color: "#6B7280" }}>{y.alt}</div>
              </div>
              {yasGrubu === y.id && <span style={{ marginLeft: "auto", color: "#7C3AED", fontSize: 20 }}>✓</span>}
            </div>
          ))}
        </div>
        <button style={{ ...s.anaButon, opacity: yasGrubu ? 1 : 0.4 }} onClick={onBasla} disabled={!yasGrubu}>
          Teste Başla →
        </button>
      </div>
    </div>
  );
}

// ── BELLEK TEST EKRANI ────────────────────────────────────────────────────────
function BellekSoru({ soru, soruIndex, toplamSoru, sure, secilen, gosterFeedback, onCevap }) {
  const [asama, setAsama] = useState("goster"); // goster | gizle | sor
  const [sayac, setSayac] = useState(3);

  useEffect(() => {
    setAsama("goster");
    setSayac(3);
    const interval = setInterval(() => {
      setSayac(p => {
        if (p <= 1) {
          clearInterval(interval);
          setAsama("gizle");
          setTimeout(() => setAsama("sor"), 600);
          return 0;
        }
        return p - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [soru.id]);

  return (
    <div style={s.sayfa}>
      <div style={s.kart}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 13, color: "#6B7280" }}>{soruIndex + 1} / {toplamSoru}</span>
          <span style={{ fontSize: 12, padding: "3px 10px", borderRadius: 20, background: "#DBEAFE", color: "#1E3A5F", fontWeight: 600 }}>
            🧠 Bellek Testi
          </span>
          <span style={{ fontSize: 13, color: "#9CA3AF" }}>⏱ {dakikaStr(sure)}</span>
        </div>

        <div style={{ ...s.soruKutu, background: "#EFF6FF", border: "1px solid #BFDBFE" }}>
          {asama === "goster" && (
            <>
              <p style={{ ...s.soruMetin, color: "#1E40AF", marginBottom: 12 }}>
                Şekilleri dikkatlice EZBERLE! ({sayac}sn)
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: 12, fontSize: 36 }}>
                {soru.goster.map((item, i) => <span key={i}>{item}</span>)}
              </div>
            </>
          )}
          {asama === "gizle" && (
            <p style={{ ...s.soruMetin, color: "#6B7280" }}>🙈 Gizleniyor...</p>
          )}
          {asama === "sor" && (
            <p style={{ ...s.soruMetin, color: "#1E40AF" }}>{soru.soru}</p>
          )}
        </div>

        {asama === "sor" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {soru.secenekler.map(sec => {
              let stil = { ...s.secenekkart };
              if (gosterFeedback && secilen === sec.id) {
                stil = {
                  ...stil,
                  background: sec.id === soru.dogru ? "#D1FAE5" : "#FEE2E2",
                  borderColor: sec.id === soru.dogru ? "#065F46" : "#9D174D",
                };
              }
              return (
                <button key={sec.id} style={stil} onClick={() => onCevap(sec.id)}>
                  <span style={s.secenekHarf}>{sec.id}</span>
                  <span style={{ fontSize: 22 }}>{sec.etiket}</span>
                  <span style={{ flex: 1, fontSize: 15, color: "#374151" }}>{sec.aciklama}</span>
                  {gosterFeedback && secilen === sec.id && (
                    <span style={{ fontSize: 20 }}>{sec.id === soru.dogru ? "✅" : "❌"}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {asama !== "sor" && (
          <div style={{ textAlign: "center", color: "#6B7280", fontSize: 14, marginTop: 16 }}>
            {asama === "goster" ? `Hazır ol! ${sayac} saniye...` : "Hazırlanıyor..."}
          </div>
        )}
      </div>
    </div>
  );
}

// ── SVG MATRİS SORU EKRANI ────────────────────────────────────────────────────
function SvgMatrisSoru({ soru, soruIndex, toplamSoru, sure, secilen, gosterFeedback, onCevap }) {
  return (
    <div style={s.sayfa}>
      <div style={s.kart}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 13, color: "#6B7280" }}>{soruIndex + 1} / {toplamSoru}</span>
          <span style={{ fontSize: 12, padding: "3px 10px", borderRadius: 20, background: "#E0F2FE", color: "#0369A1", fontWeight: 600 }}>
            🔲 Görsel Matris
          </span>
          <span style={{ fontSize: 13, color: "#9CA3AF" }}>⏱ {dakikaStr(sure)}</span>
        </div>

        <div style={{ ...s.soruKutu }}>
          <p style={{ ...s.soruMetin, marginBottom: 12 }}>{soru.soru}</p>
          {/* 3x3 Matris Grid */}
          <div style={{
            display: "grid", gridTemplateColumns: "repeat(3,1fr)",
            gap: 6, background: "#DDD6FE", padding: 6, borderRadius: 10,
            maxWidth: 180, margin: "0 auto"
          }}>
            {soru.matris.flat().map((tip, i) => (
              <div key={i} style={{
                background: "#fff", borderRadius: 6, padding: 6,
                display: "flex", alignItems: "center", justifyContent: "center",
                minHeight: 44,
              }}>
                <SvgSekil tip={tip} boyut={32} />
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {soru.secenekler.map(sec => {
            let stil = { ...s.secenekkart };
            if (gosterFeedback && secilen === sec.id) {
              stil = {
                ...stil,
                background: sec.id === soru.dogru ? "#D1FAE5" : "#FEE2E2",
                borderColor: sec.id === soru.dogru ? "#065F46" : "#9D174D",
              };
            }
            return (
              <button key={sec.id} style={stil} onClick={() => onCevap(sec.id)}>
                <span style={s.secenekHarf}>{sec.id}</span>
                <SvgSekil tip={sec.sekil} boyut={30} />
                <span style={{ flex: 1, fontSize: 15, color: "#374151" }}>{sec.aciklama}</span>
                {gosterFeedback && secilen === sec.id && (
                  <span style={{ fontSize: 20 }}>{sec.id === soru.dogru ? "✅" : "❌"}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── TEST EKRANI ───────────────────────────────────────────────────────────────
function TestEkrani({ soru, soruIndex, toplamSoru, secilen, gosterFeedback, onCevap, sure }) {
  if (!soru) return null;

  if (soru.tip === "bellek") {
    return <BellekSoru soru={soru} soruIndex={soruIndex} toplamSoru={toplamSoru}
      sure={sure} secilen={secilen} gosterFeedback={gosterFeedback} onCevap={onCevap} />;
  }
  if (soru.tip === "svg-matris") {
    return <SvgMatrisSoru soru={soru} soruIndex={soruIndex} toplamSoru={toplamSoru}
      sure={sure} secilen={secilen} gosterFeedback={gosterFeedback} onCevap={onCevap} />;
  }

  const ilerleme = ((soruIndex + 1) / toplamSoru) * 100;
  const kat = KATEGORILER[soru.kategori] || KATEGORILER["ÖRÜNTÜ"];

  return (
    <div style={s.sayfa}>
      <div style={s.kart}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 13, color: "#6B7280" }}>{soruIndex + 1} / {toplamSoru}</span>
          <span style={{ fontSize: 12, padding: "3px 10px", borderRadius: 20, background: kat.acik, color: kat.renk, fontWeight: 600 }}>
            {kat.isim}
          </span>
          <span style={{ fontSize: 13, color: "#9CA3AF" }}>⏱ {dakikaStr(sure)}</span>
        </div>
        <div style={s.ilerlemeArka}>
          <div style={{ ...s.ilerlemeDolu, width: `${ilerleme}%`, background: kat.renk }} />
        </div>
        <div style={s.soruKutu}>
          <p style={s.soruMetin}>{soru.soru}</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {soru.secenekler.map(sec => {
            let stil = { ...s.secenekkart };
            if (gosterFeedback && secilen === sec.id) {
              stil = {
                ...stil,
                background: sec.id === soru.dogru ? "#D1FAE5" : "#FEE2E2",
                borderColor: sec.id === soru.dogru ? "#065F46" : "#9D174D",
              };
            }
            return (
              <button key={sec.id} style={stil} onClick={() => onCevap(sec.id)}>
                <span style={s.secenekHarf}>{sec.id}</span>
                <span style={{ fontSize: 22 }}>{sec.etiket}</span>
                <span style={{ flex: 1, fontSize: 15, color: "#374151", textAlign: "left" }}>{sec.aciklama}</span>
                {gosterFeedback && secilen === sec.id && (
                  <span style={{ fontSize: 20 }}>{sec.id === soru.dogru ? "✅" : "❌"}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── SONUÇ EKRANI ──────────────────────────────────────────────────────────────
function SonucEkrani({ sonuc, cocukAdi, yasGrubu, sure, onYeniden }) {
  const { dogru, toplam, iq, yuzdelik, katSonuc, ortTepki } = sonuc;
  const bant = iqBant(iq);
  const ad = cocukAdi || "Çocuğunuz";

  const oneriler = {
    "ÖRÜNTÜ":        "Görsel bulmacalar ve yapbozlarla örüntü tanıma becerisini güçlendirin.",
    "MATRİS":        "Mantık oyunları ve strateji kutudan oyunları öneririz.",
    "SVG-MATRİS":    "Görsel matris ve strateji oyunları analitik düşünceyi destekler.",
    "SINIFLANDIRMA": "Doğa gözlemleri ve gruplandırma etkinlikleri faydalı olacaktır.",
    "DİZİ":          "Sayı oyunları ve matematik tahta oyunları teşvik edilebilir.",
    "UZAMSAL":       "Lego, origami ve 3D yapı setleri uzamsal zekayı destekler.",
    "BELLEK":        "Hafıza kartı oyunları ve tekrarlı okuma bellek gelişimini artırır.",
  };

  const zayifKat = Object.entries(katSonuc)
    .filter(([, v]) => v.toplam > 0 && v.dogru / v.toplam < 0.6)
    .map(([k]) => k);

  const gucluKat = Object.entries(katSonuc)
    .filter(([, v]) => v.toplam > 0 && v.dogru / v.toplam >= 0.8)
    .map(([k]) => k);

  const hizEtiketi = ortTepki < 8000 ? "⚡ Çok Hızlı" : ortTepki < 12000 ? "🏃 Hızlı" : ortTepki < 18000 ? "🚶 Ortalama" : "🐢 Yavaş";
  const hizRenk = ortTepki < 8000 ? "#065F46" : ortTepki < 12000 ? "#0369A1" : ortTepki < 18000 ? "#92400E" : "#9D174D";

  return (
    <div style={s.sayfa}>
      <div style={s.kart}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ fontSize: 48, marginBottom: 4 }}>📊</div>
          <h2 style={{ ...s.baslik, fontSize: 22, marginBottom: 4 }}>Test Tamamlandı</h2>
          <p style={{ color: "#6B7280", fontSize: 14 }}>{ad} için detaylı rapor</p>
        </div>

        {/* IQ Skoru */}
        <div style={{
          background: bant.acik, borderRadius: 16, padding: "20px",
          textAlign: "center", marginBottom: 16, border: `2px solid ${bant.renk}33`
        }}>
          <div style={{ fontSize: 13, color: bant.renk, fontWeight: 600, marginBottom: 4 }}>
            TAHMİNİ ZEKA SKORU
          </div>
          <div style={{ fontSize: 56, fontWeight: 800, color: bant.renk, lineHeight: 1 }}>{iq}</div>
          <div style={{
            display: "inline-block", marginTop: 8, padding: "4px 16px",
            borderRadius: 20, background: bant.renk, color: "#fff", fontSize: 13, fontWeight: 600
          }}>{bant.etiket}</div>
        </div>

        {/* Yüzdelik Dilim */}
        <div style={{
          background: "#F0FDF4", borderRadius: 12, padding: "14px 16px",
          marginBottom: 14, border: "1px solid #86EFAC", textAlign: "center"
        }}>
          <div style={{ fontSize: 13, color: "#065F46", fontWeight: 700, marginBottom: 4 }}>
            📈 Yaş Grubu Yüzdelik Dilimi
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "#065F46" }}>
            %{yuzdelik}
          </div>
          <div style={{ fontSize: 13, color: "#166534" }}>
            100 çocuktan <strong>{yuzdelik}'inden</strong> iyi performans
          </div>
        </div>

        {/* İstatistikler */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 16 }}>
          <StatKart baslik="Doğru" deger={`${dogru}/${toplam}`} renk="#065F46" acik="#D1FAE5" />
          <StatKart baslik="Süre" deger={dakikaStr(sure)} renk="#7C3AED" acik="#EDE9FE" />
          <StatKart baslik="Tepki" deger={hizEtiketi} renk={hizRenk} acik="#F3F4F6" />
        </div>

        {/* Tepki hızı çubuğu */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#6B7280", marginBottom: 4 }}>
            <span>Ortalama tepki: {(ortTepki / 1000).toFixed(1)}sn</span>
            <span style={{ color: hizRenk, fontWeight: 600 }}>{hizEtiketi}</span>
          </div>
          <div style={s.ilerlemeArka}>
            <div style={{
              ...s.ilerlemeDolu,
              width: `${Math.min(100, Math.max(5, 100 - (ortTepki - 3000) / 200))}%`,
              background: hizRenk,
            }} />
          </div>
        </div>

        {/* Kategori Analizi */}
        <h3 style={{ ...s.altBaslik, marginBottom: 10 }}>Kategori Performansı</h3>
        {Object.entries(katSonuc).map(([kat, v]) => {
          const oran = v.toplam > 0 ? Math.round(v.dogru / v.toplam * 100) : 0;
          const info = KATEGORILER[kat] || KATEGORILER["ÖRÜNTÜ"];
          return (
            <div key={kat} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 13, color: "#374151", fontWeight: 500 }}>{info.isim}</span>
                <span style={{ fontSize: 13, color: info.renk, fontWeight: 600 }}>%{oran} ({v.dogru}/{v.toplam})</span>
              </div>
              <div style={s.ilerlemeArka}>
                <div style={{ ...s.ilerlemeDolu, width: `${oran}%`, background: info.renk, transition: "width 0.8s ease" }} />
              </div>
            </div>
          );
        })}

        {/* Güçlü Yönler */}
        {gucluKat.length > 0 && (
          <div style={{ ...s.raporkutu, background: "#D1FAE5", borderLeft: "4px solid #065F46", marginTop: 16 }}>
            <div style={{ fontWeight: 700, color: "#065F46", marginBottom: 6 }}>💪 Güçlü Alanlar</div>
            {gucluKat.map(k => (
              <div key={k} style={{ fontSize: 14, color: "#065F46", marginBottom: 2 }}>
                ✓ {KATEGORILER[k]?.isim || k}
              </div>
            ))}
          </div>
        )}

        {/* Gelişim Önerileri */}
        {zayifKat.length > 0 && (
          <div style={{ ...s.raporkutu, background: "#FEF3C7", borderLeft: "4px solid #92400E", marginTop: 12 }}>
            <div style={{ fontWeight: 700, color: "#92400E", marginBottom: 6 }}>📈 Gelişim Önerileri</div>
            {zayifKat.map(k => (
              <div key={k} style={{ fontSize: 13, color: "#78350F", marginBottom: 6 }}>
                <strong>{KATEGORILER[k]?.isim || k}:</strong> {oneriler[k] || "Pratik egzersizler faydalı olacaktır."}
              </div>
            ))}
          </div>
        )}

        {/* Önemli Not */}
        <div style={{ ...s.raporkutu, background: "#EDE9FE", borderLeft: "4px solid #7C3AED", marginTop: 12 }}>
          <div style={{ fontWeight: 700, color: "#7C3AED", marginBottom: 4 }}>ℹ️ Önemli Not</div>
          <p style={{ fontSize: 13, color: "#5B21B6", margin: 0 }}>
            Bu test yalnızca gelişim rehberi niteliğindedir. Kesin tanı için çocuk psikologu veya gelişim uzmanına başvurmanız önerilir. Sonuçlar {yasGrubu} yaş grubu normlarına göre hesaplanmıştır.
          </p>
        </div>

        <button style={{ ...s.anaButon, marginTop: 24 }} onClick={onYeniden}>
          🔄 Yeni Test Başlat
        </button>
      </div>
    </div>
  );
}

function StatKart({ baslik, deger, renk, acik }) {
  return (
    <div style={{
      background: acik, borderRadius: 12, padding: "10px 6px",
      textAlign: "center", border: `1px solid ${renk}33`
    }}>
      <div style={{ fontSize: 10, color: renk, fontWeight: 600, marginBottom: 2 }}>{baslik}</div>
      <div style={{ fontSize: deger.length > 5 ? 13 : 18, fontWeight: 800, color: renk }}>{deger}</div>
    </div>
  );
}

// ── STILLER ───────────────────────────────────────────────────────────────────
const s = {
  sayfa: {
    minHeight: "100vh", background: "#F9FAFB",
    display: "flex", justifyContent: "center",
    padding: "16px", fontFamily: "'Segoe UI', system-ui, sans-serif",
  },
  kart: {
    background: "#fff", borderRadius: 20, padding: "24px 20px",
    width: "100%", maxWidth: 480, boxSizing: "border-box",
    alignSelf: "flex-start", boxShadow: "0 2px 16px rgba(0,0,0,0.07)",
  },
  baslik: { fontSize: 22, fontWeight: 700, color: "#111827", margin: "0 0 8px" },
  altBaslik: { fontSize: 16, fontWeight: 700, color: "#111827", margin: "0 0 4px" },
  metin: { fontSize: 15, color: "#374151", lineHeight: 1.6, margin: 0 },
  kucukMetin: { fontSize: 12, color: "#9CA3AF", margin: 0 },
  anaButon: {
    width: "100%", padding: "14px", background: "#7C3AED",
    color: "#fff", border: "none", borderRadius: 12, fontSize: 16,
    fontWeight: 700, cursor: "pointer", transition: "opacity 0.2s",
  },
  geriButon: {
    background: "none", border: "none", color: "#7C3AED",
    fontSize: 14, fontWeight: 600, cursor: "pointer", padding: "0 0 16px", display: "block",
  },
  bilgiKutu: {
    background: "#F9FAFB", borderRadius: 12, padding: "4px 16px", marginBottom: 24, border: "1px solid #F3F4F6",
  },
  input: {
    width: "100%", padding: "12px 14px", border: "1.5px solid #E5E7EB",
    borderRadius: 10, fontSize: 15, color: "#111827", outline: "none", boxSizing: "border-box",
  },
  etiket: { display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 },
  yasKart: {
    display: "flex", alignItems: "center", gap: 14, padding: "14px 16px",
    border: "2px solid #E5E7EB", borderRadius: 12, cursor: "pointer", transition: "all 0.15s",
  },
  ilerlemeArka: { height: 6, background: "#F3F4F6", borderRadius: 10, overflow: "hidden", marginBottom: 16 },
  ilerlemeDolu: { height: "100%", borderRadius: 10, transition: "width 0.4s ease" },
  soruKutu: { background: "#F5F3FF", borderRadius: 14, padding: "18px 16px", marginBottom: 18, border: "1px solid #DDD6FE" },
  soruMetin: { fontSize: 16, fontWeight: 600, color: "#3730A3", margin: 0, lineHeight: 1.6, textAlign: "center" },
  secenekkart: {
    display: "flex", alignItems: "center", gap: 12, width: "100%",
    padding: "13px 14px", background: "#fff", border: "1.5px solid #E5E7EB",
    borderRadius: 12, cursor: "pointer", fontSize: 15, textAlign: "left", transition: "all 0.15s",
  },
  secenekHarf: {
    width: 28, height: 28, background: "#F3F4F6", borderRadius: 8,
    display: "flex", alignItems: "center", justifyContent: "center",
    fontWeight: 700, fontSize: 13, color: "#374151", flexShrink: 0,
  },
  raporkutu: { borderRadius: 12, padding: "14px 16px" },
};
