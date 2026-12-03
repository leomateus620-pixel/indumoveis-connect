#!/usr/bin/env python3
"""Prepare Indumóveis sales on the administrative host. Outputs stay private."""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import unicodedata

from import_companies_2025 import _text, normalize_document, parse_decimal, read_ooxml


AREAS = {f"Pav. {n:02}": f"p{n}" for n in (1, 3, 8, 12, 13, 14)}
AREAS["Área Externa"] = "exterior"
FEES = {
    "DESPESA FINAN.": "financeira",
    "TAXA LIC E LOCAL.": "licenca_localizacao",
    "TAXA PPCI": "ppci",
    "MONTAG. BÁSICA": "montagem_basica",
}
CONTRACT = re.compile(r"(\d{1,8})\s*/\s*(20\d{2})\Z")


def normalize(value):
    return " ".join("".join(c for c in unicodedata.normalize("NFD", value or "")
                            if not unicodedata.combining(c)).upper().split())


def expand_lots(value):
    parts = re.split(r"\s*[/,;]\s*|\s+e\s+", value.strip(), flags=re.I)
    numbers = []
    for part in parts:
        match = re.fullmatch(r"(\d{1,3})(?:\s*(?:a|[-–—])\s*(\d{1,3}))?", part, re.I)
        if not match:
            raise ValueError("Identificador de lote não reconhecido")
        first = int(match[1])
        last = int(match[2] or first)
        if first < 1 or last < first:
            raise ValueError("Intervalo de lotes inválido")
        numbers.extend(range(first, last + 1))
    if len(set(numbers)) != len(numbers):
        raise ValueError("Identificadores repetidos na mesma linha")
    return sorted(numbers)


def money(value):
    if value is None:
        return None
    exact = Decimal(parse_decimal(value)) * 100
    rounded = exact.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if abs(exact - rounded) > Decimal("0.00001"):
        raise ValueError("Valor monetário tem uma fração de centavo sem regra de arredondamento")
    return int(rounded)


def table(path, name, required):
    _, rows = read_ooxml(path, name)
    for index, (_, cells) in enumerate(rows):
        columns = defaultdict(list)
        for col, cell in cells.items():
            columns[normalize(_text(cell))].append(col)
        if all(len(columns[normalize(key)]) == 1 for key in required):
            headers = {k: v[0] for k, v in columns.items() if k and len(v) == 1}
            if name == "Pav. 08" and len(columns["M²"]) == 2:
                headers["M²"], headers["M² FECHADO"] = columns["M²"]
            return rows[index + 1:], headers
    raise ValueError(f"Cabeçalho esperado ausente na aba {name}")


def cells_as_evidence(cells):
    return {key: cell for key, cell in cells.items() if cell["value"] is not None}


def contract_key(value):
    match = CONTRACT.fullmatch(value or "")
    return f"{int(match[1]):02}/{match[2]}" if match else None


def cancellations(path):
    rows, columns = table(path, "Contr Cancelados", ("Nº CONTR.", "EXPOSITOR", "VALOR CONTRATO"))
    evidence = {}
    for number, cells in rows:
        reference = _text(cells.get(columns[normalize("Nº CONTR.")]))
        buyer = _text(cells.get(columns["EXPOSITOR"]))
        if reference or buyer:
            evidence[number] = (reference, buyer, cells_as_evidence(cells))
    return evidence


