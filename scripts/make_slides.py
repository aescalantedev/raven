import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1080, 1350
BG_TOP = (11, 12, 16)
BG_BOTTOM = (18, 19, 28)
BORDER_COLOR = (42, 45, 62)
CARD_BG = (22, 24, 35, 230)
TEXT_WHITE = (248, 250, 252)
TEXT_MUTED = (148, 163, 184)
ACCENT_PURPLE = (168, 85, 247)
ACCENT_CYAN = (36, 200, 216)

FONT_PATH_REG = "C:/Windows/Fonts/segoeui.ttf"
FONT_PATH_BOLD = "C:/Windows/Fonts/segoeuib.ttf"

def get_font(size, bold=False):
    path = FONT_PATH_BOLD if bold else FONT_PATH_REG
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()

def create_base_canvas():
    # Vertical gradient
    base = Image.new("RGBA", (W, H), BG_TOP)
    draw = ImageDraw.Draw(base)
    for y in range(H):
        r = int(BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * (y / H))
        g = int(BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * (y / H))
        b = int(BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * (y / H))
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # Ambient glow top right (purple)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    glow_draw.ellipse([W - 350, -150, W + 250, 450], fill=(168, 85, 247, 45))
    glow_draw.ellipse([-200, H - 400, 400, H + 200], fill=(36, 200, 216, 35))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    
    base.alpha_composite(glow)
    return base

def draw_header(canvas, step_text, category, title, subtitle, logo_img=None):
    draw = ImageDraw.Draw(canvas)
    
    # Top branding bar
    if logo_img:
        logo_resized = logo_img.resize((48, 48), Image.Resampling.LANCZOS)
        canvas.paste(logo_resized, (60, 60), logo_resized)
    
    f_brand = get_font(24, bold=True)
    draw.text((120, 68), "RAVEN", fill=TEXT_WHITE, font=f_brand)
    
    # Step badge (top right)
    f_step = get_font(18, bold=True)
    step_w = 90
    step_h = 36
    step_x = W - 60 - step_w
    step_y = 66
    draw.rounded_rectangle([step_x, step_y, step_x + step_w, step_y + step_h], radius=18, fill=(30, 32, 46), outline=(60, 64, 88), width=1)
    draw.text((step_x + 18, step_y + 6), step_text, fill=ACCENT_CYAN, font=f_step)

    # Category Tag
    f_cat = get_font(17, bold=True)
    draw.text((60, 140), category.upper(), fill=ACCENT_PURPLE, font=f_cat)

    # Title
    f_title = get_font(44, bold=True)
    draw.text((60, 172), title, fill=TEXT_WHITE, font=f_title)

    # Subtitle
    f_sub = get_font(21, bold=False)
    draw.text((60, 230), subtitle, fill=TEXT_MUTED, font=f_sub)

