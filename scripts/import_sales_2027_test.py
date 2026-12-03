import unittest
from pathlib import Path
from unittest.mock import patch

from import_sales_2027 import AREAS, cancellations, expand_lots, money, workbook_rows


def cells(**values):
    return {key: {"value": str(value), "cell_type": "n" if isinstance(value, int) else "s"}
            for key, value in values.items()}


class SalesImportTest(unittest.TestCase):
    def test_inclusive_ranges_and_disjoint_lots(self):
        self.assertEqual(expand_lots("37 a 51 / 106–120"), list(range(37, 52)) + list(range(106, 121)))
        self.assertEqual(expand_lots("09 e 10"), [9, 10])
        for text in ("2 a 1", "2 / 2", "09 e café"):
            with self.assertRaises(ValueError):
                expand_lots(text)

    def test_money_keeps_centavos_and_zero(self):
        self.assertEqual(money("R$ 1,02".split()[1]), 102)
        self.assertEqual(money("5997.340000000001"), 599734)
        self.assertEqual(money("0"), 0)
        self.assertIsNone(money(None))

    @patch("import_sales_2027.read_ooxml")
    def test_named_headers_cancellation_ambiguous_cnpj_and_blank_buyer(self, read):
        sheets = {
            name: [(5, cells(B="CONTRATO", C="RAZÃO SOCIAL", D="FANTASIA",
                             L="LOTE" if area == "exterior" else "MÓDULO", I="VALOR ORÇADO",
                             J="VALOR DO ESPAÇO", H="TOTAL CONTRATO", N="MONTAG. BÁSICA",
                             Q="CNPJ identificado", R="Conferência cadastral", S="CNPJ para conferência"))]
            for name, area in AREAS.items()
        }
        sheets["Contr Cancelados"] = [(3, cells(E="Nº CONTR.", C="EXPOSITOR", D="VALOR CONTRATO")),
                                      (8, cells(E="03/2027", C="Expositor cancelado", D=250))]
        sheets["Pav. 03"].append((7, cells(A=17, B="03/2027", C="Expositor cancelado", L="5 e 6",
                                           I=300, J=200, H=250, N=50)))
        sheets["Área Externa"] += [
            (8, cells(B="04/2027", C="Filial em conferência", L="03", I=100, J=0, H=50,
                      Q="11222333000181", R="Identificado por cadastro", S="11222333000181")),
            (9, cells(B="05/2027", L=69, I=100, J=100, H=100)),
        ]
        read.side_effect = lambda _, name: (name, sheets[name])
        path = Path("test.xlsx")
        indoor, outside = workbook_rows(path, 2027, cancellations(path))
        self.assertEqual(indoor["lots"], [5, 6])
        self.assertEqual(indoor["fees"], {"montagem_basica": 5000})
        self.assertEqual(indoor["issues"], ["referencia_na_aba_de_cancelamentos"])
        self.assertEqual(outside["sold_cents"], 0)
        self.assertEqual(outside["total_cents"], 5000)
        self.assertIsNone(outside["tax_candidate"])


if __name__ == "__main__":
    unittest.main()