def workbook_rows(path, year, cancelled):
    prepared = []
    for sheet, area in AREAS.items():
        lot_header = "LOTE" if area == "exterior" else "MÓDULO"
        required = ("CONTRATO", "RAZÃO SOCIAL", "FANTASIA", lot_header, "VALOR ORÇADO",
                    "VALOR DO ESPAÇO", "TOTAL CONTRATO")
        rows, columns = table(path, sheet, required)
        for number, cells in rows:
            def value(header):
                return _text(cells.get(columns.get(normalize(header))))

            name, trade, lots_text = value("RAZÃO SOCIAL"), value("FANTASIA"), value(lot_header)
            if not name or not lots_text:
                continue
            reference = value("CONTRATO")
            key = contract_key(reference)
            historical = bool(key and not key.endswith(f"/{year}"))
            if not key and area != "p8" and value("TOTAL CONTRATO") is None:
                continue
            reasons = []
            try:
                lots = expand_lots(lots_text.split(" - ", 1)[0] if historical else lots_text)
            except ValueError:
                lots = []
                reasons.append("identificador_de_lote")
            quoted = money(value("VALOR ORÇADO"))
            sold = money(value("VALOR DO ESPAÇO"))
            total = money(value("TOTAL CONTRATO"))
            fees = {key: amount for head, key in FEES.items()
                    if (amount := money(value(head))) is not None}
            if historical:
                reasons.append("referencia_historica")
            elif area == "p8" and (key is None or sold is None):
                reasons.append("ocupacao_a_confirmar")
            elif key is None or sold is None or total is None:
                reasons.append("contrato_ou_valor_ausente")
            for cancelled_ref, cancelled_buyer, _ in cancelled.values():
                if ((key and contract_key(cancelled_ref) == key)
                        or (cancelled_ref and cancelled_ref == reference)
                        or (cancelled_buyer and normalize(cancelled_buyer) in {normalize(name), normalize(trade)})):
                    reasons.append("referencia_na_aba_de_cancelamentos")
                    break

            identified = cells.get(columns.get(normalize("CNPJ identificado")))
            document = normalize_document(_text(identified), bool(identified and identified["cell_type"] == "n"))
            confirmation = value("Conferência cadastral")
            review = value("CNPJ para conferência")
            candidate = (document["normalized"] if normalize(confirmation) == "IDENTIFICADO POR CADASTRO"
                         and not review else None)
            unit = value("VALOR M²")
            note = value("Observação cadastral")
            area_text = value("M² FECHADO")
            prepared.append({
                "sheet": sheet, "row": number, "area": area, "kind":
                    "history" if historical else "occupancy" if area == "p8" and sold is None else "sale",
                "reference": reference, "contract_key": key, "lot_text": lots_text, "lots": lots,
                "buyer": name, "trade_name": trade, "area_closed": parse_decimal(area_text),
                "area_listed": parse_decimal(value("M²")),
                "quoted_cents": quoted, "sold_cents": sold, "total_cents": total, "fees": fees,
                "unit_cents": money(unit) if area == "exterior" else None,
                "payment_text": value("PGTO") or value("PAGAMENTO"),
                "tax_candidate": candidate, "tax_review": review, "tax_status": confirmation,
                "party_type": "individual" if document["type"] == "cpf" or "PESSOA FISICA" in normalize(note) else None,
                "nature": unit if area == "p1" and unit and not re.match(r"^\d", unit) else None,
                "issues": reasons, "raw": cells_as_evidence(cells),
            })
    return prepared


def pavilion_eight_collective(path, rows):
    _, summary = read_ooxml(path, "Resumo")
    matches = [(number, cells) for number, cells in summary
               if any(normalize(_text(cell)) == "PAVILHAO 08" for cell in cells.values())]
    occupancies = [row for row in rows if row["kind"] == "occupancy" and row["area"] == "p8"]
    if len(matches) != 1 or not occupancies or any(row["issues"] != ["ocupacao_a_confirmar"] for row in occupancies):
        raise ValueError("O resumo e as ocupações do P08 precisam de conferência")
    number, cells = matches[0]
    # Resumo has its own header. Use its aggregate as a cross-check of the source lines.
    summary_rows, headers = table(path, "Resumo", ("ÁREA", "VALOR ORÇADO", "VALOR CONTRATADO", "TOTAL ESPAÇO"))
    if number not in {row for row, _ in summary_rows}:
        raise ValueError("A referência do P08 não pertence ao quadro de resumo")
    buyer = _text(cells.get(headers["VALOR CONTRATADO"]))
    full_value = money(_text(cells.get(headers["VALOR ORCADO"])))
    closed_area = sum(Decimal(row["area_closed"]) for row in occupancies)
    if (not buyer or full_value != sum(row["quoted_cents"] for row in occupancies)
            or closed_area != Decimal(parse_decimal(_text(cells.get(headers["TOTAL ESPACO"]))))):
        raise ValueError("O valor integral do P08 diverge no resumo")
    return {
        "sheet": "Resumo", "row": number, "area": "p8", "kind": "collective",
        "buyer": buyer, "trade_name": buyer, "reference": None, "contract_key": None,
        "lot_text": "Pavilhão 08 · ocupações informadas", "lots": [row["lots"][0] for row in occupancies],
        "area_closed": str(closed_area), "quoted_cents": full_value, "sold_cents": full_value,
        "total_cents": full_value, "fees": {}, "issues": [], "raw": cells_as_evidence(cells),
        "occupancies": [{"row": row["row"], "area": row["area_closed"], "buyer": row["buyer"],
                         "trade_name": row["trade_name"], "source_code": row["lot_text"]} for row in occupancies],
    }


