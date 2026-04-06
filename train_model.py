import os
import tensorflow as tf
from tensorflow.keras import layers

# ========= CONFIG =========

BASE_DIR = r"C:\projact-ai-img\fruit_freshness_web\dataset"

TRAIN_DIR = os.path.join(BASE_DIR, "train")
TEST_DIR  = os.path.join(BASE_DIR, "test")

IMG_SIZE = (224, 224)
BATCH    = 32
SEED     = 123
VAL_SPLIT = 0.2

EPOCHS_1 = 10
EPOCHS_2 = 5

OUT_MODEL = "fruit_freshness_6class.keras"

# ==========================


def check_paths():
    print("Current working directory:", os.getcwd())
    print("TRAIN_DIR:", TRAIN_DIR, "exists:", os.path.exists(TRAIN_DIR))
    print("TEST_DIR :", TEST_DIR,  "exists:", os.path.exists(TEST_DIR))

    if not os.path.exists(TRAIN_DIR) or not os.path.exists(TEST_DIR):
        raise FileNotFoundError("ไม่พบ dataset/train หรือ dataset/test กรุณาวาง dataset ให้ถูกที่")


def load_datasets():

    train_ds = tf.keras.utils.image_dataset_from_directory(
        TRAIN_DIR,
        image_size=IMG_SIZE,
        batch_size=BATCH,
        label_mode="categorical",
        validation_split=VAL_SPLIT,
        subset="training",
        seed=SEED
    )

    val_ds = tf.keras.utils.image_dataset_from_directory(
        TRAIN_DIR,
        image_size=IMG_SIZE,
        batch_size=BATCH,
        label_mode="categorical",
        validation_split=VAL_SPLIT,
        subset="validation",
        seed=SEED
    )

    test_ds = tf.keras.utils.image_dataset_from_directory(
        TEST_DIR,
        image_size=IMG_SIZE,
        batch_size=BATCH,
        label_mode="categorical",
        shuffle=False
    )

    class_names = train_ds.class_names
    num_classes = len(class_names)

    print("\nClass names:", class_names)
    print("Num classes:", num_classes)

    AUTOTUNE = tf.data.AUTOTUNE

    train_ds = train_ds.cache().shuffle(1000).prefetch(AUTOTUNE)
    val_ds   = val_ds.cache().prefetch(AUTOTUNE)
    test_ds  = test_ds.cache().prefetch(AUTOTUNE)

    return train_ds, val_ds, test_ds, class_names, num_classes


def build_model(num_classes):

    base = tf.keras.applications.MobileNetV2(
        input_shape=IMG_SIZE + (3,),
        include_top=False,
        weights="imagenet"
    )

    base.trainable = False

    inputs = tf.keras.Input(shape=IMG_SIZE + (3,))

    x = tf.keras.applications.mobilenet_v2.preprocess_input(inputs)
    x = base(x, training=False)

    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.2)(x)

    outputs = layers.Dense(num_classes, activation="softmax")(x)

    model = tf.keras.Model(inputs, outputs)

    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-4),
        loss="categorical_crossentropy",
        metrics=["accuracy"]
    )

    return model, base


def fine_tune(model, base, train_ds, val_ds):

    base.trainable = True

    for layer in base.layers[:-30]:
        layer.trainable = False

    model.compile(
        optimizer=tf.keras.optimizers.Adam(1e-5),
        loss="categorical_crossentropy",
        metrics=["accuracy"]
    )

    model.fit(train_ds, validation_data=val_ds, epochs=EPOCHS_2)


def main():

    check_paths()

    train_ds, val_ds, test_ds, class_names, num_classes = load_datasets()

    model, base = build_model(num_classes)

    print("\n=== Training ===")

    model.fit(train_ds, validation_data=val_ds, epochs=EPOCHS_1)

    print("\n=== Fine tuning ===")

    fine_tune(model, base, train_ds, val_ds)

    print("\n=== Evaluate TEST ===")

    loss, acc = model.evaluate(test_ds)

    print("TEST accuracy:", acc)

    model.save(OUT_MODEL)

    print("Saved model:", OUT_MODEL)

    print("\nClass names for Web App:")
    print(class_names)


if __name__ == "__main__":
    main()