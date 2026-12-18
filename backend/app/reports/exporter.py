from datetime import datetime
from io import BytesIO
from pathlib import Path

from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

LOGO_PATH = Path(__file__).resolve().parents[3] / "frontend" / "public" / "logo.png"
NIRMALA_PATH = Path("C:/Windows/Fonts/Nirmala.ttc")
HAS_TAMIL_FONT = False
if NIRMALA_PATH.exists():
    try:
        pdfmetrics.registerFont(TTFont("Nirmala", str(NIRMALA_PATH), subfontIndex=0))
        pdfmetrics.registerFont(TTFont("Nirmala-Bold", str(NIRMALA_PATH), subfontIndex=1))
        HAS_TAMIL_FONT = True
    except Exception:
        HAS_TAMIL_FONT = False


def export_table_to_excel(
    title: str, headers: list[str], rows: list[list[str]]
) -> BytesIO:
    wb = Workbook()
    ws = wb.active
    ws.title = title[:31]
    ws.append([title])
    ws.append([])
    ws.append(headers)
    for row in rows:
        ws.append(row)

    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def _draw_header_footer(canvas, doc) -> None:
    canvas.saveState()
    page_w, page_h = landscape(A4)

    # Top navy banner
    canvas.setFillColor(colors.HexColor("#0f172a"))
    canvas.rect(0, page_h - 22 * mm, page_w, 22 * mm, stroke=0, fill=1)

    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 15)
    canvas.drawString(16 * mm, page_h - 11 * mm, "FinanceBook 100")

    canvas.setFillColor(colors.HexColor("#93c5fd"))
    canvas.setFont("Helvetica", 8.5)
    canvas.drawString(16 * mm, page_h - 16.5 * mm, "Daily Finance Collection Management System")

    canvas.setFillColor(colors.HexColor("#cbd5e1"))
    canvas.setFont("Helvetica", 8.5)
    generated = datetime.now().strftime("Generated: %d %b %Y, %I:%M %p")
    canvas.drawRightString(page_w - 16 * mm, page_h - 13 * mm, generated)

    # Footer
    canvas.setStrokeColor(colors.HexColor("#e2e8f0"))
    canvas.setLineWidth(0.5)
    canvas.line(16 * mm, 12 * mm, page_w - 16 * mm, 12 * mm)

    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.setFont("Helvetica", 8)
    canvas.drawString(16 * mm, 7.5 * mm, "Confidential Financial Statement — FinanceBook 100")
    canvas.drawRightString(page_w - 16 * mm, 7.5 * mm, f"Page {doc.page}")

    canvas.restoreState()


def _draw_bw_header_footer(canvas, doc) -> None:
    canvas.saveState()
    page_w, page_h = A4

    # Header: Logo + Brand name left, generated date right
    text_x = 20 * mm
    if LOGO_PATH.exists():
        canvas.drawImage(
            str(LOGO_PATH),
            20 * mm,
            page_h - 21 * mm,
            width=13 * mm,
            height=13 * mm,
            preserveAspectRatio=True,
            mask="auto",
        )
        text_x = 36 * mm

    canvas.setFillColor(colors.HexColor("#122346"))
    canvas.setFont("Helvetica-Bold", 14)
    canvas.drawString(text_x, page_h - 13.5 * mm, "Sri Seyon Finance")

    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.setFont("Helvetica", 8.5)
    canvas.drawString(text_x, page_h - 18.5 * mm, "Daily Finance Collection System")

    canvas.setFillColor(colors.HexColor("#334155"))
    canvas.setFont("Helvetica", 9.5)
    gen_str = datetime.now().strftime("Generated: %d %b %Y")
    canvas.drawRightString(page_w - 20 * mm, page_h - 15 * mm, gen_str)

    # Accent divider line
    canvas.setStrokeColor(colors.HexColor("#c59b43"))
    canvas.setLineWidth(1.2)
    canvas.line(20 * mm, page_h - 23 * mm, page_w - 20 * mm, page_h - 23 * mm)

    # Footer: Quote left, page number right
    canvas.setStrokeColor(colors.HexColor("#cbd5e1"))
    canvas.setLineWidth(0.6)
    canvas.line(20 * mm, 18 * mm, page_w - 20 * mm, 18 * mm)
    canvas.setFillColor(colors.HexColor("#475569"))
    canvas.setFont("Helvetica-Oblique", 9)
    canvas.drawString(
        20 * mm,
        12.5 * mm,
        "Thanks to you — We value your trust and timely partnership.",
    )
    canvas.setFont("Helvetica", 9)
    canvas.drawRightString(page_w - 20 * mm, 12.5 * mm, f"Page {doc.page}")

    canvas.restoreState()


