import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PageSizes, rgb } from "pdf-lib";
import { formatKzt, toKztCents } from "./money";

export type BankInvoice = {
  number: string;
  contract_number: string;
  case_number: string;
  payer_name: string;
  amount_kzt: string;
  issued_on: string;
  due_on: string;
  payment_details: string;
};

export type BankInvoiceItem = {
  id: string;
  invoice_number: string;
  installment_id: string;
  amount_kzt: string;
  paid_kzt: string;
  issued_on: string;
  valid_for_payment: boolean;
};

export async function renderBankInvoice(invoice: BankInvoice) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Счёт № ${invoice.number}`);
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(path.join(process.cwd(), "public/fonts/pt-serif/regular.ttf")));
  const glyphs = new Set(font.getCharacterSet());
  const ink = rgb(0.12, 0.15, 0.2);
  const muted = rgb(0.30, 0.34, 0.40);
  const margin = 52;
  const width = PageSizes.A4[0] - 2 * margin;
  let page = pdf.addPage(PageSizes.A4);
  let y = page.getHeight() - margin;

  function draw(value: string, size: number, color = ink) {
    const clean = [...value].map((character) => {
      const code = character.codePointAt(0) ?? 0;
      if (character === "\n") return character;
      if (/\s/u.test(character)) return " ";
      return glyphs.has(code) ? character : "?";
    }).join("");
    for (const paragraph of clean.split("\n")) {
      let line = "";
      const drawLine = () => {
        if (y < margin + size) {
          page = pdf.addPage(PageSizes.A4);
          y = page.getHeight() - margin;
        }
        if (line.trim()) page.drawText(line.trimEnd(), { x: margin, y, font, size, color });
        y -= size * 1.5;
        line = "";
      };
      for (const word of paragraph.split(/ +/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) {
          line = candidate;
          continue;
        }
        if (line) drawLine();
        for (const character of word) {
          if (font.widthOfTextAtSize(line + character, size) > width) drawLine();
          line += character;
        }
      }
      drawLine();
    }
  }

  const date = (value: string) => value.split("-").reverse().join(".");
  draw(`Счёт на оплату № ${invoice.number}`, 25);
  draw(`Выставлен ${date(invoice.issued_on)} · Дело № ${invoice.case_number}`, 11, muted);
  y -= 24;
  draw(`К оплате ${formatKzt(toKztCents(invoice.amount_kzt)).replace("₸", "KZT")}`, 20);
  draw(`Срок по графику ${date(invoice.due_on)}`, 11, muted);
  y -= 20;
  draw(`Плательщик: ${invoice.payer_name}`, 11);
  draw(`Договор № ${invoice.contract_number}`, 11);
  draw(`Назначение платежа: оплата по договору № ${invoice.contract_number}, счёт № ${invoice.number}`, 11);
  y -= 20;
  draw("Реквизиты получателя", 15);
  y -= 5;
  draw(invoice.payment_details, 11);
  y -= 16;
  draw("Перед оплатой проверьте текущий остаток в кабинете.", 10, muted);
  draw("Поступление проверяет сотрудник по банковской выписке.", 10, muted);

  return pdf.save();
}
