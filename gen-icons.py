from PIL import Image, ImageDraw

for size in (512, 180):
    img = Image.new("RGB", (size, size), "#0f0f0f")
    d = ImageDraw.Draw(img)
    m = size * 0.16
    d.rounded_rectangle(
        [m, size * 0.30, size - m, size * 0.70],
        radius=size * 0.09, fill="#ff0033",
    )
    cx, cy, w = size / 2, size / 2, size * 0.11
    d.polygon(
        [(cx - w * 0.6, cy - w), (cx - w * 0.6, cy + w), (cx + w, cy)],
        fill="white",
    )
    img.save(f"icon-{size}.png")
print("done")