def export_table_to_pdf(
    title: str,
    headers: list[str],
    rows: list[list[str]],
    summary_cards: list[tuple[str, str]] | None = None,
    lang: str = "en",
) -> BytesIO:
    buf = BytesIO()
    styles = getSampleStyleSheet()
    use_ta = lang == "ta" and HAS_TAMIL_FONT
    base_font = "Nirmala" if use_ta else "Helvetica"
    bold_font = "Nirmala-Bold" if use_ta else "Helvetica-Bold"

    if summary_cards and not headers:
        doc = SimpleDocTemplate(
            buf,
            pagesize=A4,
            leftMargin=20 * mm,
            rightMargin=20 * mm,
            topMargin=30 * mm,
            bottomMargin=24 * mm,
        )
        title_style = ParagraphStyle(
            "StatementTitle",
            parent=styles["Normal"],
            fontName=bold_font,
            fontSize=14,
            leading=19,
            textColor=colors.HexColor("#122346"),
            spaceAfter=12,
        )
        col_style = ParagraphStyle(
            "StatementCol",
            parent=styles["Normal"],
            fontName=base_font,
            fontSize=10.5,
            leading=18,
            textColor=colors.HexColor("#1e293b"),
        )

        mid = (len(summary_cards) + 1) // 2
        left_items = summary_cards[:mid]
        right_items = summary_cards[mid:]

        left_html = "<br/>".join(f"<b>{k}:</b> {v}" for k, v in left_items)
        right_html = "<br/>".join(f"<b>{k}:</b> {v}" for k, v in right_items)

        layout_table = Table(
            [[Paragraph(left_html, col_style), Paragraph(right_html, col_style)]],
            colWidths=[doc.width / 2, doc.width / 2],
        )
        layout_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
                    ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#cbd5e1")),
                    ("LINEBEFORE", (1, 0), (1, -1), 0.5, colors.HexColor("#e2e8f0")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 12),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                    ("TOPPADDING", (0, 0), (-1, -1), 12),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                ]
            )
        )

        elements = [
            Paragraph(title, title_style),
            Spacer(1, 6),
            layout_table,
        ]
        doc.build(
            elements,
            onFirstPage=_draw_bw_header_footer,
            onLaterPages=_draw_bw_header_footer,
        )
        buf.seek(0)
        return buf

    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=28 * mm,
        bottomMargin=18 * mm,
    )
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=4,
    )
    meta_style = ParagraphStyle(
        "ReportMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=12,
        leading=16,
        textColor=colors.HexColor("#475569"),
        spaceAfter=12,
    )

    elements = [
        Paragraph(title, title_style),
        Paragraph(
            f"Generated Statement • {len(rows)} record(s)" if rows else "Customer Loan & Repayment Statement",
            meta_style,
        ),
        Spacer(1, 6),
    ]

    if summary_cards:
        section_style = ParagraphStyle(
            "SectionHeading",
            parent=styles["Heading3"],
            fontName="Helvetica-Bold",
            fontSize=14,
            leading=18,
            textColor=colors.HexColor("#1e3a8a"),
            spaceAfter=8,
        )
        elements.append(Paragraph("Customer & Loan Summary", section_style))

        card_rows: list[list[Paragraph]] = []
        row_buf: list[Paragraph] = []
        card_style = ParagraphStyle(
            "CardCell",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=12,
            leading=16,
            textColor=colors.HexColor("#0f172a"),
        )
        for label, val in summary_cards:
            row_buf.append(
                Paragraph(
                    f"<font color='#64748b' size='10'>{label}</font><br/><b>{val}</b>",
                    card_style,
                )
            )
            if len(row_buf) == 2:
                card_rows.append(row_buf)
                row_buf = []
        if row_buf:
            while len(row_buf) < 2:
                row_buf.append(Paragraph("", card_style))
            card_rows.append(row_buf)

        summary_table = Table(card_rows, colWidths=[doc.width / 2] * 2)
        summary_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
                    ("BOX", (0, 0), (-1, -1), 1.0, colors.HexColor("#1e3a8a")),
                    ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 10),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
                    ("LEFTPADDING", (0, 0), (-1, -1), 12),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ]
            )
        )
        elements.append(summary_table)
        elements.append(Spacer(1, 14))

    if headers:
        col_count = max(1, len(headers))
        col_width = doc.width / col_count
        table_data = [headers] + (
            rows if rows else [["No records found"] + [""] * (len(headers) - 1)]
        )

        table = Table(table_data, colWidths=[col_width] * col_count, repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 9),
                    ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
                    ("FONTSIZE", (0, 1), (-1, -1), 8.5),
                    ("TEXTCOLOR", (0, 1), (-1, -1), colors.HexColor("#1e293b")),
                    ("LINEBELOW", (0, 0), (-1, 0), 1.2, colors.HexColor("#1e40af")),
                    ("LINEBELOW", (0, 1), (-1, -1), 0.4, colors.HexColor("#e2e8f0")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        elements.append(table)
    doc.build(elements, onFirstPage=_draw_header_footer, onLaterPages=_draw_header_footer)
    buf.seek(0)
    return buf


def generate_noc_pdf(
    *,
    customer_name: str,
    customer_code: str,
    mobile_number: str,
    address: str,
    loan_code: str,
    approved_amount: str,
    disbursement_date: str,
    closed_date: str,
    lang: str = "en",
) -> BytesIO:
    """Generate a premium Sri Seyon Finance Loan Closure / No Due Certificate PDF."""
    use_ta = lang == "ta" and HAS_TAMIL_FONT
    noc_font = "Nirmala" if use_ta else "Times-Roman"
    noc_bold = "Nirmala-Bold" if use_ta else "Times-Bold"
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=22 * mm,
        rightMargin=22 * mm,
        topMargin=24 * mm,
        bottomMargin=22 * mm,
    )
    styles = getSampleStyleSheet()

    def _draw_cert_frame(canvas, _doc) -> None:
        canvas.saveState()
        w, h = A4
        # Outer Navy border
        canvas.setStrokeColor(colors.HexColor("#14284B"))
        canvas.setLineWidth(2.5)
        canvas.rect(12 * mm, 12 * mm, w - 24 * mm, h - 24 * mm)
        # Inner Gold border
        canvas.setStrokeColor(colors.HexColor("#C8A24B"))
        canvas.setLineWidth(1.0)
        canvas.rect(15 * mm, 15 * mm, w - 30 * mm, h - 30 * mm)
        canvas.restoreState()

    brand_style = ParagraphStyle(
        "NocBrand",
        parent=styles["Normal"],
        fontName=noc_bold,
        fontSize=20,
        leading=24,
        alignment=1,
        textColor=colors.HexColor("#14284B"),
        spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        "NocSub",
        parent=styles["Normal"],
        fontName=noc_bold,
        fontSize=12,
        leading=16,
        alignment=1,
        textColor=colors.HexColor("#C8A24B"),
        spaceAfter=18,
    )
    body_style = ParagraphStyle(
        "NocBody",
        parent=styles["Normal"],
        fontName=noc_font,
        fontSize=12,
        leading=20,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=14,
    )
    sign_style = ParagraphStyle(
        "NocSign",
        parent=styles["Normal"],
        fontName=noc_bold,
        fontSize=11,
        leading=15,
        alignment=2,
        textColor=colors.HexColor("#14284B"),
    )

    details_data = [
        ["வாடிக்கையாளர் பெயர்" if use_ta else "Customer Name", f"{customer_name} ({customer_code})"],
        ["கைபேசி எண்" if use_ta else "Mobile Number", mobile_number],
        ["முகவரி" if use_ta else "Address", address],
        ["கடன் கணக்கு எண்" if use_ta else "Loan Account ID", loan_code],
        ["அனுமதிக்கப்பட்ட கடன் தொகை" if use_ta else "Approved Loan Amount", f"Rs. {approved_amount}"],
        ["வழங்கிய தேதி" if use_ta else "Disbursement Date", disbursement_date],
        ["கடன் முடிந்த தேதி" if use_ta else "Loan Closure Date", closed_date],
        ["மீதி நிலுவை" if use_ta else "Outstanding Balance", "Rs. 0.00 (NIL)"],
    ]
    details_table = Table(details_data, colWidths=[doc.width * 0.42, doc.width * 0.58])
    details_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f8fafc")),
                ("FONTNAME", (0, 0), (0, -1), noc_bold),
                ("FONTNAME", (1, 0), (1, -1), noc_font),
                ("FONTSIZE", (0, 0), (-1, -1), 11),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0f172a")),
                ("BOX", (0, 0), (-1, -1), 0.8, colors.HexColor("#14284B")),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )

    elements = []
    if LOGO_PATH.exists():
        logo_img = Image(str(LOGO_PATH), width=22 * mm, height=22 * mm, kind="proportional")
        logo_img.hAlign = "CENTER"
        elements.extend([logo_img, Spacer(1, 6)])
    else:
        elements.append(Spacer(1, 10))
    elements.extend([
        Paragraph("SRI SEYON FINANCE", brand_style),
        Paragraph("NO DUE &amp; LOAN CLOSURE CERTIFICATE", sub_style),
        Paragraph(
            f"Date: <b>{datetime.now().strftime('%d %b %Y')}</b>",
            body_style,
        ),
        Paragraph(
            f"This is to certify that <b>{customer_name}</b> ({customer_code}) has "
            f"successfully repaid the entire loan amount of <b>Rs. {approved_amount}</b> "
            f"under Loan Account <b>{loan_code}</b>. As of the closure date, there are "
            f"<b>NO DUES</b> pending against this loan account.",
            body_style,
        ),
        Spacer(1, 6),
        details_table,
        Spacer(1, 28),
        Paragraph("For Sri Seyon Finance<br/><br/>Authorized Signatory", sign_style),
    ])

    doc.build(elements, onFirstPage=_draw_cert_frame, onLaterPages=_draw_cert_frame)
    buf.seek(0)
    return buf