def draw_window_mockup(canvas, screenshot_path, top_y=290, target_w=960, target_h=580):
    if not os.path.isfile(screenshot_path):
        return

    scr = Image.open(screenshot_path).convert("RGBA")
    
    # Calculate fit
    scr_ratio = scr.width / scr.height
    box_ratio = target_w / target_h

    if scr_ratio > box_ratio:
        new_w = target_w
        new_h = int(target_w / scr_ratio)
    else:
        new_h = target_h
        new_w = int(target_h * scr_ratio)

    scr_resized = scr.resize((new_w, new_h), Image.Resampling.LANCZOS)

    left_x = (W - new_w) // 2
    actual_top = top_y + (target_h - new_h) // 2

    # Drop shadow
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    s_draw = ImageDraw.Draw(shadow)
    s_draw.rounded_rectangle([left_x - 4, actual_top + 8, left_x + new_w + 4, actual_top + new_h + 20], radius=16, fill=(0, 0, 0, 180))
    shadow = shadow.filter(ImageFilter.GaussianBlur(25))
    canvas.alpha_composite(shadow)

    # Rounded mask for screenshot
    mask = Image.new("L", (new_w, new_h), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle([0, 0, new_w, new_h], radius=14, fill=255)

    canvas.paste(scr_resized, (left_x, actual_top), mask)

    # Outer border
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle([left_x, actual_top, left_x + new_w, actual_top + new_h], radius=14, outline=(70, 75, 105), width=2)
    
    return actual_top + new_h

def draw_feature_cards(canvas, features, start_y=910):
    draw = ImageDraw.Draw(canvas)
    card_w = 300
    card_h = 190
    spacing = 30
    total_w = 3 * card_w + 2 * spacing
    start_x = (W - total_w) // 2

    f_card_title = get_font(21, bold=True)
    f_card_desc = get_font(16, bold=False)

    for i, feat in enumerate(features):
        x = start_x + i * (card_w + spacing)
        y = start_y
        
        # Card background with border
        draw.rounded_rectangle([x, y, x + card_w, y + card_h], radius=16, fill=(20, 22, 32), outline=(50, 54, 76), width=1)
        
        # Colored top bar
        accent = ACCENT_PURPLE if i % 2 == 0 else ACCENT_CYAN
        draw.rounded_rectangle([x + 20, y + 20, x + 50, y + 24], radius=2, fill=accent)
        
        # Title
        draw.text((x + 20, y + 42), feat["title"], fill=TEXT_WHITE, font=f_card_title)
        
        # Multi-line description
        lines = feat["desc"]
        cur_y = y + 78
        for line in lines:
            draw.text((x + 20, cur_y), line, fill=TEXT_MUTED, font=f_card_desc)
            cur_y += 24

def draw_footer(canvas):
    draw = ImageDraw.Draw(canvas)
    f_footer = get_font(17, bold=True)
    footer_text = "github.com/aescalantedev/raven  |  Construido con Tauri v2 + Rust + React"
    bbox = draw.textbbox((0, 0), footer_text, font=f_footer)
    fw = bbox[2] - bbox[0]
    draw.text(((W - fw) // 2, H - 70), footer_text, fill=(110, 125, 150), font=f_footer)

def main():
    os.makedirs("docs/carousel", exist_ok=True)
    logo = Image.open("src/assets/raven-logo.png").convert("RGBA") if os.path.isfile("src/assets/raven-logo.png") else None

    slides_data = [
        {
            "filename": "02_control_pantalla.png",
            "step": "02 / 05",
            "category": "Streaming en tiempo real",
            "title": "Control de Pantalla de Ultra Baja Latencia",
            "subtitle": "Espejo interactivo a 60 FPS impulsado por scrcpy-server nativo.",
            "screenshot": "docs/screenshots/screen-control.png",
            "features": [
                {"title": "Ventana PiP", "desc": ["Modo Picture-in-Picture", "flotante para usar", "mientras programas."]},
                {"title": "Baja Latencia", "desc": ["Túnel TCP local con", "decodificación H.264", "fluida y sin cortes."]},
                {"title": "Teclas de Hardware", "desc": ["Botones de volumen,", "pantalla, inicio y", "multitarea directos."]}
            ]
        },
        {
            "filename": "03_dashboard_telemetria.png",
            "step": "03 / 05",
            "category": "Diagnostico y Telemetria",
            "title": "Dashboard Integral del Dispositivo",
            "subtitle": "Supervisa recursos de hardware, estado de batería y memoria RAM.",
            "screenshot": "docs/screenshots/dashboard.png",
            "features": [
                {"title": "Telemetría en Vivo", "desc": ["Batería, temperatura,", "almacenamiento y RAM", "en tiempo real."]},
                {"title": "Datos Técnicos", "desc": ["Modelo exacto, nivel", "de API, versión Android", "y estado de conexión."]},
                {"title": "Acciones Rápidas", "desc": ["Atajos directos para", "capturas, terminal y", "gestión de paquetes."]}
            ]
        },
        {
            "filename": "04_administrador_apps.png",
            "step": "04 / 05",
            "category": "Gestion de Paquetes",
            "title": "Administrador de Aplicaciones y APKs",
            "subtitle": "Inspecciona, instala paquetes desde tu PC y limpia bloatware.",
            "screenshot": "docs/screenshots/applications.png",
            "features": [
                {"title": "Instalación Rápida", "desc": ["Arrastra y suelta APKs", "directamente desde", "tu ordenador al móvil."]},
                {"title": "Clasificación Clara", "desc": ["Filtra apps de usuario,", "aplicaciones de sistema", "y deshabilitadas."]},
                {"title": "Inspección Total", "desc": ["Rutas de instalación,", "version code, tamaño y", "actividades launcher."]}
            ]
        },
        {
            "filename": "05_galeria_capturas.png",
            "step": "05 / 05",
            "category": "Multimedia y Grabacion",
            "title": "Galería y Grabación de Pantalla",
            "subtitle": "Captura en PNG sin pérdida y graba sesiones en MP4 de alta calidad.",
            "screenshot": "docs/screenshots/captures.png",
            "features": [
                {"title": "Captura Lossless", "desc": ["Screenshots en PNG", "a resolución nativa", "con un solo clic."]},
                {"title": "Grabación MP4", "desc": ["Captura de vídeo con", "reproductor integrado", "en la aplicación."]},
                {"title": "Almacenamiento Local", "desc": ["Organización limpia en", "la carpeta personal del", "sistema operativo."]}
            ]
        }
    ]

    for item in slides_data:
        canvas = create_base_canvas()
        draw_header(canvas, item["step"], item["category"], item["title"], item["subtitle"], logo)
        draw_window_mockup(canvas, item["screenshot"], top_y=290, target_w=960, target_h=580)
        draw_feature_cards(canvas, item["features"], start_y=920)
        draw_footer(canvas)

        out_path = os.path.join("docs/carousel", item["filename"])
        canvas.convert("RGB").save(out_path, "PNG", quality=95)
        print(f"Generated: {out_path}")

if __name__ == "__main__":
    main()
