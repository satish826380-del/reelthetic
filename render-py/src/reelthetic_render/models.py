"""Finds the model files (installed with the reelthetic-render-models package) and opens them with onnxruntime."""
import os
from functools import lru_cache


def model_path(name: str) -> str:
    try:
        import reelthetic_render_models as m
    except ImportError as e:
        raise SystemExit("reelthetic-render-models is missing: pip install reelthetic-render") from e
    p = m.path(name)
    if not p:
        raise FileNotFoundError(f"the {name} model is not in this reelthetic-render-models build")
    return p


@lru_cache(None)
def session(name: str):
    import onnxruntime as ort

    so = ort.SessionOptions()
    so.intra_op_num_threads = os.cpu_count() or 2
    so.log_severity_level = 3
    return ort.InferenceSession(model_path(name), so, providers=["CPUExecutionProvider"])
