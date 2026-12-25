export type GeneratedProductType =
  | "SOP"
  | "Template"
  | "Database"
  | "Kalkulator"
  | "Studi Kasus"
  | "Cheat Sheet";

export interface GeneratedProduct {
  title: string;
  product_type: GeneratedProductType;
  description: string;
  sections: Array<{ heading: string; content: string }>;
}

const PRODUCT_TYPES: GeneratedProductType[] = [
  "SOP",
  "Template",
  "Database",
  "Kalkulator",
  "Studi Kasus",
  "Cheat Sheet",
];

export async function generateDailyProducts(apiKey: string, date: string): Promise<GeneratedProduct[]> {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{
          text: "Kamu adalah tim produksi produk digital berbahasa Indonesia. Buat produk orisinal dan praktis; jangan menyalin merek, karya, atau teks berhak cipta. Jangan mengarang data atau klaim faktual. Buat draft yang jelas, bernilai, bisa dipakai, dan dapat diperiksa manusia. Hindari ide yang sama dalam satu batch.",
        }],
      },
      contents: [{
        role: "user",
        parts: [{
          text: `Buat tepat 3 draft produk digital berbeda untuk tanggal ${date}. Pilih jenis hanya dari: ${PRODUCT_TYPES.join(", ")}. Tiap produk harus berisi minimal 5 bagian substantif; jelaskan langkah dan contoh praktis.`,
        }],
      }],
      generationConfig: {
        temperature: 0.8,
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            products: {
              type: "ARRAY",
              minItems: 3,
              maxItems: 3,
              items: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING" },
                  product_type: { type: "STRING", enum: PRODUCT_TYPES },
                  description: { type: "STRING" },
                  sections: {
                    type: "ARRAY",
                    minItems: 5,
                    items: {
                      type: "OBJECT",
                      properties: {
                        heading: { type: "STRING" },
                        content: { type: "STRING" },
                      },
                      required: ["heading", "content"],
                    },
                  },
                },
                required: ["title", "product_type", "description", "sections"],
              },
            },
          },
          required: ["products"],
        },
      },
    }),
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const details = typeof payload === "object" && payload !== null && "error" in payload
      ? JSON.stringify(payload.error)
      : `HTTP ${response.status}`;
    throw new Error(`Gemini request failed: ${details}`);
  }

  const text = getCandidateText(payload);
  let decoded: unknown;
  try {
    decoded = JSON.parse(text);
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }

  if (!isRecord(decoded) || !Array.isArray(decoded.products) || decoded.products.length !== 3) {
    throw new Error("Gemini did not return exactly three products.");
  }

  return decoded.products.map((product, index) => validateProduct(product, index));
}

function getCandidateText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) {
    throw new Error("Gemini response is missing candidates.");
  }
  const candidate = payload.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) {
    throw new Error("Gemini response is missing generated content.");
  }
  const text = candidate.content.parts
    .filter(isRecord)
    .map((part) => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned empty content.");
  return text;
}

function validateProduct(value: unknown, index: number): GeneratedProduct {
  if (!isRecord(value)) throw new Error(`Generated product ${index + 1} is invalid.`);
  const { title, product_type, description, sections } = value;
  if (typeof title !== "string" || !title.trim() || title.length > 100) {
    throw new Error(`Generated product ${index + 1} has an invalid title.`);
  }
  if (typeof product_type !== "string" || !PRODUCT_TYPES.includes(product_type as GeneratedProductType)) {
    throw new Error(`Generated product ${index + 1} has an unsupported type.`);
  }
  if (typeof description !== "string" || !description.trim() || description.length > 1200) {
    throw new Error(`Generated product ${index + 1} has an invalid description.`);
  }
  if (!Array.isArray(sections) || sections.length < 5) {
    throw new Error(`Generated product ${index + 1} needs at least five sections.`);
  }

  const validSections = sections.map((section) => {
    if (!isRecord(section) || typeof section.heading !== "string" || typeof section.content !== "string") {
      throw new Error(`Generated product ${index + 1} has an invalid section.`);
    }
    if (!section.heading.trim() || !section.content.trim()) {
      throw new Error(`Generated product ${index + 1} has an empty section.`);
    }
    return { heading: section.heading.trim(), content: section.content.trim() };
  });

  return {
    title: title.trim(),
    product_type: product_type as GeneratedProductType,
    description: description.trim(),
    sections: validSections,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function createProductPdf(product: GeneratedProduct): Uint8Array {
  const textLines = [
    product.title,
    product.product_type,
    "",
    product.description,
    "",
    ...product.sections.flatMap((section) => [`## ${section.heading}`, ...section.content.split(/\r?\n/), ""]),
  ];
  const lines = textLines.flatMap((line) => wrapLine(line));
  const pages: string[][] = [];
  for (let index = 0; index < lines.length; index += 52) {
    pages.push(lines.slice(index, index + 52));
  }
  if (!pages.length) pages.push(["Draft produk JOY"]);

  const objects: string[] = [];
  const pageRefs = pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ");
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";

  pages.forEach((pageLines, index) => {
    const pageId = 4 + index * 2;
    const contentId = pageId + 1;
    const content = [
      "BT",
      "/F1 11 Tf",
      "14 TL",
      "50 790 Td",
      ...pageLines.map((line) => `(${escapePdf(toAscii(line))}) Tj\nT*`),
      "ET",
    ].join("\n");
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export function createProductCoverSvg(product: GeneratedProduct): string {
  const titleLines = wrapLine(product.title, 26).slice(0, 3);
  const titleSvg = titleLines.map((line, index) =>
    `<text x="56" y="${230 + index * 58}" fill="#E8E2D6" font-size="38" font-weight="700">${escapeXml(line)}</text>`
  ).join("");
  const description = wrapLine(product.description, 48).slice(0, 3);
  const descriptionSvg = description.map((line, index) =>
    `<text x="58" y="${480 + index * 28}" fill="#A9A49A" font-size="17">${escapeXml(line)}</text>`
  ).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600"><rect width="1200" height="1600" fill="#16181D"/><rect x="44" y="44" width="1112" height="1512" rx="28" fill="#21252E" stroke="#3A3F49" stroke-width="3"/><rect x="58" y="130" width="112" height="8" rx="4" fill="#C2924A"/><text x="58" y="105" fill="#C2924A" font-size="22" letter-spacing="5">JOY CORPORATION</text>${titleSvg}<text x="58" y="420" fill="#C2924A" font-size="20" letter-spacing="3">${escapeXml(product.product_type.toUpperCase())}</text>${descriptionSvg}<text x="58" y="1490" fill="#777D86" font-size="18">DRAFT — MENUNGGU QC</text></svg>`;
}

export function productSlug(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "produk-digital";
}

function wrapLine(value: string, width = 84): string[] {
  const normalized = toAscii(value).trim();
  if (!normalized) return [""];
  const words = normalized.split(/\s+/);
  const result: string[] = [];
  let line = "";
  for (const word of words) {
    if (word.length > width) {
      if (line) result.push(line);
      line = "";
      for (let index = 0; index < word.length; index += width) {
        result.push(word.slice(index, index + width));
      }
      continue;
    }
    if (line && `${line} ${word}`.length > width) {
      result.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) result.push(line);
  return result;
}

function toAscii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E]/g, "?");
}

function escapePdf(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character] || character);
}