def prepare(enriched, original, year=2027, confirm_p8_collective=False):
    cancelled = cancellations(enriched)
    rows = workbook_rows(enriched, year, cancelled)
    if original:
        originals = workbook_rows(original, year, cancellations(original))
        # Compare the business content as a multiset so row ordering is immaterial.
        fields = ("sheet", "kind", "reference", "lot_text", "buyer", "trade_name", "area_closed",
                  "quoted_cents", "sold_cents", "total_cents", "fees", "unit_cents", "payment_text", "issues")
        def content(row):
            return json.dumps([row[key] for key in fields], ensure_ascii=False, sort_keys=True)
        unmatched = Counter(map(content, originals))
        for row in rows:
            key = content(row)
            if unmatched[key]:
                unmatched[key] -= 1
            else:
                row["issues"].append("diferenca_entre_as_planilhas")
        extras = Counter(key for key, count in unmatched.items() for _ in range(count))
        for row in originals:
            key = content(row)
            if extras[key]:
                row["sheet"] += " (controle original)"
                row["issues"].append("linha_apenas_no_controle_original")
                rows.append(row)
                extras[key] -= 1

    sales = [row for row in rows if row["kind"] == "sale"]
    refs = Counter(row["contract_key"] for row in sales if row["contract_key"])
    stock = Counter((row["area"], lot) for row in sales for lot in row["lots"])
    for row in sales:
        if row["contract_key"] and refs[row["contract_key"]] > 1:
            row["issues"].append("numero_de_contrato_repetido")
        if any(stock[row["area"], lot] > 1 for lot in row["lots"]):
            row["issues"].append("lote_repetido_na_origem")

    if confirm_p8_collective:
        rows.append(pavilion_eight_collective(enriched, rows))

    raw_summary = []
    for area in AREAS.values():
        subset = [row for row in rows if row["area"] == area]
        for kind in ("sale", "collective", "occupancy", "history"):
            picked = [row for row in subset if row["kind"] == kind]
            if picked:
                raw_summary.append({
                    "area": area, "kind": kind, "rows": len(picked),
                    "lots": sum(len(row["lots"]) for row in picked),
                    **{field: sum(row[field] or 0 for row in picked)
                       for field in ("quoted_cents", "sold_cents", "total_cents")},
                    "source_issues": dict(Counter(reason for row in picked for reason in row["issues"])),
                })
    return {
        "year": year, "file_sha256": sha256(enriched.read_bytes()).hexdigest(),
        "original_sha256": sha256(original.read_bytes()).hexdigest() if original else None,
        "p8_collective_confirmed": confirm_p8_collective, "rows": rows,
    }, raw_summary


def private_json(path, value):
    temp = path.with_suffix(path.suffix + ".tmp")
    with open(temp, "w", encoding="utf-8", opener=lambda name, flags: os.open(name, flags, 0o600)) as output:
        json.dump(value, output, ensure_ascii=False, indent=2)
        output.write("\n")
    temp.chmod(0o600)
    temp.replace(path)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("workbook", type=Path)
    args.add_argument("--original", type=Path)
    args.add_argument("--confirm-p8-collective", action="store_true")
    args.add_argument("--out", type=Path, default=Path("artifacts/import-sales-2027.local"))
    options = args.parse_args()
    try:
        payload, summary = prepare(options.workbook, options.original, confirm_p8_collective=options.confirm_p8_collective)
    except (ValueError, OSError, ArithmeticError):
        args.exit(1, "Falha na leitura ou no tipo de uma célula. Revise os anexos em ambiente privado.\n")
    options.out.mkdir(mode=0o700, parents=True, exist_ok=True)
    private_json(options.out / "sales-source.json", payload)
    private_json(options.out / "source-totals.json", summary)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
