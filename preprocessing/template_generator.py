"""Generate the Big Mart Excel upload template (headers & field guide only; zero synthetic rows)."""

from pathlib import Path
import openpyxl
from openpyxl.styles import Font, PatternFill

from config import BIGMART_UPLOAD_TEMPLATE_XLSX

BIGMART_TEMPLATE_COLUMNS = [
    "Item_Identifier",
    "Item_Weight",
    "Item_Fat_Content",
    "Item_Visibility",
    "Item_Type",
    "Item_MRP",
    "Outlet_Identifier",
    "Outlet_Establishment_Year",
    "Outlet_Size",
    "Outlet_Location_Type",
    "Outlet_Type",
    "Item_Outlet_Sales",
]

BIGMART_FIELD_GUIDE = [
    ("Item_Identifier", "Required", "Unique SKU code (e.g., FDA15, DRC01, NCD19)."),
    ("Item_Weight", "Optional (float)", "Item weight; leave blank if unknown (do not invent values)."),
    ("Item_Fat_Content", "Recommended", "Low Fat, Regular, LF, reg, or low fat."),
    ("Item_Visibility", "Required (float >= 0)", "Allocated display area proportion (0.0 to 1.0)."),
    ("Item_Type", "Required", "Product category (e.g., Dairy, Soft Drinks, Snack Foods)."),
    ("Item_MRP", "Required (float > 0)", "Maximum Retail Price. Not treated as a verified selling price."),
    ("Outlet_Identifier", "Required", "Outlet code (e.g., OUT049, OUT027)."),
    ("Outlet_Establishment_Year", "Optional (int)", "Store opening year (not a sales transaction date)."),
    ("Outlet_Size", "Optional", "Small, Medium, High, or blank if unavailable."),
    ("Outlet_Location_Type", "Recommended", "Tier 1, Tier 2, or Tier 3."),
    ("Outlet_Type", "Recommended", "Grocery Store, Supermarket Type1, Type2, or Type3."),
    ("Item_Outlet_Sales", "Required (float >= 0)", "Recorded historical item sales at that outlet."),
]


def create_bigmart_upload_template(output_path: Path = BIGMART_UPLOAD_TEMPLATE_XLSX) -> Path:
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "BigMart_Outlet_Data"
    header_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)

    ws.append(BIGMART_TEMPLATE_COLUMNS)
    for col_idx, col_name in enumerate(BIGMART_TEMPLATE_COLUMNS, start=1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        ws.column_dimensions[openpyxl.utils.get_column_letter(col_idx)].width = max(len(col_name) + 5, 18)

    ws_guide = wb.create_sheet(title="Field_Guide")
    ws_guide.append(["Column Name", "Requirement", "Description & Validation Policy"])
    for col_idx in range(1, 4):
        c = ws_guide.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font
    for row in BIGMART_FIELD_GUIDE:
        ws_guide.append(list(row))
    ws_guide.column_dimensions["A"].width = 28
    ws_guide.column_dimensions["B"].width = 24
    ws_guide.column_dimensions["C"].width = 76

    wb.save(output_path)
    return output_path


if __name__ == "__main__":
    p = create_bigmart_upload_template()
    print("Created Big Mart upload template:", p)
