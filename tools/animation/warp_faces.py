"""Warp each old face onto the base head's front render by their landmarks and match its skin colour.

Outside Blender, with mediapipe, opencv-python-headless and scipy, and MediaPipe's face landmarker model
(face_landmarker.task):
  python tools/animation/warp_faces.py face_landmarker.task DIR/SEX-quaternius.png DIR/SEX-face-?.png
The images come from extract_faces.py. Each old face gets DIR/SEX-face-<x>-warped.png in the head render's
frame, its alpha being how much of the old face shows, and a preview composited over the head.
"""
import sys
import numpy as np, cv2
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions, vision
from scipy.spatial import Delaunay


def landmarks(detector, path):
    """MediaPipe's 478 face landmarks, in pixels."""
    image = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if image.shape[2] == 4:
        alpha = image[:, :, 3:4] / 255.0
        image = (image[:, :, :3] * alpha + 128 * (1 - alpha)).astype("uint8")
    h, w = image.shape[:2]
    found = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(image, cv2.COLOR_BGR2RGB)))
    assert found.face_landmarks, f"no face found in {path}"
    return np.array([[p.x * w, p.y * h] for p in found.face_landmarks[0]], np.float32)



FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
             148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
model, q_path, *olds = sys.argv[1:]
detector = vision.FaceLandmarker.create_from_options(
    vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=model), num_faces=1))
q = cv2.imread(q_path, cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
qm = landmarks(detector, q_path)
h, w = q.shape[:2]
tri = Delaunay(qm).simplices
oval = np.zeros((h, w), np.uint8)
cv2.fillPoly(oval, [qm[FACE_OVAL].astype(np.int32)], 1)
# Feather inwards so the old face fades out before the oval's edge: the patch border stays the head's own skin.
dist = cv2.distanceTransform(oval, cv2.DIST_L2, 5)
mask = np.clip(dist / (0.06 * w), 0, 1) ** 1.5
CHROMA = 0.5
# Bare skin only (cheeks and forehead), so brows, eyes and lips do not bias the colour match.
SKIN_MARKS = (50, 280, 151, 205, 425)


def skin_of(marks):
    m = np.zeros((h, w), np.uint8)
    for i in SKIN_MARKS:
        cv2.circle(m, tuple(int(v) for v in marks[i]), int(0.035 * w), 1, -1)
    return m > 0


skin = skin_of(qm) & (q[:, :, 3] > 0.99)
for path in olds:
    o = cv2.imread(path, cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    om = landmarks(detector, path)
    out = np.zeros((h, w, 3), np.float32)
    for t in tri:
        src, dst = om[t], qm[t]
        x, y, bw, bh = cv2.boundingRect(dst)
        if bw == 0 or bh == 0:
            continue
        m = cv2.getAffineTransform(src, (dst - [x, y]).astype(np.float32))
        patch = cv2.warpAffine(o[:, :, :3], m, (bw, bh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        tm = np.zeros((bh, bw), np.float32)
        cv2.fillConvexPoly(tm, (dst - [x, y]).astype(np.int32), 1)
        region = out[y:y + bh, x:x + bw]
        tm = tm[:region.shape[0], :region.shape[1], None]
        region[:] = region * (1 - tm) + patch[:region.shape[0], :region.shape[1]] * tm
    # Give the old face's bare skin the head's mean colour. It keeps its light and shade, and half of its
    # colour changes: the generated faces carry olive shading around the eyes that reads as dirt.
    lab_o = cv2.cvtColor(out, cv2.COLOR_BGR2LAB)
    lab_q = cv2.cvtColor(np.ascontiguousarray(q[:, :, :3]), cv2.COLOR_BGR2LAB)
    for c in range(3):
        mo, mq = lab_o[:, :, c][skin].mean(), lab_q[:, :, c][skin].mean()
        lab_o[:, :, c] = (lab_o[:, :, c] - mo) * (1 if c == 0 else CHROMA) + mq
    out = np.clip(cv2.cvtColor(lab_o, cv2.COLOR_LAB2BGR), 0, 1)
    cv2.imwrite(path.replace(".png", "-warped.png"), (np.dstack([out, mask]) * 255).astype(np.uint8))
    prev = q[:, :, :3] * (1 - mask[..., None]) + out * mask[..., None]
    cv2.imwrite(path.replace(".png", "-preview.png"), (prev * 255).astype(np.uint8))
    print("warped", path)
