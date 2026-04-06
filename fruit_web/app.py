from flask import Flask, render_template, request, jsonify
import tensorflow as tf
import numpy as np
from PIL import Image
import io

app = Flask(__name__)

MODEL_PATH = "model/fruit_freshness_6class.keras"
model = tf.keras.models.load_model(MODEL_PATH)

IMG_SIZE = (224, 224)

# ✅ ต้องตรงกับ train_ds.class_names ตอนเทรน (เรียงตามนั้น)
CLASS_NAMES = [
    "freshapples",
    "freshbanana",
    "freshoranges",
    "rottenapples",
    "rottenbanana",
    "rottenoranges"
]

def prepare_image(file_bytes: bytes):
    img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
    img = img.resize(IMG_SIZE)
    arr = np.array(img, dtype=np.float32)
    arr = np.expand_dims(arr, axis=0)
    return arr

def parse_label(class_name: str):
    # class_name เช่น freshbanana / rottenoranges
    if class_name.startswith("fresh"):
        status = "Fresh"
        fruit = class_name.replace("fresh", "")
    elif class_name.startswith("rotten"):
        status = "Rotten"
        fruit = class_name.replace("rotten", "")
    else:
        status = "Unknown"
        fruit = class_name

    # ปรับผลไม้ให้สวยขึ้น
    fruit_map = {"apples": "Apple", "banana": "Banana", "oranges": "Orange"}
    fruit = fruit_map.get(fruit, fruit.title())
    return status, fruit

@app.get("/predict-page")
def predict_page():
    return render_template("predict.html")

@app.post("/predict")
def predict():
    if "image" not in request.files:
        return jsonify({"error": "No image uploaded"}), 400

    f = request.files["image"]
    img_arr = prepare_image(f.read())

    probs = model.predict(img_arr, verbose=0)[0]  # shape (6,)
    probs = probs.astype(float)

    top_idx = int(np.argmax(probs))
    top_class = CLASS_NAMES[top_idx]
    top_prob = float(probs[top_idx])

    status, fruit = parse_label(top_class)

    # ✅ สร้าง Fresh% กับ Rotten% จาก "ผลไม้เดียวกัน" (Apple/Banana/Orange)
    # หาดัชนี freshX + rottenX
    if fruit == "Apple":
        i_fresh = CLASS_NAMES.index("freshapples")
        i_rotten = CLASS_NAMES.index("rottenapples")
    elif fruit == "Banana":
        i_fresh = CLASS_NAMES.index("freshbanana")
        i_rotten = CLASS_NAMES.index("rottenbanana")
    else:  # Orange
        i_fresh = CLASS_NAMES.index("freshoranges")
        i_rotten = CLASS_NAMES.index("rottenoranges")

    p_fresh = float(probs[i_fresh])
    p_rotten = float(probs[i_rotten])

    # normalize ให้ Fresh%+Rotten%=100 เฉพาะผลไม้ชนิดนั้น
    s = p_fresh + p_rotten
    if s > 0:
        p_fresh = p_fresh / s
        p_rotten = p_rotten / s

    fresh_pct = round(p_fresh * 100, 2)
    rotten_pct = round(p_rotten * 100, 2)

    confidence = fresh_pct if status == "Fresh" else rotten_pct

    return jsonify({
        "fruit": fruit,
        "label": status,
        "confidence": confidence,
        "fresh_pct": fresh_pct,
        "rotten_pct": rotten_pct,
        "top_class": top_class,
        "top_prob": round(top_prob * 100, 2)
    })

if __name__ == "__main__":
    app.run(debug=True)